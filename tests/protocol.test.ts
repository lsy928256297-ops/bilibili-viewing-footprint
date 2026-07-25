import { describe, expect, it } from "vitest";
import { isContentCommand, isPageState } from "../src/integration/protocol";

describe("content command protocol", () => {
  it("validates command-specific fields", () => {
    expect(
      isContentCommand({ type: "bvf:set-comment-stamp", enabled: true })
    ).toBe(true);
    expect(
      isContentCommand({
        type: "bvf:clear-current",
        expectedVideoKey: "BV1DAgS6SEqa:p1"
      })
    ).toBe(true);
    expect(
      isContentCommand({ type: "bvf:set-comment-stamp", enabled: "yes" })
    ).toBe(false);
    expect(isContentCommand({ type: "bvf:clear-current" })).toBe(false);
  });
});

describe("page state protocol", () => {
  it("accepts every supported page state", () => {
    expect(isPageState({ kind: "unsupported" })).toBe(true);
    expect(
      isPageState({ kind: "loading", commentStampEnabled: false })
    ).toBe(true);
    expect(
      isPageState({
        kind: "active",
        commentStampEnabled: true,
        footprint: "〔本地观看足迹：覆盖25%（25秒）〕",
        identity: {
          bvid: "BV1DAgS6SEqa",
          part: 1,
          key: "BV1DAgS6SEqa:p1"
        },
        metrics: {
          coveragePercent: 25,
          coveredSeconds: 25,
          durationSeconds: 100,
          foregroundSeconds: 20,
          playheadSeconds: 30
        }
      })
    ).toBe(true);
  });

  it("rejects malformed or unsafe responses", () => {
    expect(isPageState(null)).toBe(false);
    expect(isPageState({ kind: "loading" })).toBe(false);
    expect(
      isPageState({
        kind: "active",
        commentStampEnabled: true,
        footprint: "text",
        identity: { bvid: "BV1", part: 1, key: "BV1:p1" },
        metrics: {
          coveragePercent: 101,
          coveredSeconds: -1,
          durationSeconds: 100,
          foregroundSeconds: 10,
          playheadSeconds: 10
        }
      })
    ).toBe(false);
  });
});
