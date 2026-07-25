import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContentCommand, PageState } from "../src/integration/protocol";
import {
  PopupApp,
  type PopupMessenger,
  type PopupTab
} from "../src/popup/popup-app";

const activeState: Extract<PageState, { kind: "active" }> = {
  kind: "active",
  commentStampEnabled: false,
  footprint: "〔本地观看足迹：覆盖25%（25秒）〕",
  identity: {
    bvid: "BV1DAgS6SEqa",
    part: 2,
    key: "BV1DAgS6SEqa:p2"
  },
  metrics: {
    coveragePercent: 25,
    coveredSeconds: 25,
    durationSeconds: 100,
    foregroundSeconds: 20,
    playheadSeconds: 65
  }
};

class FakeMessenger implements PopupMessenger {
  readonly commands: ContentCommand[] = [];

  pageState: PageState = activeState;

  tab: PopupTab = {
    id: 7,
    url: "https://www.bilibili.com/video/BV1DAgS6SEqa?p=2"
  };

  async getActiveTab() {
    return this.tab;
  }

  async send(_tabId: number, command: ContentCommand): Promise<unknown> {
    this.commands.push(command);
    if (command.type === "bvf:set-comment-stamp") {
      this.pageState = {
        ...activeState,
        commentStampEnabled: command.enabled
      };
    }
    if (command.type === "bvf:clear-current" || command.type === "bvf:clear-all") {
      this.pageState = {
        ...activeState,
        metrics: {
          ...activeState.metrics,
          coveragePercent: 0,
          coveredSeconds: 0,
          foregroundSeconds: 0
        },
        footprint: "〔本地观看足迹：覆盖0%（0秒）〕"
      };
    }
    return this.pageState;
  }
}

function root(): HTMLElement {
  const element = document.createElement("main");
  document.body.append(element);
  return element;
}

function click(element: Element | null): void {
  if (!(element instanceof HTMLElement)) {
    throw new Error("Expected a clickable element");
  }
  element.click();
}

describe("popup app", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it("renders active metrics and validated local-only copy", async () => {
    const element = root();
    const messenger = new FakeMessenger();
    const app = new PopupApp(element, messenger);

    await app.start();

    expect(element.textContent).toContain("25%");
    expect(element.textContent).toContain("前台播放");
    expect(element.textContent).toContain("当前进度");
    expect(element.textContent).toContain("1:05");
    expect(element.textContent).toContain("仅存于本机");
    expect(element.textContent).toContain("评论正文不保存、不上传");
    expect(element.textContent).not.toContain("无评论读取");
    expect(
      element.querySelector<HTMLElement>(".progress__fill")?.style.width
    ).toBe("");
    expect(
      element.querySelector<HTMLElement>(".progress__fill")?.style.transform
    ).toBe("scaleX(0.25)");
    expect(messenger.commands).toEqual([{ type: "bvf:get-state" }]);
  });

  it("shows an unsupported state without messaging unrelated pages", async () => {
    const element = root();
    const messenger = new FakeMessenger();
    messenger.tab = { id: 7, url: "https://www.bilibili.com/" };

    await new PopupApp(element, messenger).start();

    expect(element.textContent).toContain("当前页面不支持");
    expect(messenger.commands).toHaveLength(0);
  });

  it("falls back to content messaging when the browser hides the tab URL", async () => {
    const element = root();
    const messenger = new FakeMessenger();
    messenger.tab = { id: 7, url: undefined };

    await new PopupApp(element, messenger).start();

    expect(element.textContent).toContain("内容覆盖");
    expect(messenger.commands).toEqual([{ type: "bvf:get-state" }]);
  });

  it("updates the opt-in switch through the content controller", async () => {
    const element = root();
    const messenger = new FakeMessenger();
    await new PopupApp(element, messenger).start();
    const toggle = element.querySelector<HTMLInputElement>(
      "[data-action='toggle-stamp']"
    );

    expect(toggle?.checked).toBe(false);
    if (!toggle) throw new Error("Expected the comment toggle");
    toggle.checked = true;
    toggle.dispatchEvent(new Event("change", { bubbles: true }));

    await vi.waitFor(() => {
      expect(messenger.commands.at(-1)).toEqual({
        type: "bvf:set-comment-stamp",
        enabled: true
      });
      expect(element.textContent).toContain("评论观看足迹已开启");
    });
  });

  it("clears the current record and confirms before clearing all", async () => {
    const element = root();
    const messenger = new FakeMessenger();
    await new PopupApp(element, messenger).start();

    click(element.querySelector("[data-action='prompt-clear-current']"));
    expect(element.textContent).toContain("清除当前视频的观看记录？");
    expect(messenger.commands.at(-1)).not.toMatchObject({
      type: "bvf:clear-current"
    });
    await vi.waitFor(() => {
      expect(document.activeElement?.textContent).toBe("取消");
    });

    click(element.querySelector("[data-action='clear-current']"));
    await vi.waitFor(() => {
      expect(messenger.commands.at(-1)).toEqual({
        type: "bvf:clear-current",
        expectedVideoKey: "BV1DAgS6SEqa:p2"
      });
      expect(element.textContent).toContain("当前视频的本地记录已清除");
    });

    click(element.querySelector("[data-action='prompt-clear-all']"));
    expect(element.textContent).toContain("清除全部本地观看记录？");
    expect(messenger.commands.at(-1)).not.toEqual({ type: "bvf:clear-all" });

    click(element.querySelector("[data-action='clear-all']"));
    await vi.waitFor(() => {
      expect(messenger.commands.at(-1)).toEqual({ type: "bvf:clear-all" });
      expect(element.textContent).toContain("全部本地观看记录已清除");
    });
  });

  it("cancels destructive confirmation with Escape and restores focus", async () => {
    const element = root();
    const messenger = new FakeMessenger();
    await new PopupApp(element, messenger).start();
    click(element.querySelector("[data-action='prompt-clear-all']"));
    await vi.waitFor(() => {
      expect(document.activeElement?.textContent).toBe("取消");
    });

    element.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
    );

    await vi.waitFor(() => {
      expect(element.textContent).not.toContain("清除全部本地观看记录？");
      expect(document.activeElement?.textContent).toContain("清除全部记录");
    });
    expect(messenger.commands).toEqual([{ type: "bvf:get-state" }]);
  });

  it("shows a recoverable error for a missing content-script receiver", async () => {
    const element = root();
    const messenger = new FakeMessenger();
    messenger.send = vi
      .fn()
      .mockRejectedValue(new Error("Could not establish connection. Receiving end does not exist."));

    await new PopupApp(element, messenger).start();

    expect(element.textContent).toContain("页面脚本尚未就绪");
    expect(element.querySelector("[data-action='retry']")).not.toBeNull();
  });

  it("rejects malformed page-state messages", async () => {
    const element = root();
    const messenger = new FakeMessenger();
    messenger.send = vi.fn().mockResolvedValue({ kind: "active" });

    await new PopupApp(element, messenger).start();

    expect(element.textContent).toContain("暂时无法读取观看足迹");
  });
});
