import { describe, expect, it } from "vitest";
import {
  coveragePercent,
  coveredSeconds,
  extractPlayedIntervals,
  mergeIntervals,
  normalizeIntervals
} from "../src/domain/intervals";

describe("played interval math", () => {
  it("merges overlap, replay, containment, and adjacent samples", () => {
    expect(
      normalizeIntervals([
        { start: 60, end: 120 },
        { start: 0, end: 30 },
        { start: 20, end: 40 },
        { start: 65, end: 80 },
        { start: 40.02, end: 50 }
      ])
    ).toEqual([
      { start: 0, end: 50 },
      { start: 60, end: 120 }
    ]);
  });

  it("keeps skipped media ranges separate", () => {
    const ranges = mergeIntervals(
      [{ start: 0, end: 60 }],
      [{ start: 540, end: 600 }]
    );

    expect(ranges).toEqual([
      { start: 0, end: 60 },
      { start: 540, end: 600 }
    ]);
    expect(coveredSeconds(ranges)).toBe(120);
  });

  it("rejects invalid and zero-width intervals", () => {
    expect(
      normalizeIntervals([
        { start: -1, end: 2 },
        { start: 1, end: 1 },
        { start: Number.NaN, end: 2 },
        { start: 1, end: Number.POSITIVE_INFINITY },
        { start: 2, end: 4 }
      ])
    ).toEqual([{ start: 2, end: 4 }]);
  });

  it("clamps coverage to one hundred percent", () => {
    expect(coveragePercent([{ start: 0, end: 110 }], 100)).toBe(100);
    expect(coveragePercent([{ start: 0, end: 50 }], 100)).toBe(50);
    expect(coveragePercent([{ start: 0, end: 50 }], null)).toBeNull();
  });

  it("extracts browser TimeRanges into normalized ranges", () => {
    const played = {
      length: 3,
      start: (index: number) => [0, 9, 4][index] ?? 0,
      end: (index: number) => [5, 12, 10][index] ?? 0
    } as TimeRanges;

    expect(extractPlayedIntervals(played)).toEqual([{ start: 0, end: 12 }]);
  });
});
