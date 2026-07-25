import { coveragePercent, coveredSeconds } from "./intervals";
import type { ViewingMetrics, ViewingRecord } from "./types";

export function normalizeDuration(value: number): number | null {
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function createViewingMetrics(
  record: ViewingRecord,
  playheadSeconds: number | null = null
): ViewingMetrics {
  const durationSeconds = normalizeDuration(record.durationSeconds ?? 0);

  return {
    coveragePercent: coveragePercent(record.ranges, durationSeconds),
    coveredSeconds: coveredSeconds(record.ranges),
    durationSeconds,
    foregroundSeconds: Math.max(0, record.foregroundSeconds),
    playheadSeconds:
      playheadSeconds !== null && Number.isFinite(playheadSeconds)
        ? Math.max(0, playheadSeconds)
        : null
  };
}

export function formatDuration(secondsValue: number): string {
  const totalSeconds = Math.max(0, Math.round(secondsValue));
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}小时${String(minutes).padStart(2, "0")}分${String(seconds).padStart(2, "0")}秒`;
  }

  if (minutes > 0) {
    return `${minutes}分${String(seconds).padStart(2, "0")}秒`;
  }

  return `${seconds}秒`;
}

export function formatViewingFootprint(metrics: ViewingMetrics): string {
  const duration = formatDuration(metrics.coveredSeconds);

  if (metrics.coveragePercent === null) {
    return `〔本地观看足迹：已播放${duration}〕`;
  }

  return `〔本地观看足迹：覆盖${Math.round(metrics.coveragePercent)}%（${duration}）〕`;
}
