import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  type LocalStorageArea,
  StaleGenerationError,
  ViewingRepository
} from "../src/storage/repository";

const RECORDS_GENERATION_KEY = "bvf:records:generation";

class FakeStorage implements LocalStorageArea {
  readonly values: Record<string, unknown> = {};

  async get(
    keys?: string | string[] | Record<string, unknown> | null
  ): Promise<Record<string, unknown>> {
    if (keys === null || keys === undefined) {
      return { ...this.values };
    }

    const requested = typeof keys === "string" ? [keys] : keys;
    if (Array.isArray(requested)) {
      return Object.fromEntries(
        requested
          .filter((key) => key in this.values)
          .map((key) => [key, this.values[key]])
      );
    }

    return Object.fromEntries(
      Object.entries(requested).map(([key, fallback]) => [
        key,
        this.values[key] ?? fallback
      ])
    );
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.values, items);
  }

  async remove(keys: string | string[]): Promise<void> {
    for (const key of typeof keys === "string" ? [keys] : keys) {
      delete this.values[key];
    }
  }
}

const identity = {
  bvid: "BV1DAgS6SEqa",
  part: 1,
  key: "BV1DAgS6SEqa:p1"
};

describe("viewing repository", () => {
  it("merges replay-safe coverage and foreground deltas", async () => {
    const storage = new FakeStorage();
    const repository = new ViewingRepository(storage);

    await repository.saveSnapshot({
      identity,
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 30,
      ranges: [{ start: 0, end: 30 }],
      now: 1_000
    });
    const record = await repository.saveSnapshot({
      identity,
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 20,
      ranges: [
        { start: 10, end: 25 },
        { start: 80, end: 100 }
      ],
      now: 2_000
    });

    expect(record.generation).toBe(0);
    expect(record.foregroundSeconds).toBe(50);
    expect(record.ranges).toEqual([
      { start: 0, end: 30 },
      { start: 80, end: 100 }
    ]);
    await expect(repository.getRecord(identity.key)).resolves.toEqual(record);
  });

  it("keeps records isolated by part", async () => {
    const storage = new FakeStorage();
    const repository = new ViewingRepository(storage);

    await repository.saveSnapshot({
      identity,
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 10,
      ranges: [{ start: 0, end: 10 }],
      now: 1_000
    });
    await repository.saveSnapshot({
      identity: { ...identity, part: 2, key: `${identity.bvid}:p2` },
      generation: 0,
      durationSeconds: 200,
      foregroundDeltaSeconds: 20,
      ranges: [{ start: 0, end: 20 }],
      now: 2_000
    });

    expect(await repository.getRecord(identity.key)).not.toBeNull();
    expect(await repository.getRecord(`${identity.bvid}:p2`)).not.toBeNull();
  });

  it("expires stale or corrupt records without deleting settings", async () => {
    const storage = new FakeStorage();
    const repository = new ViewingRepository(storage);
    const now = 10 * 24 * 60 * 60 * 1_000;

    await repository.updateSettings({ commentStampEnabled: true });
    await repository.saveSnapshot({
      identity,
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 10,
      ranges: [{ start: 0, end: 10 }],
      now: 0
    });
    storage.values["bvf:record:corrupt"] = { invalid: true };

    await expect(repository.cleanupExpiredRecords(now)).resolves.toBe(2);
    await expect(repository.getSettings()).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      commentStampEnabled: true
    });
  });

  it("increments generation before clearing records and preserves settings", async () => {
    class ClearOrderStorage extends FakeStorage {
      generationWhenRemoving: unknown;

      override async remove(keys: string | string[]): Promise<void> {
        this.generationWhenRemoving = this.values[RECORDS_GENERATION_KEY];
        await super.remove(keys);
      }
    }

    const storage = new ClearOrderStorage();
    const repository = new ViewingRepository(storage);

    await repository.updateSettings({ commentStampEnabled: true });
    await repository.saveSnapshot({
      identity,
      generation: 0,
      durationSeconds: null,
      foregroundDeltaSeconds: 0,
      ranges: [],
      now: 1
    });

    await expect(repository.clearAllRecords()).resolves.toBe(1);
    expect(storage.generationWhenRemoving).toBe(1);
    await expect(repository.getGeneration()).resolves.toBe(1);
    await expect(repository.getRecord(identity.key)).resolves.toBeNull();
    await expect(repository.getSettings()).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      commentStampEnabled: true
    });
  });

  it("rejects a snapshot from an old generation", async () => {
    const storage = new FakeStorage();
    const repository = new ViewingRepository(storage);

    await repository.clearAllRecords();

    const saving = repository.saveSnapshot({
      identity,
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 10,
      ranges: [{ start: 0, end: 10 }],
      now: 1_000
    });

    await expect(saving).rejects.toBeInstanceOf(StaleGenerationError);
    await expect(saving).rejects.toMatchObject({
      code: "STALE_GENERATION",
      expectedGeneration: 0,
      actualGeneration: 1
    });
    await expect(repository.getRecord(identity.key)).resolves.toBeNull();
  });

  it("ignores an old-generation record that finishes writing after clear all", async () => {
    let notifyRecordWriteStarted: () => void = () => undefined;
    let releaseRecordWrite: () => void = () => undefined;
    const recordWriteStarted = new Promise<void>((resolve) => {
      notifyRecordWriteStarted = resolve;
    });
    const recordWriteGate = new Promise<void>((resolve) => {
      releaseRecordWrite = resolve;
    });

    class DeferredRecordWriteStorage extends FakeStorage {
      private shouldDeferRecordWrite = true;

      override async set(items: Record<string, unknown>): Promise<void> {
        if (
          this.shouldDeferRecordWrite &&
          Object.keys(items).some((key) => key.startsWith("bvf:record:"))
        ) {
          this.shouldDeferRecordWrite = false;
          notifyRecordWriteStarted();
          await recordWriteGate;
        }

        await super.set(items);
      }
    }

    const storage = new DeferredRecordWriteStorage();
    const repository = new ViewingRepository(storage);
    const saving = repository.saveSnapshot({
      identity,
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 10,
      ranges: [{ start: 0, end: 10 }],
      now: 1_000
    });

    await recordWriteStarted;
    await expect(repository.clearAllRecords()).resolves.toBe(0);
    releaseRecordWrite();

    await expect(saving).rejects.toBeInstanceOf(StaleGenerationError);
    expect(storage.values[`bvf:record:${identity.key}`]).toMatchObject({
      generation: 0
    });
    await expect(repository.getRecord(identity.key)).resolves.toBeNull();
  });

  it("sanitizes invalid settings updates", async () => {
    const repository = new ViewingRepository(new FakeStorage());

    await expect(
      repository.updateSettings({ retentionDays: 365 })
    ).resolves.toEqual(DEFAULT_SETTINGS);
  });
});
