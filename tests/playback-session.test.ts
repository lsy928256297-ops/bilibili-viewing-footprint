import { describe, expect, it } from "vitest";
import { PlaybackSession } from "../src/integration/playback-session";
import {
  type RecordSnapshot,
  type LocalStorageArea,
  ViewingRepository
} from "../src/storage/repository";

class FakeStorage implements LocalStorageArea {
  readonly values: Record<string, unknown> = {};

  async get(
    keys?: string | string[] | Record<string, unknown> | null
  ): Promise<Record<string, unknown>> {
    if (keys === null || keys === undefined) {
      return { ...this.values };
    }
    if (typeof keys === "string") {
      return keys in this.values ? { [keys]: this.values[keys] } : {};
    }
    if (Array.isArray(keys)) {
      return Object.fromEntries(
        keys.filter((key) => key in this.values).map((key) => [key, this.values[key]])
      );
    }
    return { ...keys, ...this.values };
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

function createVideoState(): {
  state: {
    currentTime: number;
    duration: number;
    ended: boolean;
    paused: boolean;
    playbackRate: number;
    readyState: number;
    seeking: boolean;
  };
  video: HTMLVideoElement;
} {
  const video = document.createElement("video");
  const state = {
    currentTime: 0,
    duration: 100,
    ended: false,
    paused: false,
    playbackRate: 1,
    readyState: 4,
    seeking: false
  };

  for (const property of Object.keys(state) as Array<keyof typeof state>) {
    Object.defineProperty(video, property, {
      configurable: true,
      get: () => state[property]
    });
  }

  return { state, video };
}

const identity = {
  bvid: "BV1DAgS6SEqa",
  part: 1,
  key: "BV1DAgS6SEqa:p1"
};

describe("playback session", () => {
  it("persists continuous coverage while rejecting a seek gap", async () => {
    const { state, video } = createVideoState();
    const repository = new ViewingRepository(new FakeStorage());
    const session = new PlaybackSession(video, identity, repository, {
      autoSample: false,
      clock: () => 5_000,
      documentRef: document,
      persistIntervalMs: 0
    });

    await session.start();
    session.observeFrame(0, 0);
    session.observeFrame(1_000, 1);
    session.observeFrame(2_000, 80);
    session.observeFrame(3_000, 81);
    state.currentTime = 81;
    await session.flush();

    const status = session.status();
    expect(status.record.ranges).toEqual([
      { start: 0, end: 1 },
      { start: 80, end: 81 }
    ]);
    expect(status.record.foregroundSeconds).toBe(2);
    expect(status.metrics.coveragePercent).toBe(2);
    await session.stop();
  });

  it("merges a later session with persisted coverage", async () => {
    const { video } = createVideoState();
    const repository = new ViewingRepository(new FakeStorage());

    await repository.saveSnapshot({
      identity,
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 10,
      ranges: [{ start: 0, end: 10 }],
      now: 1
    });
    const session = new PlaybackSession(video, identity, repository, {
      autoSample: false,
      documentRef: document,
      persistIntervalMs: 0
    });

    await session.start();
    session.observeFrame(0, 50);
    session.observeFrame(1_000, 51);

    expect(session.status().record.ranges).toEqual([
      { start: 0, end: 10 },
      { start: 50, end: 51 }
    ]);
    expect(session.status().record.foregroundSeconds).toBe(11);
    await session.stop();
  });

  it("clears current persisted and live session data", async () => {
    const { video } = createVideoState();
    const repository = new ViewingRepository(new FakeStorage());
    const session = new PlaybackSession(video, identity, repository, {
      autoSample: false,
      documentRef: document,
      persistIntervalMs: 0
    });

    await session.start();
    session.observeFrame(0, 0);
    session.observeFrame(1_000, 1);
    await session.flush();
    await session.reset();

    expect(session.status().record.ranges).toEqual([]);
    expect(session.status().record.foregroundSeconds).toBe(0);
    await expect(repository.getRecord(identity.key)).resolves.toBeNull();
    await session.stop();
  });

  it("retries a failed save without poisoning later flushes", async () => {
    class FlakyRepository extends ViewingRepository {
      private shouldFail = true;

      override async saveSnapshot(snapshot: RecordSnapshot) {
        if (this.shouldFail) {
          this.shouldFail = false;
          throw new Error("temporary write failure");
        }
        return super.saveSnapshot(snapshot);
      }
    }

    const { video } = createVideoState();
    const repository = new FlakyRepository(new FakeStorage());
    const session = new PlaybackSession(video, identity, repository, {
      autoSample: false,
      documentRef: document,
      persistIntervalMs: 0
    });

    await session.start();
    session.observeFrame(0, 0);
    session.observeFrame(1_000, 1);

    await expect(session.flush()).rejects.toThrow("temporary write failure");
    await expect(session.flush()).resolves.toBeUndefined();
    await expect(repository.getRecord(identity.key)).resolves.toMatchObject({
      foregroundSeconds: 1,
      ranges: [{ start: 0, end: 1 }]
    });
    await session.stop();
  });

  it("serializes reset behind an in-flight save", async () => {
    let releaseSave: (() => void) | undefined;
    const saveGate = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });

    class DeferredRepository extends ViewingRepository {
      override async saveSnapshot(snapshot: RecordSnapshot) {
        await saveGate;
        return super.saveSnapshot(snapshot);
      }
    }

    const { video } = createVideoState();
    const repository = new DeferredRepository(new FakeStorage());
    const session = new PlaybackSession(video, identity, repository, {
      autoSample: false,
      documentRef: document,
      persistIntervalMs: 0
    });

    await session.start();
    session.observeFrame(0, 0);
    session.observeFrame(1_000, 1);
    const flushing = session.flush();
    const resetting = session.reset();
    releaseSave?.();

    await flushing;
    await resetting;
    await expect(repository.getRecord(identity.key)).resolves.toBeNull();
    expect(session.status().record.ranges).toEqual([]);
    await session.stop();
  });

  it("drops buffered data from a generation cleared by another tab", async () => {
    const { state, video } = createVideoState();
    const repository = new ViewingRepository(new FakeStorage());
    const session = new PlaybackSession(video, identity, repository, {
      autoSample: false,
      documentRef: document,
      persistIntervalMs: 0
    });

    await session.start();
    session.observeFrame(0, 0);
    session.observeFrame(1_000, 1);
    await repository.clearAllRecords();

    await expect(session.flush()).resolves.toBeUndefined();
    await expect(repository.getRecord(identity.key)).resolves.toBeNull();
    expect(session.status().record.ranges).toEqual([]);

    state.currentTime = 3;
    session.observeFrame(2_000, 2);
    session.observeFrame(3_000, 3);
    await session.flush();
    await expect(repository.getRecord(identity.key)).resolves.toMatchObject({
      generation: 1,
      ranges: [{ start: 2, end: 3 }]
    });
    await session.stop();
  });
});
