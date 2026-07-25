import { describe, expect, it } from "vitest";
import { parseVideoIdentity } from "../src/domain/video-identity";

describe("Bilibili video identity", () => {
  it("uses BVID and one-based part as the storage key", () => {
    expect(
      parseVideoIdentity("https://www.bilibili.com/video/BV1DAgS6SEqa/?p=3")
    ).toEqual({
      bvid: "BV1DAgS6SEqa",
      part: 3,
      key: "BV1DAgS6SEqa:p3"
    });
  });

  it("defaults malformed or missing parts to part one", () => {
    expect(
      parseVideoIdentity("https://www.bilibili.com/video/BV1DAgS6SEqa")?.part
    ).toBe(1);
    expect(
      parseVideoIdentity("https://www.bilibili.com/video/BV1DAgS6SEqa?p=0")
        ?.part
    ).toBe(1);
  });

  it("rejects unsupported hosts and page types", () => {
    expect(
      parseVideoIdentity("https://m.bilibili.com/video/BV1DAgS6SEqa")
    ).toBeNull();
    expect(
      parseVideoIdentity("https://www.bilibili.com/bangumi/play/ep123")
    ).toBeNull();
    expect(parseVideoIdentity("not a url")).toBeNull();
  });
});
