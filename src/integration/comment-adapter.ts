import { queryAllDeep, queryDeep } from "./shadow-dom";

export const DEFAULT_COMMENT_MAX_LENGTH = 1_000;
export const FOOTPRINT_PREFIX = "〔本地观看足迹：";

const FOOTPRINT_PATTERN = /(?:\r?\n)?〔本地观看足迹：[^〕]*〕\s*$/u;

type CommentEditor = HTMLElement | HTMLTextAreaElement;

export type FootprintInsertStatus =
  | "inserted"
  | "updated"
  | "unchanged"
  | "too-long"
  | "unsupported";

export interface FootprintInsertResult {
  status: FootprintInsertStatus;
  textLength: number;
}

export interface CommentBoxBindingOptions {
  getFootprint: () => string;
  isEnabled: () => boolean;
  maxLength?: number;
  onResult?: (result: FootprintInsertResult) => void;
}

function editorText(editor: CommentEditor): string {
  return editor instanceof HTMLTextAreaElement
    ? editor.value
    : (editor.textContent ?? "");
}

function nextEditorText(current: string, footprint: string): string {
  const withoutFootprint = current.replace(FOOTPRINT_PATTERN, "");
  const separator = withoutFootprint.length > 0 ? "\n" : "";
  return `${withoutFootprint}${separator}${footprint}`;
}

function dispatchInput(editor: CommentEditor, text: string): void {
  const event = new InputEvent("input", {
    bubbles: true,
    composed: true,
    data: text,
    inputType: "insertText"
  });
  editor.dispatchEvent(event);
}

function setTextareaValue(editor: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value"
  )?.set;

  if (setter) {
    setter.call(editor, value);
  } else {
    editor.value = value;
  }
}

function textNodes(root: HTMLElement): Text[] {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  let node = walker.nextNode();

  while (node) {
    nodes.push(node as Text);
    node = walker.nextNode();
  }

  return nodes;
}

function replaceRichText(editor: HTMLElement, next: string, current: string): void {
  const match = FOOTPRINT_PATTERN.exec(current);
  const documentRef = editor.ownerDocument;
  const range = documentRef.createRange();

  if (match?.index !== undefined) {
    const nodes = textNodes(editor);
    let offset = 0;
    let startNode: Text | null = null;
    let startOffset = 0;

    for (const node of nodes) {
      const nextOffset = offset + node.data.length;
      if (match.index <= nextOffset) {
        startNode = node;
        startOffset = Math.max(0, match.index - offset);
        break;
      }
      offset = nextOffset;
    }

    const endNode = nodes.at(-1);
    if (startNode && endNode) {
      range.setStart(startNode, startOffset);
      range.setEnd(endNode, endNode.data.length);
      range.deleteContents();
    }
  }

  const baseText = current.replace(FOOTPRINT_PATTERN, "");
  const suffix = next.slice(baseText.length);
  range.selectNodeContents(editor);
  range.collapse(false);
  range.insertNode(documentRef.createTextNode(suffix));
  range.collapse(false);

  const selection = documentRef.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

export function insertOrReplaceFootprint(
  editor: CommentEditor | null,
  footprint: string,
  maxLength = DEFAULT_COMMENT_MAX_LENGTH
): FootprintInsertResult {
  if (!editor || !footprint.startsWith(FOOTPRINT_PREFIX)) {
    return { status: "unsupported", textLength: 0 };
  }

  const current = editorText(editor);
  const next = nextEditorText(current, footprint);

  if (next.length > maxLength) {
    return { status: "too-long", textLength: current.length };
  }

  if (next === current) {
    return { status: "unchanged", textLength: current.length };
  }

  const hadFootprint = FOOTPRINT_PATTERN.test(current);

  if (editor instanceof HTMLTextAreaElement) {
    setTextareaValue(editor, next);
  } else {
    replaceRichText(editor, next, current);
  }

  dispatchInput(editor, footprint);
  return {
    status: hadFootprint ? "updated" : "inserted",
    textLength: next.length
  };
}

export function findCommentBoxes(root: Document): HTMLElement[] {
  const boxes = new Set(
    root.querySelectorAll<HTMLElement>("bili-comment-box")
  );

  for (const comments of root.querySelectorAll<HTMLElement>("bili-comments")) {
    if (!comments.shadowRoot) {
      continue;
    }
    for (const box of queryAllDeep<HTMLElement>(
      comments.shadowRoot,
      "bili-comment-box"
    )) {
      boxes.add(box);
    }
  }

  return [...boxes];
}

export function findCommentEditor(commentBox: HTMLElement): CommentEditor | null {
  const root = commentBox.shadowRoot;
  if (!root) {
    return null;
  }

  return (
    queryDeep<HTMLElement>(root, '.brt-editor[contenteditable="true"]') ??
    queryDeep<HTMLTextAreaElement>(root, "textarea#input, textarea")
  );
}

export function findPublishButton(
  commentBox: HTMLElement
): HTMLButtonElement | null {
  const root = commentBox.shadowRoot;
  if (!root) {
    return null;
  }

  const byId = queryDeep<HTMLButtonElement>(root, "button#pub, #pub button");
  if (byId) {
    return byId;
  }

  return (
    queryAllDeep<HTMLButtonElement>(root, "button").find(
      (button) => button.textContent?.trim() === "发布"
    ) ?? null
  );
}

export function bindCommentBox(
  commentBox: HTMLElement,
  options: CommentBoxBindingOptions
): () => void {
  const publishButton = findPublishButton(commentBox);
  if (!publishButton) {
    return () => undefined;
  }

  const onPublish = (): void => {
    if (!options.isEnabled()) {
      return;
    }

    const result = insertOrReplaceFootprint(
      findCommentEditor(commentBox),
      options.getFootprint(),
      options.maxLength
    );
    options.onResult?.(result);
  };

  publishButton.addEventListener("click", onPublish, true);
  return () => publishButton.removeEventListener("click", onPublish, true);
}
