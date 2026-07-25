import type { PlayedInterval } from "./types";

const DEFAULT_MERGE_EPSILON_SECONDS = 0.05;

function isValidBoundary(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

export function normalizeIntervals(
  intervals: readonly PlayedInterval[],
  mergeEpsilonSeconds = DEFAULT_MERGE_EPSILON_SECONDS
): PlayedInterval[] {
  const valid = intervals
    .filter(
      ({ start, end }) =>
        isValidBoundary(start) && isValidBoundary(end) && end > start
    )
    .map(({ start, end }) => ({ start, end }))
    .sort((left, right) => left.start - right.start || left.end - right.end);

  const merged: PlayedInterval[] = [];

  for (const interval of valid) {
    const previous = merged.at(-1);

    if (!previous || interval.start > previous.end + mergeEpsilonSeconds) {
      merged.push(interval);
      continue;
    }

    previous.end = Math.max(previous.end, interval.end);
  }

  return merged;
}

export function mergeIntervals(
  current: readonly PlayedInterval[],
  incoming: readonly PlayedInterval[]
): PlayedInterval[] {
  return normalizeIntervals([...current, ...incoming]);
}

export function extractPlayedIntervals(played: TimeRanges): PlayedInterval[] {
  const intervals: PlayedInterval[] = [];

  for (let index = 0; index < played.length; index += 1) {
    intervals.push({
      start: played.start(index),
      end: played.end(index)
    });
  }

  return normalizeIntervals(intervals);
}

export function coveredSeconds(intervals: readonly PlayedInterval[]): number {
  return normalizeIntervals(intervals).reduce(
    (total, interval) => total + interval.end - interval.start,
    0
  );
}

export function coveragePercent(
  intervals: readonly PlayedInterval[],
  durationSeconds: number | null
): number | null {
  if (
    durationSeconds === null ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return null;
  }

  return Math.min(100, (coveredSeconds(intervals) / durationSeconds) * 100);
}
