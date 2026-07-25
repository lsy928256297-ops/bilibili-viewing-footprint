import type { PlayedInterval } from "./types";

export interface PlaybackSample {
  nowMs: number;
  mediaTime: number;
  playbackRate: number;
  isPlaying: boolean;
  isReady: boolean;
  isVisible: boolean;
  isPictureInPicture: boolean;
}

export interface PlaybackDelta {
  foregroundSeconds: number;
  interval: PlayedInterval | null;
}

const MAX_SAMPLE_GAP_MS = 2_500;
const MEDIA_DRIFT_SECONDS = 0.5;

function isEligible(sample: PlaybackSample): boolean {
  return (
    sample.isPlaying &&
    sample.isReady &&
    (sample.isVisible || sample.isPictureInPicture) &&
    Number.isFinite(sample.nowMs) &&
    Number.isFinite(sample.mediaTime) &&
    Number.isFinite(sample.playbackRate) &&
    sample.playbackRate > 0
  );
}

export class ForegroundPlaybackAccumulator {
  private previous: PlaybackSample | null = null;

  private totalSeconds: number;

  constructor(initialSeconds = 0) {
    this.totalSeconds = Math.max(0, initialSeconds);
  }

  sample(current: PlaybackSample): PlaybackDelta {
    if (!isEligible(current)) {
      this.previous = null;
      return { foregroundSeconds: 0, interval: null };
    }

    const previous = this.previous;
    this.previous = current;

    if (!previous) {
      return { foregroundSeconds: 0, interval: null };
    }

    const wallDeltaMs = current.nowMs - previous.nowMs;
    const mediaDeltaSeconds = current.mediaTime - previous.mediaTime;
    const expectedMediaDelta =
      (wallDeltaMs / 1_000) * Math.max(previous.playbackRate, current.playbackRate);
    const isContinuous =
      wallDeltaMs > 0 &&
      wallDeltaMs <= MAX_SAMPLE_GAP_MS &&
      mediaDeltaSeconds > 0 &&
      mediaDeltaSeconds <= expectedMediaDelta * 2 + MEDIA_DRIFT_SECONDS;

    if (!isContinuous) {
      return { foregroundSeconds: 0, interval: null };
    }

    const addedSeconds = wallDeltaMs / 1_000;
    this.totalSeconds += addedSeconds;
    return {
      foregroundSeconds: addedSeconds,
      interval: {
        start: previous.mediaTime,
        end: current.mediaTime
      }
    };
  }

  resetSample(): void {
    this.previous = null;
  }

  reset(): void {
    this.previous = null;
    this.totalSeconds = 0;
  }

  value(): number {
    return this.totalSeconds;
  }
}
