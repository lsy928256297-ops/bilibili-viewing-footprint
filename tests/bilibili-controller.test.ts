import { beforeEach, describe, expect, it, vi } from "vitest";
import { BilibiliController } from "../src/integration/bilibili-controller";
import {
  type LocalStorageArea,
  STORAGE_KEYS,
  ViewingRepository
} from "../src/storage/repository";

class FakeStorage implements LocalStorageArea {
  readonly values: Record<string, unknown> = {};

  async get(
    keys?: string | string[] | Record<string, unknown> | null
  ): Promise<Record<string, unknown>> {
    if (keys === null || keys === undefined) return { ...this.values };
    if (typeof keys === "string") {
      return keys in this.values ? { [keys]: this.values[keys] } : {};
    }
    if (Array.isArray(keys)) {
      return Object.fromEntries(
        keys.filter((key) => key in this.values).map((key) => [key, this.values[key]])
      );
    }
    return { ...keys, ...this.values };
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.values, items);
  }

  async remove(keys: string | string[]): Promise<void> {
    for (const key of typeof keys === "string" ? [keys] : keys) {
      delete this.values[key];
    }
  }
}

function addVideo(): HTMLVideoElement {
  const player = document.createElement("div");
  const video = document.createElement("video");
  player.id = "bilibili-player";
  player.append(video);
  document.body.append(player);
  for (const [property, value] of Object.entries({
    currentTime: 0,
    duration: 100,
    ended: false,
    paused: false,
    playbackRate: 1,
    readyState: 4,
    seeking: false
  })) {
    Object.defineProperty(video, property, {
      configurable: true,
      get: () => value
    });
  }
  return video;
}

function addCommentBox(): {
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

describe("Bilibili controller", () => {
  beforeEach(() => {
    document.body.replaceChildren();
  });

  it("binds the active video and rebinds on an SPA part change", async () => {
    let url = "https://www.bilibili.com/video/BV1DAgS6SEqa?p=1";
    addVideo();
    const controller = new BilibiliController(
      new ViewingRepository(new FakeStorage()),
      {
        documentRef: document,
        getUrl: () => url,
        scanIntervalMs: 0,
        sessionOptions: { autoSample: false, persistIntervalMs: 0 }
      }
    );

    await controller.start();
    expect(controller.state()).toMatchObject({
      kind: "active",
      identity: { key: "BV1DAgS6SEqa:p1" }
    });

    url = "https://www.bilibili.com/video/BV1DAgS6SEqa?p=2";
    await controller.refresh();
    expect(controller.state()).toMatchObject({
      kind: "active",
      identity: { key: "BV1DAgS6SEqa:p2" }
    });
    await controller.stop();
  });

  it("mounts lazy comment controls and uses the shared opt-in setting", async () => {
    addVideo();
    const { box, editor, publish } = addCommentBox();
    const controller = new BilibiliController(
      new ViewingRepository(new FakeStorage()),
      {
        documentRef: document,
        getUrl: () => "https://www.bilibili.com/video/BV1DAgS6SEqa",
        scanIntervalMs: 0,
        sessionOptions: { autoSample: false, persistIntervalMs: 0 }
      }
    );

    await controller.start();
    expect(
      box.shadowRoot?.querySelector('input[aria-label="附上观看足迹"]')
    ).not.toBeNull();

    await controller.handle({
      type: "bvf:set-comment-stamp",
      enabled: true
    });
    publish.click();
    expect(editor.textContent).toContain("本地观看足迹");
    await controller.stop();
  });

  it("reports unsupported state when the SPA leaves a video page", async () => {
    let url = "https://www.bilibili.com/video/BV1DAgS6SEqa";
    addVideo();
    const controller = new BilibiliController(
      new ViewingRepository(new FakeStorage()),
      {
        documentRef: document,
        getUrl: () => url,
        scanIntervalMs: 0,
        sessionOptions: { autoSample: false, persistIntervalMs: 0 }
      }
    );

    await controller.start();
    url = "https://www.bilibili.com/";
    await controller.refresh();
    expect(controller.state()).toEqual({ kind: "unsupported" });
    await controller.stop();
  });

  it("never reports the previous part after the URL changes", async () => {
    let url = "https://www.bilibili.com/video/BV1DAgS6SEqa?p=1";
    addVideo();
    const controller = new BilibiliController(
      new ViewingRepository(new FakeStorage()),
      {
        documentRef: document,
        getUrl: () => url,
        scanIntervalMs: 0,
        sessionOptions: { autoSample: false, persistIntervalMs: 0 }
      }
    );

    await controller.start();
    url = "https://www.bilibili.com/video/BV1DAgS6SEqa?p=2";

    expect(controller.state()).toEqual({
      kind: "loading",
      commentStampEnabled: false
    });
    await controller.stop();
  });

  it("does not clear the previous video after a part switch", async () => {
    let url = "https://www.bilibili.com/video/BV1DAgS6SEqa?p=1";
    const storage = new FakeStorage();
    const repository = new ViewingRepository(storage);
    await repository.saveSnapshot({
      identity: {
        bvid: "BV1DAgS6SEqa",
        part: 1,
        key: "BV1DAgS6SEqa:p1"
      },
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 10,
      ranges: [{ start: 0, end: 10 }],
      now: Date.now()
    });
    addVideo();
    const controller = new BilibiliController(repository, {
      documentRef: document,
      getUrl: () => url,
      scanIntervalMs: 0,
      sessionOptions: { autoSample: false, persistIntervalMs: 0 }
    });

    await controller.start();
    url = "https://www.bilibili.com/video/BV1DAgS6SEqa?p=2";
    const state = await controller.handle({
      type: "bvf:clear-current",
      expectedVideoKey: "BV1DAgS6SEqa:p1"
    });

    expect(state).toMatchObject({
      kind: "active",
      identity: { key: "BV1DAgS6SEqa:p2" }
    });
    await expect(repository.getRecord("BV1DAgS6SEqa:p1")).resolves.not.toBeNull();
    await controller.stop();
  });

  it("recovers the refresh queue after a transient session failure", async () => {
    class FlakyRepository extends ViewingRepository {
      private shouldFail = true;

      override async getRecord(videoKey: string) {
        if (this.shouldFail) {
          this.shouldFail = false;
          throw new Error("temporary storage failure");
        }
        return super.getRecord(videoKey);
      }
    }

    addVideo();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const controller = new BilibiliController(
      new FlakyRepository(new FakeStorage()),
      {
        documentRef: document,
        getUrl: () => "https://www.bilibili.com/video/BV1DAgS6SEqa",
        scanIntervalMs: 0,
        sessionOptions: { autoSample: false, persistIntervalMs: 0 }
      }
    );

    await controller.start();
    expect(controller.state()).toMatchObject({ kind: "loading" });
    await controller.refresh();
    expect(controller.state()).toMatchObject({ kind: "active" });

    consoleError.mockRestore();
    await controller.stop();
  });

  it("syncs settings and clear-all generation changes from another tab", async () => {
    const storage = new FakeStorage();
    const repository = new ViewingRepository(storage);
    await repository.saveSnapshot({
      identity: {
        bvid: "BV1DAgS6SEqa",
        part: 1,
        key: "BV1DAgS6SEqa:p1"
      },
      generation: 0,
      durationSeconds: 100,
      foregroundDeltaSeconds: 10,
      ranges: [{ start: 0, end: 10 }],
      now: Date.now()
    });
    addVideo();
    const controller = new BilibiliController(repository, {
      documentRef: document,
      getUrl: () => "https://www.bilibili.com/video/BV1DAgS6SEqa",
      scanIntervalMs: 0,
      sessionOptions: { autoSample: false, persistIntervalMs: 0 }
    });

    await controller.start();
    expect(controller.state()).toMatchObject({
      kind: "active",
      commentStampEnabled: false,
      metrics: { coveragePercent: 10 }
    });

    await repository.updateSettings({ commentStampEnabled: true });
    await controller.handleStorageChanges({
      [STORAGE_KEYS.settings]: { newValue: { commentStampEnabled: true } }
    });
    expect(controller.state()).toMatchObject({
      kind: "active",
      commentStampEnabled: true
    });

    await repository.clearAllRecords();
    await controller.handleStorageChanges({
      [STORAGE_KEYS.recordsGeneration]: { newValue: 1 }
    });
    expect(controller.state()).toMatchObject({
      kind: "active",
      metrics: { coveragePercent: 0, coveredSeconds: 0 }
    });
    await controller.stop();
  });
});
