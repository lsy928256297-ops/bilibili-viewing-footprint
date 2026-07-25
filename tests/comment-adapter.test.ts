import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  bindCommentBox,
  findCommentBoxes,
  findCommentEditor,
  findPublishButton,
  insertOrReplaceFootprint
} from "../src/integration/comment-adapter";

const firstFootprint = "〔本地观看足迹：覆盖50%（1分00秒）〕";
const updatedFootprint = "〔本地观看足迹：覆盖75%（1分30秒）〕";

function buildModernCommentBox(): {
  box: HTMLElement;
  editor: HTMLElement;
  publish: HTMLButtonElement;
} {
  const comments = document.createElement("bili-comments");
  const commentsRoot = comments.attachShadow({ mode: "open" });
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
  commentsRoot.append(box);
  document.body.append(comments);

  return { box, editor, publish };
}

describe("Bilibili comment adapter", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it("finds nested modern comment surfaces through open shadow roots", () => {
    const { box, editor, publish } = buildModernCommentBox();

    expect(findCommentBoxes(document)).toEqual([box]);
    expect(findCommentEditor(box)).toBe(editor);
    expect(findPublishButton(box)).toBe(publish);
  });

  it("preserves structured rich text while inserting and updating one suffix", () => {
    const { editor } = buildModernCommentBox();
    const mention = document.createElement("span");
    const emoji = document.createElement("img");
    const inputListener = vi.fn();

    mention.dataset.userId = "123";
    mention.textContent = "@某位用户";
    emoji.alt = "[微笑]";
    editor.append(mention, emoji, document.createTextNode(" 这段说得很好"));
    editor.addEventListener("input", inputListener);

    expect(insertOrReplaceFootprint(editor, firstFootprint).status).toBe(
      "inserted"
    );
    expect(insertOrReplaceFootprint(editor, updatedFootprint).status).toBe(
      "updated"
    );
    expect(editor.querySelector("span")).toBe(mention);
    expect(editor.querySelector("img")).toBe(emoji);
    expect(editor.textContent).toContain(updatedFootprint);
    expect(editor.textContent).not.toContain(firstFootprint);
    expect(editor.textContent?.match(/本地观看足迹/gu)).toHaveLength(1);
    expect(inputListener).toHaveBeenCalledTimes(2);
  });

  it("uses the native setter for a textarea fallback", () => {
    const textarea = document.createElement("textarea");
    const inputListener = vi.fn();
    textarea.value = "原评论";
    textarea.addEventListener("input", inputListener);

    expect(insertOrReplaceFootprint(textarea, firstFootprint).status).toBe(
      "inserted"
    );
    expect(textarea.value).toBe(`原评论\n${firstFootprint}`);
    expect(inputListener).toHaveBeenCalledOnce();
  });

  it("does not change a comment that lacks room for the suffix", () => {
    const textarea = document.createElement("textarea");
    textarea.value = "123456789";

    expect(insertOrReplaceFootprint(textarea, firstFootprint, 10)).toEqual({
      status: "too-long",
      textLength: 9
    });
    expect(textarea.value).toBe("123456789");
  });

  it("inserts on pointer and keyboard publish clicks only when enabled", () => {
    const { box, editor, publish } = buildModernCommentBox();
    const onResult = vi.fn();
    let enabled = false;
    const unbind = bindCommentBox(box, {
      getFootprint: () => firstFootprint,
      isEnabled: () => enabled,
      onResult
    });

    publish.click();
    expect(editor.textContent).toBe("");

    enabled = true;
    publish.click();
    expect(editor.textContent).toContain(firstFootprint);
    expect(onResult).toHaveBeenCalledWith(
      expect.objectContaining({ status: "inserted" })
    );

    publish.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "Enter" })
    );
    publish.click();
    expect(editor.textContent?.match(/本地观看足迹/gu)).toHaveLength(1);

    unbind();
  });
});
