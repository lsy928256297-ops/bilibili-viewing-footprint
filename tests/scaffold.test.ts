import { describe, expect, it } from "vitest";

describe("project scaffold", () => {
  it("runs the test environment", () => {
    expect(document.documentElement).toBeInstanceOf(HTMLElement);
  });
});
