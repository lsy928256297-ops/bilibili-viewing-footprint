import { beforeEach, describe, expect, it, vi } from "vitest";
import { mountCommentControl } from "../src/integration/comment-control";

function buildCommentBox(): {
  box: HTMLElement;
  editor: HTMLElement;
  publish: HTMLButtonElement;
} {
  const box = document.createElement("bili-comment-box");
  const boxRoot = box.attachShadow({ mode: "open" });
  const rich = document.createElement("bili-comment-rich-textarea");
  const richRoot = rich.attachShadow({ mode: "open" });
  const editor = document.createElement("div");
  const publish = document.createElement("button");

  editor.className = "brt-editor";
  editor.setAttribute("contenteditable", "true");
  publish.id = "pub";
  publish.textContent = "发布";
  richRoot.append(editor);
  boxRoot.append(rich, publish);
  document.body.append(box);

  return { box, editor, publish };
}

describe("in-page comment control", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it("mounts one checkbox and keeps its preview current", () => {
    const { box } = buildCommentBox();
    let enabled = false;
    let footprint = "〔本地观看足迹：覆盖10%（10秒）〕";
    const binding = mountCommentControl(box, {
      getEnabled: () => enabled,
      getFootprint: () => footprint,
      setEnabled: vi.fn(async (next) => {
        enabled = next;
      })
    });

    expect(binding).not.toBeNull();
    expect(mountCommentControl(box, {
      getEnabled: () => enabled,
      getFootprint: () => footprint,
      setEnabled: vi.fn()
    })).toBeNull();

    const checkbox = box.shadowRoot?.querySelector<HTMLInputElement>(
      'input[aria-label="附上观看足迹"]'
    );
    const preview = box.shadowRoot?.querySelector<HTMLElement>("[role=status]");
    expect(checkbox?.checked).toBe(false);
    expect(preview?.textContent).toBe(footprint);

    enabled = true;
    footprint = "〔本地观看足迹：覆盖20%（20秒）〕";
    binding?.update();
    expect(checkbox?.checked).toBe(true);
    expect(preview?.textContent).toBe(footprint);
  });

  it("persists checkbox changes and inserts on native publish", async () => {
    const { box, editor, publish } = buildCommentBox();
    let enabled = false;
    const setEnabled = vi.fn(async (next: boolean) => {
      enabled = next;
    });
    mountCommentControl(box, {
      getEnabled: () => enabled,
      getFootprint: () => "〔本地观看足迹：覆盖50%（1分00秒）〕",
      setEnabled
    });
    const checkbox = box.shadowRoot?.querySelector<HTMLInputElement>(
      'input[aria-label="附上观看足迹"]'
    );

    if (!checkbox) {
      throw new Error("Expected comment footprint checkbox");
    }
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event("change"));
    await Promise.resolve();
    expect(setEnabled).toHaveBeenCalledWith(true);

    publish.click();
    expect(editor.textContent).toContain("覆盖50%");
  });

  it("shows a warning without blocking publish when the comment is full", () => {
    const { box, editor, publish } = buildCommentBox();
    editor.textContent = "x".repeat(1_000);
    mountCommentControl(box, {
      getEnabled: () => true,
      getFootprint: () => "〔本地观看足迹：覆盖50%（1分00秒）〕",
      setEnabled: vi.fn()
    });

    publish.click();

    expect(editor.textContent).toBe("x".repeat(1_000));
    expect(box.shadowRoot?.querySelector("[role=status]")?.textContent).toBe(
      "字数不足，未附加"
    );
  });
});
