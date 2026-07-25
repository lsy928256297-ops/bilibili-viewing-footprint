import { ForegroundPlaybackAccumulator } from "../domain/foreground-playback";
import { mergeIntervals } from "../domain/intervals";
import { createViewingMetrics, formatViewingFootprint, normalizeDuration } from "../domain/metrics";
import type {
  PlayedInterval,
  VideoIdentity,
  ViewingMetrics,
  ViewingRecord
} from "../domain/types";
import {
  StaleGenerationError,
  type ViewingRepository
} from "../storage/repository";

const DEFAULT_PERSIST_INTERVAL_MS = 5_000;
const FALLBACK_SAMPLE_INTERVAL_MS = 500;

export interface PlaybackStatus {
  footprint: string;
  metrics: ViewingMetrics;
  record: ViewingRecord;
}

export interface PlaybackSessionOptions {
  autoSample?: boolean;
  clock?: () => number;
  documentRef?: Document;
  persistIntervalMs?: number;
}

export class PlaybackSession {
  private readonly accumulator = new ForegroundPlaybackAccumulator();

  private readonly autoSample: boolean;

  private readonly clock: () => number;

  private readonly documentRef: Document;

  private readonly persistIntervalMs: number;

  private fallbackTimer: number | null = null;

  private flushQueue: Promise<void> = Promise.resolve();

  private frameCallbackId: number | null = null;

  private generation = 0;

  private pendingForegroundSeconds = 0;

  private pendingRanges: PlayedInterval[] = [];

  private persistTimer: number | null = null;

  private started = false;

  private storedRecord: ViewingRecord | null = null;

  private stopped = false;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly identity: VideoIdentity,
    private readonly repository: ViewingRepository,
    options: PlaybackSessionOptions = {}
  ) {
    this.autoSample = options.autoSample ?? true;
    this.clock = options.clock ?? Date.now;
    this.documentRef = options.documentRef ?? document;
    this.persistIntervalMs =
      options.persistIntervalMs ?? DEFAULT_PERSIST_INTERVAL_MS;
  }

  async start(): Promise<void> {
    if (this.started) {
      return;
    }

    this.started = true;
    this.storedRecord = await this.repository.getRecord(this.identity.key);
    this.generation =
      this.storedRecord?.generation ?? (await this.repository.getGeneration());
    this.attachResetEvents();
    this.documentRef.addEventListener("visibilitychange", this.onVisibilityChange);

    if (this.persistIntervalMs > 0) {
      this.persistTimer = window.setInterval(() => {
        void this.flush().catch((error: unknown) => {
          console.error("[Viewing Footprint] Save failed", error);
        });
      }, this.persistIntervalMs);
    }

    if (this.autoSample) {
      this.startSampling();
    }
  }

  observeFrame(nowMs: number, mediaTime: number): void {
    if (this.stopped) {
      return;
    }

    const delta = this.accumulator.sample({
      nowMs,
      mediaTime,
      playbackRate: this.video.playbackRate,
      isPlaying: !this.video.paused && !this.video.ended && !this.video.seeking,
      isReady: this.video.readyState >= 2,
      isVisible: this.documentRef.visibilityState === "visible",
      isPictureInPicture: this.documentRef.pictureInPictureElement === this.video
    });

    this.pendingForegroundSeconds += delta.foregroundSeconds;
    if (delta.interval) {
      this.pendingRanges = mergeIntervals(this.pendingRanges, [delta.interval]);
    }
  }

  status(): PlaybackStatus {
    const record = this.liveRecord();
    const metrics = createViewingMetrics(record, this.video.currentTime);

    return {
      footprint: formatViewingFootprint(metrics),
      metrics,
      record
    };
  }

  flush(): Promise<void> {
    const operation = this.flushQueue
      .catch(() => undefined)
      .then(() => this.performFlush());
    this.flushQueue = operation.catch(() => undefined);
    return operation;
  }

  reset(): Promise<void> {
    const operation = this.flushQueue
      .catch(() => undefined)
      .then(() => this.performReset(true));
    this.flushQueue = operation.catch(() => undefined);
    return operation;
  }

  resetFromStorage(): Promise<void> {
    const operation = this.flushQueue
      .catch(() => undefined)
      .then(() => this.performReset(false));
    this.flushQueue = operation.catch(() => undefined);
    return operation;
  }

  private async performReset(clearStorage: boolean): Promise<void> {
    this.pendingForegroundSeconds = 0;
    this.pendingRanges = [];
    this.accumulator.reset();
    this.storedRecord = null;
    if (clearStorage) {
      await this.repository.clearRecord(this.identity.key);
    }
    this.storedRecord = await this.repository.getRecord(this.identity.key);
    this.generation = await this.repository.getGeneration();
  }

  async stop(): Promise<void> {
    if (this.stopped) {
      return;
    }

    this.stopped = true;
    this.stopSampling();
    this.detachResetEvents();
    this.documentRef.removeEventListener(
      "visibilitychange",
      this.onVisibilityChange
    );
    if (this.persistTimer !== null) {
      window.clearInterval(this.persistTimer);
      this.persistTimer = null;
    }
    await this.flush();
  }

  private liveRecord(): ViewingRecord {
    return {
      schemaVersion: 1,
      ...this.identity,
      generation: this.generation,
      durationSeconds:
        normalizeDuration(this.video.duration) ??
        this.storedRecord?.durationSeconds ??
        null,
      foregroundSeconds:
        (this.storedRecord?.foregroundSeconds ?? 0) +
        this.pendingForegroundSeconds,
      ranges: mergeIntervals(this.storedRecord?.ranges ?? [], this.pendingRanges),
      updatedAt: this.clock()
    };
  }

  private async performFlush(): Promise<void> {
    if (
      this.pendingForegroundSeconds === 0 &&
      this.pendingRanges.length === 0
    ) {
      return;
    }

    const foregroundDeltaSeconds = this.pendingForegroundSeconds;
    const ranges = this.pendingRanges;
    this.pendingForegroundSeconds = 0;
    this.pendingRanges = [];

    try {
      this.storedRecord = await this.repository.saveSnapshot({
        identity: this.identity,
        generation: this.generation,
        durationSeconds: normalizeDuration(this.video.duration),
        foregroundDeltaSeconds,
        ranges,
        now: this.clock()
      });
    } catch (error) {
      if (error instanceof StaleGenerationError) {
        this.storedRecord = null;
        this.generation = error.actualGeneration;
        this.accumulator.reset();
        return;
      }
      this.pendingForegroundSeconds += foregroundDeltaSeconds;
      this.pendingRanges = mergeIntervals(this.pendingRanges, ranges);
      throw error;
    }
  }

  private startSampling(): void {
    if (typeof this.video.requestVideoFrameCallback === "function") {
      const onFrame: VideoFrameRequestCallback = (now, metadata) => {
        this.frameCallbackId = null;
        this.observeFrame(now, metadata.mediaTime);
        if (!this.stopped) {
          this.frameCallbackId = this.video.requestVideoFrameCallback(onFrame);
        }
      };

      this.frameCallbackId = this.video.requestVideoFrameCallback(onFrame);
      return;
    }

    this.fallbackTimer = window.setInterval(() => {
      this.observeFrame(performance.now(), this.video.currentTime);
    }, FALLBACK_SAMPLE_INTERVAL_MS);
  }

  private stopSampling(): void {
    if (
      this.frameCallbackId !== null &&
      typeof this.video.cancelVideoFrameCallback === "function"
    ) {
      this.video.cancelVideoFrameCallback(this.frameCallbackId);
      this.frameCallbackId = null;
    }

    if (this.fallbackTimer !== null) {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }

  private readonly resetSample = (): void => {
    this.accumulator.resetSample();
  };

  private readonly onVisibilityChange = (): void => {
    this.accumulator.resetSample();
    if (this.documentRef.visibilityState === "hidden") {
      void this.flush().catch((error: unknown) => {
        console.error("[Viewing Footprint] Save failed", error);
      });
    }
  };

  private attachResetEvents(): void {
    for (const eventName of [
      "pause",
      "waiting",
      "stalled",
      "seeking",
      "seeked",
      "emptied",
      "ended"
    ]) {
      this.video.addEventListener(eventName, this.resetSample);
    }
  }

  private detachResetEvents(): void {
    for (const eventName of [
      "pause",
      "waiting",
      "stalled",
      "seeking",
      "seeked",
      "emptied",
      "ended"
    ]) {
      this.video.removeEventListener(eventName, this.resetSample);
    }
  }
}
