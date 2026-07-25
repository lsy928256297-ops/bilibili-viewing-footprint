import { describe, expect, it } from "vitest";
import {
  ForegroundPlaybackAccumulator,
  type PlaybackSample
} from "../src/domain/foreground-playback";

function baseSample(overrides: Partial<PlaybackSample> = {}): PlaybackSample {
  return {
    nowMs: 0,
    mediaTime: 0,
    playbackRate: 1,
    isPlaying: true,
    isReady: true,
    isVisible: true,
    isPictureInPicture: false,
    ...overrides
  };
}

describe("foreground playback accumulator", () => {
  it.each([
    { playbackRate: 1, mediaStep: 1 },
    { playbackRate: 2, mediaStep: 2 }
  ])(
    "counts sixty wall seconds at $playbackRate x playback",
    ({ playbackRate, mediaStep }) => {
      const accumulator = new ForegroundPlaybackAccumulator();

      for (let second = 0; second <= 60; second += 1) {
        accumulator.sample(
          baseSample({
            nowMs: second * 1_000,
            mediaTime: second * mediaStep,
            playbackRate
          })
        );
      }

      expect(accumulator.value()).toBe(60);
    }
  );

  it("does not bridge hidden, paused, buffering, or long gaps", () => {
    const accumulator = new ForegroundPlaybackAccumulator();

    accumulator.sample(baseSample());
    accumulator.sample(baseSample({ nowMs: 1_000, mediaTime: 1 }));
    accumulator.sample(
      baseSample({ nowMs: 2_000, mediaTime: 2, isVisible: false })
    );
    accumulator.sample(baseSample({ nowMs: 3_000, mediaTime: 3 }));
    accumulator.sample(
      baseSample({ nowMs: 4_000, mediaTime: 4, isPlaying: false })
    );
    accumulator.sample(baseSample({ nowMs: 5_000, mediaTime: 5 }));
    accumulator.sample(
      baseSample({ nowMs: 6_000, mediaTime: 6, isReady: false })
    );
    accumulator.sample(baseSample({ nowMs: 10_000, mediaTime: 10 }));
    accumulator.sample(baseSample({ nowMs: 11_000, mediaTime: 11 }));

    expect(accumulator.value()).toBe(2);
  });

  it("rejects a seek jump and resumes on the next continuous frame", () => {
    const accumulator = new ForegroundPlaybackAccumulator();

    accumulator.sample(baseSample());
    const continuous = accumulator.sample(
      baseSample({ nowMs: 1_000, mediaTime: 1 })
    );
    const seek = accumulator.sample(
      baseSample({ nowMs: 2_000, mediaTime: 500 })
    );
    const resumed = accumulator.sample(
      baseSample({ nowMs: 3_000, mediaTime: 501 })
    );

    expect(accumulator.value()).toBe(2);
    expect(continuous.interval).toEqual({ start: 0, end: 1 });
    expect(seek.interval).toBeNull();
    expect(resumed.interval).toEqual({ start: 500, end: 501 });
  });

  it("counts picture-in-picture while the document is hidden", () => {
    const accumulator = new ForegroundPlaybackAccumulator(5);

    accumulator.sample(
      baseSample({ isVisible: false, isPictureInPicture: true })
    );
    accumulator.sample(
      baseSample({
        nowMs: 1_000,
        mediaTime: 1,
        isVisible: false,
        isPictureInPicture: true
      })
    );

    expect(accumulator.value()).toBe(6);
  });

  it("can clear both accumulated time and the pending sample", () => {
    const accumulator = new ForegroundPlaybackAccumulator();

    accumulator.sample(baseSample());
    accumulator.sample(baseSample({ nowMs: 1_000, mediaTime: 1 }));
    accumulator.reset();
    const firstAfterReset = accumulator.sample(
      baseSample({ nowMs: 2_000, mediaTime: 2 })
    );

    expect(accumulator.value()).toBe(0);
    expect(firstAfterReset.interval).toBeNull();
  });
});
