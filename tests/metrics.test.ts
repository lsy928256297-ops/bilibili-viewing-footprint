import { describe, expect, it } from "vitest";
import {
  createViewingMetrics,
  formatDuration,
  formatViewingFootprint
} from "../src/domain/metrics";
import type { ViewingRecord } from "../src/domain/types";

const record: ViewingRecord = {
  schemaVersion: 1,
  generation: 0,
  bvid: "BV1DAgS6SEqa",
  part: 1,
  key: "BV1DAgS6SEqa:p1",
  durationSeconds: 2_400,
  foregroundSeconds: 726,
  ranges: [
    { start: 0, end: 900 },
    { start: 1_200, end: 2_172 }
  ],
  updatedAt: 1
};

describe("viewing metrics", () => {
  it("creates coverage and foreground metrics from a record", () => {
    expect(createViewingMetrics(record, 1_265)).toEqual({
      coveragePercent: 78,
      coveredSeconds: 1_872,
      durationSeconds: 2_400,
      foregroundSeconds: 726,
      playheadSeconds: 1_265
    });
  });

  it("formats stable Chinese durations without colon timestamps", () => {
    expect(formatDuration(0)).toBe("0秒");
    expect(formatDuration(62)).toBe("1分02秒");
    expect(formatDuration(3_662)).toBe("1小时01分02秒");
  });

  it("formats the default local footprint", () => {
    const metrics = createViewingMetrics(record);
    expect(formatViewingFootprint(metrics)).toBe(
      "〔本地观看足迹：覆盖78%（31分12秒）〕"
    );
    expect(formatViewingFootprint(metrics)).not.toContain(":");
  });

  it("falls back to played duration for unknown total duration", () => {
    const metrics = createViewingMetrics({ ...record, durationSeconds: null });
    expect(formatViewingFootprint(metrics)).toBe(
      "〔本地观看足迹：已播放31分12秒〕"
    );
  });
});
