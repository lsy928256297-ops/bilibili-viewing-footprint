import type { VideoIdentity, ViewingMetrics } from "../domain/types";

export type ContentCommand =
  | { type: "bvf:get-state" }
  | { type: "bvf:refresh" }
  | { type: "bvf:set-comment-stamp"; enabled: boolean }
  | { type: "bvf:clear-current"; expectedVideoKey: string }
  | { type: "bvf:clear-all" };

export type PageState =
  | { kind: "unsupported" }
  | { kind: "loading"; commentStampEnabled: boolean }
  | {
      kind: "active";
      commentStampEnabled: boolean;
      footprint: string;
      identity: VideoIdentity;
      metrics: ViewingMetrics;
    };

export function isContentCommand(value: unknown): value is ContentCommand {
  if (!value || typeof value !== "object" || !("type" in value)) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  switch (candidate.type) {
    case "bvf:get-state":
    case "bvf:refresh":
    case "bvf:clear-all":
      return true;
    case "bvf:set-comment-stamp":
      return typeof candidate.enabled === "boolean";
    case "bvf:clear-current":
      return (
        typeof candidate.expectedVideoKey === "string" &&
        candidate.expectedVideoKey.length > 0
      );
    default:
      return false;
  }
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isNullableMetric(value: unknown): value is number | null {
  return value === null || isFiniteNonNegative(value);
}

function isCoveragePercent(value: unknown): value is number | null {
  return value === null || (isFiniteNonNegative(value) && value <= 100);
}

export function isPageState(value: unknown): value is PageState {
  if (!value || typeof value !== "object" || !("kind" in value)) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  if (candidate.kind === "unsupported") {
    return true;
  }

  if (candidate.kind === "loading") {
    return typeof candidate.commentStampEnabled === "boolean";
  }

  if (
    candidate.kind !== "active" ||
    typeof candidate.commentStampEnabled !== "boolean" ||
    typeof candidate.footprint !== "string" ||
    !candidate.identity ||
    typeof candidate.identity !== "object" ||
    !candidate.metrics ||
    typeof candidate.metrics !== "object"
  ) {
    return false;
  }

  const identity = candidate.identity as Record<string, unknown>;
  const metrics = candidate.metrics as Record<string, unknown>;
  return (
    typeof identity.bvid === "string" &&
    identity.bvid.startsWith("BV") &&
    typeof identity.key === "string" &&
    Number.isInteger(identity.part) &&
    (identity.part as number) > 0 &&
    isCoveragePercent(metrics.coveragePercent) &&
    isFiniteNonNegative(metrics.coveredSeconds) &&
    isNullableMetric(metrics.durationSeconds) &&
    isFiniteNonNegative(metrics.foregroundSeconds) &&
    isNullableMetric(metrics.playheadSeconds)
  );
}
