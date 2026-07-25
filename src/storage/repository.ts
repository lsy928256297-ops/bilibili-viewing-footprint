import { mergeIntervals } from "../domain/intervals";
import { normalizeDuration } from "../domain/metrics";
import type {
  ExtensionSettings,
  PlayedInterval,
  VideoIdentity,
  ViewingRecord
} from "../domain/types";

const RECORD_PREFIX = "bvf:record:";
export const STORAGE_KEYS = {
  recordsGeneration: "bvf:records:generation",
  settings: "bvf:settings"
} as const;
const DAY_MS = 24 * 60 * 60 * 1_000;

export const DEFAULT_SETTINGS: ExtensionSettings = {
  commentStampEnabled: false,
  retentionDays: 7
};

export interface LocalStorageArea {
  get(
    keys?: string | string[] | Record<string, unknown> | null
  ): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
}

export interface RecordSnapshot {
  identity: VideoIdentity;
  generation: number;
  durationSeconds: number | null;
  foregroundDeltaSeconds: number;
  ranges: PlayedInterval[];
  now: number;
}

export class StaleGenerationError extends Error {
  readonly code = "STALE_GENERATION";

  constructor(
    readonly expectedGeneration: number,
    readonly actualGeneration: number
  ) {
    super(
      `Viewing records generation changed from ${expectedGeneration} to ${actualGeneration}`
    );
    this.name = "StaleGenerationError";
  }
}

export function recordStorageKey(videoKey: string): string {
  return `${RECORD_PREFIX}${videoKey}`;
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isGeneration(value: unknown): value is number {
  return (
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0
  );
}

function readGeneration(value: unknown): number {
  return isGeneration(value) ? value : 0;
}

function isInterval(value: unknown): value is PlayedInterval {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<PlayedInterval>;
  return (
    isFiniteNonNegative(candidate.start) &&
    isFiniteNonNegative(candidate.end) &&
    candidate.end > candidate.start
  );
}

function isViewingRecord(value: unknown): value is ViewingRecord {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<ViewingRecord>;
  return (
    candidate.schemaVersion === 1 &&
    isGeneration(candidate.generation) &&
    typeof candidate.bvid === "string" &&
    candidate.bvid.startsWith("BV") &&
    typeof candidate.key === "string" &&
    Number.isInteger(candidate.part) &&
    (candidate.part ?? 0) > 0 &&
    (candidate.durationSeconds === null ||
      isFiniteNonNegative(candidate.durationSeconds)) &&
    isFiniteNonNegative(candidate.foregroundSeconds) &&
    Array.isArray(candidate.ranges) &&
    candidate.ranges.every(isInterval) &&
    isFiniteNonNegative(candidate.updatedAt)
  );
}

function sanitizeSettings(value: unknown): ExtensionSettings {
  if (!value || typeof value !== "object") {
    return { ...DEFAULT_SETTINGS };
  }

  const candidate = value as Partial<ExtensionSettings>;
  const retentionDays =
    typeof candidate.retentionDays === "number" &&
    Number.isInteger(candidate.retentionDays) &&
    candidate.retentionDays >= 1 &&
    candidate.retentionDays <= 90
      ? candidate.retentionDays
      : DEFAULT_SETTINGS.retentionDays;

  return {
    commentStampEnabled:
      typeof candidate.commentStampEnabled === "boolean"
        ? candidate.commentStampEnabled
        : DEFAULT_SETTINGS.commentStampEnabled,
    retentionDays
  };
}

export class ViewingRepository {
  constructor(private readonly storage: LocalStorageArea) {}

  async getGeneration(): Promise<number> {
    const stored = await this.storage.get(STORAGE_KEYS.recordsGeneration);
    return readGeneration(stored[STORAGE_KEYS.recordsGeneration]);
  }

  async getRecord(videoKey: string): Promise<ViewingRecord | null> {
    const key = recordStorageKey(videoKey);
    const stored = await this.storage.get([STORAGE_KEYS.recordsGeneration, key]);
    const generation = readGeneration(stored[STORAGE_KEYS.recordsGeneration]);
    const value = stored[key];
    return isViewingRecord(value) && value.generation === generation
      ? value
      : null;
  }

  async saveSnapshot(snapshot: RecordSnapshot): Promise<ViewingRecord> {
    const key = recordStorageKey(snapshot.identity.key);
    const stored = await this.storage.get([STORAGE_KEYS.recordsGeneration, key]);
    const generation = readGeneration(stored[STORAGE_KEYS.recordsGeneration]);

    if (snapshot.generation !== generation) {
      throw new StaleGenerationError(snapshot.generation, generation);
    }

    const value = stored[key];
    const existing =
      isViewingRecord(value) && value.generation === generation ? value : null;
    const durationSeconds =
      normalizeDuration(snapshot.durationSeconds ?? 0) ??
      existing?.durationSeconds ??
      null;
    const foregroundDeltaSeconds = Math.max(
      0,
      Number.isFinite(snapshot.foregroundDeltaSeconds)
        ? snapshot.foregroundDeltaSeconds
        : 0
    );
    const next: ViewingRecord = {
      schemaVersion: 1,
      ...snapshot.identity,
      generation,
      durationSeconds,
      foregroundSeconds:
        (existing?.foregroundSeconds ?? 0) + foregroundDeltaSeconds,
      ranges: mergeIntervals(existing?.ranges ?? [], snapshot.ranges),
      updatedAt: Math.max(0, snapshot.now)
    };

    await this.storage.set({ [key]: next });

    const currentGeneration = await this.getGeneration();
    if (currentGeneration !== generation) {
      throw new StaleGenerationError(generation, currentGeneration);
    }

    return next;
  }

  async clearRecord(videoKey: string): Promise<void> {
    await this.storage.remove(recordStorageKey(videoKey));
  }

  async clearAllRecords(): Promise<number> {
    const stored = await this.storage.get(null);
    const keys = Object.keys(stored).filter((key) => key.startsWith(RECORD_PREFIX));
    const generation = readGeneration(stored[STORAGE_KEYS.recordsGeneration]);

    await this.storage.set({
      [STORAGE_KEYS.recordsGeneration]: generation + 1
    });

    if (keys.length > 0) {
      await this.storage.remove(keys);
    }

    return keys.length;
  }

  async cleanupExpiredRecords(now = Date.now()): Promise<number> {
    const settings = await this.getSettings();
    const expiryMs = settings.retentionDays * DAY_MS;
    const stored = await this.storage.get(null);
    const generation = readGeneration(stored[STORAGE_KEYS.recordsGeneration]);
    const expiredKeys = Object.entries(stored)
      .filter(([key, value]) => {
        if (!key.startsWith(RECORD_PREFIX)) {
          return false;
        }

        return (
          !isViewingRecord(value) ||
          value.generation !== generation ||
          now - value.updatedAt > expiryMs
        );
      })
      .map(([key]) => key);

    if (expiredKeys.length > 0) {
      await this.storage.remove(expiredKeys);
    }

    return expiredKeys.length;
  }

  async getSettings(): Promise<ExtensionSettings> {
    const stored = await this.storage.get(STORAGE_KEYS.settings);
    return sanitizeSettings(stored[STORAGE_KEYS.settings]);
  }

  async updateSettings(
    update: Partial<ExtensionSettings>
  ): Promise<ExtensionSettings> {
    const current = await this.getSettings();
    const next = sanitizeSettings({ ...current, ...update });
    await this.storage.set({ [STORAGE_KEYS.settings]: next });
    return next;
  }
}
