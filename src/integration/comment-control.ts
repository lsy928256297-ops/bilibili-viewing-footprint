import {
  bindCommentBox,
  findCommentEditor,
  findPublishButton,
  type FootprintInsertResult
} from "./comment-adapter";

const CONTROL_ATTRIBUTE = "data-bvf-comment-control";
const STYLE_ATTRIBUTE = "data-bvf-comment-style";

export interface CommentControlOptions {
  getEnabled: () => boolean;
  getFootprint: () => string;
  setEnabled: (enabled: boolean) => Promise<void>;
}

export interface CommentControlBinding {
  destroy: () => void;
  update: () => void;
}

function insertionMessage(result: FootprintInsertResult): string | null {
  if (result.status === "too-long") {
    return "字数不足，未附加";
  }
  if (result.status === "unsupported") {
    return "当前评论框暂不兼容";
  }
  return null;
}

function ensureStyle(root: ShadowRoot): void {
  if (root.querySelector(`[${STYLE_ATTRIBUTE}]`)) {
    return;
  }

  const style = document.createElement("style");
  style.setAttribute(STYLE_ATTRIBUTE, "");
  style.textContent = `
    .bvf-comment-control {
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      margin-top: 8px;
      color: var(--text2, #61666d);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 12px;
      line-height: 18px;
    }
    .bvf-comment-control label {
      display: inline-flex;
      flex: 0 0 auto;
      align-items: center;
      gap: 5px;
      cursor: pointer;
      user-select: none;
    }
    .bvf-comment-control input {
      width: 14px;
      height: 14px;
      margin: 0;
      accent-color: #fb7299;
    }
    .bvf-comment-control input:focus-visible {
      outline: 2px solid #fb7299;
      outline-offset: 2px;
    }
    .bvf-comment-preview {
      min-width: 0;
      overflow: hidden;
      color: var(--text2, #61666d);
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .bvf-comment-preview[data-state="warning"] {
      color: #a25b00;
    }
  `;
  root.append(style);
}

export function mountCommentControl(
  commentBox: HTMLElement,
  options: CommentControlOptions
): CommentControlBinding | null {
  const root = commentBox.shadowRoot;
  if (
    !root ||
    !findCommentEditor(commentBox) ||
    !findPublishButton(commentBox)
  ) {
    return null;
  }

  const existing = root.querySelector<HTMLElement>(`[${CONTROL_ATTRIBUTE}]`);
  if (existing) {
    return null;
  }

  ensureStyle(root);
  const control = document.createElement("div");
  const label = document.createElement("label");
  const checkbox = document.createElement("input");
  const labelText = document.createElement("span");
  const preview = document.createElement("span");

  control.className = "bvf-comment-control";
  control.setAttribute(CONTROL_ATTRIBUTE, "");
  checkbox.type = "checkbox";
  checkbox.name = "bvf-comment-stamp";
  checkbox.autocomplete = "off";
  checkbox.setAttribute("aria-label", "附上观看足迹");
  labelText.textContent = "附上观看足迹";
  preview.className = "bvf-comment-preview";
  preview.setAttribute("role", "status");
  preview.setAttribute("aria-live", "polite");
  label.append(checkbox, labelText);
  control.append(label, preview);

  const target =
    root.querySelector<HTMLElement>("#body") ??
    root.querySelector<HTMLElement>("#comment-area") ??
    root;
  target.append(control);

  const update = (): void => {
    const footprint = options.getFootprint();
    const enabled = options.getEnabled();
    if (checkbox.checked !== enabled) {
      checkbox.checked = enabled;
    }
    if (preview.textContent !== footprint || preview.dataset.state) {
      preview.textContent = footprint;
      delete preview.dataset.state;
    }
    if (preview.title !== footprint) {
      preview.title = footprint;
    }
  };

  const onChange = (): void => {
    checkbox.disabled = true;
    void options
      .setEnabled(checkbox.checked)
      .catch(() => {
        checkbox.checked = options.getEnabled();
        preview.textContent = "设置保存失败";
        preview.dataset.state = "warning";
      })
      .finally(() => {
        checkbox.disabled = false;
      });
  };

  const unbindPublish = bindCommentBox(commentBox, {
    getFootprint: options.getFootprint,
    isEnabled: options.getEnabled,
    onResult: (result) => {
      const message = insertionMessage(result);
      if (message) {
        preview.textContent = message;
        preview.dataset.state = "warning";
      }
    }
  });

  checkbox.addEventListener("change", onChange);
  update();

  return {
    update,
    destroy: () => {
      unbindPublish();
      checkbox.removeEventListener("change", onChange);
      control.remove();
    }
  };
}
