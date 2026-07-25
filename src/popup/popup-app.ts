import { formatDuration } from "../domain/metrics";
import { parseVideoIdentity } from "../domain/video-identity";
import {
  isPageState,
  type ContentCommand,
  type PageState
} from "../integration/protocol";

export interface PopupTab {
  id: number | undefined;
  url: string | undefined;
}

export interface PopupMessenger {
  getActiveTab(): Promise<PopupTab | null>;
  send(tabId: number, command: ContentCommand): Promise<unknown>;
}

type PopupState =
  | { kind: "initial-loading" }
  | PageState
  | { kind: "error"; message: string };

type IconRenderer = (root: HTMLElement) => void;

const GENERIC_ERROR = "暂时无法读取观看足迹，请稍后重试。";
const RECEIVER_ERROR = "页面脚本尚未就绪，请刷新视频页后重试。";

function formatClock(secondsValue: number | null): string {
  if (secondsValue === null || !Number.isFinite(secondsValue)) {
    return "--:--";
  }

  const totalSeconds = Math.max(0, Math.floor(secondsValue));
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return /receiving end|could not establish connection/i.test(message)
    ? RECEIVER_ERROR
    : GENERIC_ERROR;
}

export class PopupApp {
  private busy = false;

  private confirmClear: "all" | "current" | null = null;

  private notice = "";

  private state: PopupState = { kind: "initial-loading" };

  private tabId: number | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly messenger: PopupMessenger,
    private readonly renderIcons: IconRenderer = () => undefined
  ) {
    this.root.addEventListener("click", this.onClick);
    this.root.addEventListener("change", this.onChange);
    this.root.addEventListener("keydown", this.onKeyDown);
  }

  async start(): Promise<void> {
    this.tabId = null;
    this.notice = "";
    this.confirmClear = null;
    this.state = { kind: "initial-loading" };
    this.render();

    try {
      const tab = await this.messenger.getActiveTab();
      if (
        !tab ||
        tab.id === undefined ||
        (tab.url !== undefined && !parseVideoIdentity(tab.url))
      ) {
        this.state = { kind: "unsupported" };
        this.render();
        return;
      }

      this.tabId = tab.id;
      await this.execute({ type: "bvf:get-state" });
    } catch (error) {
      this.state = { kind: "error", message: errorMessage(error) };
      this.render();
    }
  }

  destroy(): void {
    this.root.removeEventListener("click", this.onClick);
    this.root.removeEventListener("change", this.onChange);
    this.root.removeEventListener("keydown", this.onKeyDown);
  }

  private readonly onClick = (event: Event): void => {
    const target = event.target instanceof Element ? event.target : null;
    const action = target?.closest<HTMLElement>("[data-action]")?.dataset.action;

    if (!action || this.busy) {
      return;
    }

    switch (action) {
      case "refresh":
        void this.execute({ type: "bvf:refresh" });
        break;
      case "retry":
        void this.start();
        break;
      case "prompt-clear-current":
        this.confirmClear = "current";
        this.notice = "";
        this.render();
        this.focusAction("cancel-clear");
        break;
      case "clear-current":
        if (this.state.kind === "active") {
          void this.execute(
            {
              type: "bvf:clear-current",
              expectedVideoKey: this.state.identity.key
            },
            "当前视频的本地记录已清除"
          );
        }
        break;
      case "prompt-clear-all":
        this.confirmClear = "all";
        this.notice = "";
        this.render();
        this.focusAction("cancel-clear");
        break;
      case "cancel-clear": {
        const returnAction =
          this.confirmClear === "all"
            ? "prompt-clear-all"
            : "prompt-clear-current";
        this.confirmClear = null;
        this.render();
        this.focusAction(returnAction);
        break;
      }
      case "clear-all":
        void this.execute(
          { type: "bvf:clear-all" },
          "全部本地观看记录已清除"
        );
        break;
    }
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape" || this.confirmClear === null) {
      return;
    }

    event.preventDefault();
    const returnAction =
      this.confirmClear === "all"
        ? "prompt-clear-all"
        : "prompt-clear-current";
    this.confirmClear = null;
    this.render();
    this.focusAction(returnAction);
  };

  private readonly onChange = (event: Event): void => {
    const target = event.target;
    if (
      this.busy ||
      !(target instanceof HTMLInputElement) ||
      target.dataset.action !== "toggle-stamp"
    ) {
      return;
    }

    void this.execute(
      { type: "bvf:set-comment-stamp", enabled: target.checked },
      target.checked ? "评论观看足迹已开启" : "评论观看足迹已关闭"
    );
  };

  private async execute(command: ContentCommand, notice = ""): Promise<void> {
    if (this.tabId === null) {
      return;
    }

    this.busy = true;
    this.notice = "";
    this.confirmClear = null;
    this.render();

    try {
      const response = await this.messenger.send(this.tabId, command);
      if (!isPageState(response)) {
        throw new Error("Invalid page state response");
      }
      this.state = response;
      this.notice =
        command.type === "bvf:clear-current" &&
        (response.kind !== "active" ||
          response.identity.key !== command.expectedVideoKey)
          ? "页面已切换，未清除任何记录"
          : notice;
    } catch (error) {
      this.state = { kind: "error", message: errorMessage(error) };
    } finally {
      this.busy = false;
      this.render();
    }
  }

  private render(): void {
    if (this.busy) {
      this.root.setAttribute("aria-busy", "true");
    } else {
      this.root.removeAttribute("aria-busy");
    }

    if (this.state.kind === "initial-loading") {
      this.renderMessageState(
        "loader-circle",
        "正在读取观看足迹",
        "正在连接当前视频页…",
        true
      );
      return;
    }

    if (this.state.kind === "unsupported") {
      this.renderMessageState(
        "video-off",
        "当前页面不支持",
        "请在 B 站普通视频页打开观看足迹。"
      );
      return;
    }

    if (this.state.kind === "error") {
      this.renderMessageState(
        "circle-alert",
        "暂时无法读取",
        this.state.message,
        false,
        true
      );
      return;
    }

    if (this.state.kind === "loading") {
      this.renderMessageState(
        "loader-circle",
        "正在等待播放器",
        "视频加载完成后，观看数据会自动出现。",
        true,
        true
      );
      return;
    }

    this.renderActive(this.state);
  }

  private renderMessageState(
    icon: string,
    title: string,
    description: string,
    spinning = false,
    retry = false
  ): void {
    this.root.innerHTML = `
      <div class="popup-shell popup-shell--message">
        ${this.header(false)}
        <section class="message-state" aria-live="polite">
          <span class="message-state__icon${spinning ? " is-spinning" : ""}">
            <i data-lucide="${icon}"></i>
          </span>
          <h1 class="message-state__title"></h1>
          <p class="message-state__description"></p>
          ${
            retry
              ? '<button class="button button--primary" type="button" data-action="retry"><i data-lucide="refresh-cw"></i><span>重新读取</span></button>'
              : ""
          }
        </section>
        ${this.privacyFooter()}
      </div>
    `;
    this.setText(".message-state__title", title);
    this.setText(".message-state__description", description);
    this.renderIcons(this.root);
  }

  private renderActive(state: Extract<PageState, { kind: "active" }>): void {
    const coverage = state.metrics.coveragePercent;
    const coverageWidth = Math.min(100, Math.max(0, coverage ?? 0));
    const coverageLabel = coverage === null ? "已播放" : `${Math.round(coverage)}%`;
    const progressText =
      coverage === null
        ? "视频总时长尚不可用"
        : `已覆盖视频内容的 ${Math.round(coverage)}%`;

    this.root.innerHTML = `
      <div class="popup-shell">
        ${this.header(true)}
        <section class="overview" aria-labelledby="coverage-heading">
          <div class="overview__heading">
            <div>
              <p class="eyebrow" data-field="video-part"></p>
              <h1 id="coverage-heading">内容覆盖</h1>
            </div>
            <strong class="coverage-value" data-field="coverage"></strong>
          </div>
          <div class="progress" role="progressbar" aria-label="视频内容覆盖率" aria-valuemin="0" aria-valuemax="100">
            <span class="progress__fill"></span>
          </div>
          <p class="progress-caption" data-field="progress-caption"></p>
        </section>

        <dl class="metrics" aria-label="当前观看数据">
          <div class="metric">
            <dt>已覆盖</dt>
            <dd data-field="covered"></dd>
          </div>
          <div class="metric">
            <dt>前台播放</dt>
            <dd data-field="foreground"></dd>
          </div>
          <div class="metric">
            <dt>当前进度</dt>
            <dd data-field="playhead"></dd>
          </div>
        </dl>

        <section class="stamp-section" aria-labelledby="stamp-heading">
          <div class="section-heading">
            <div>
              <h2 id="stamp-heading">评论观看足迹</h2>
              <p>由你选择是否附加，仍由你手动发布</p>
            </div>
            <label class="switch" title="切换评论观看足迹">
              <input type="checkbox" name="comment-stamp" autocomplete="off" data-action="toggle-stamp" aria-label="附上观看足迹" />
              <span class="switch__track" aria-hidden="true"></span>
            </label>
          </div>
          <div class="stamp-preview" aria-label="评论尾注预览" data-field="footprint"></div>
        </section>

        ${this.renderActions()}
        <p class="notice" role="status" aria-live="polite" data-field="notice"></p>
        ${this.privacyFooter()}
      </div>
    `;

    this.setText("[data-field='video-part']", `${state.identity.bvid} · P${state.identity.part}`);
    this.setText("[data-field='coverage']", coverageLabel);
    this.setText("[data-field='progress-caption']", progressText);
    this.setText("[data-field='covered']", formatDuration(state.metrics.coveredSeconds));
    this.setText("[data-field='foreground']", formatDuration(state.metrics.foregroundSeconds));
    this.setText("[data-field='playhead']", formatClock(state.metrics.playheadSeconds));
    this.setText("[data-field='footprint']", state.footprint);
    this.setText("[data-field='notice']", this.notice);

    const progress = this.root.querySelector<HTMLElement>(".progress");
    if (coverage !== null) {
      progress?.setAttribute("aria-valuenow", String(Math.round(coverage)));
    }
    const progressFill = this.root.querySelector<HTMLElement>(".progress__fill");
    progressFill?.style.setProperty("transform", `scaleX(${coverageWidth / 100})`);

    const checkbox = this.root.querySelector<HTMLInputElement>(
      "[data-action='toggle-stamp']"
    );
    if (checkbox) {
      checkbox.checked = state.commentStampEnabled;
      checkbox.disabled = this.busy;
    }

    for (const control of this.root.querySelectorAll<HTMLButtonElement>("button")) {
      control.disabled = this.busy;
    }
    this.renderIcons(this.root);
  }

  private header(refresh: boolean): string {
    return `
      <header class="app-header">
        <div class="brand">
          <span class="brand__mark"><i data-lucide="footprints"></i></span>
          <div>
            <p class="brand__name">B站观看足迹</p>
            <p class="brand__status"><span aria-hidden="true"></span>仅存于本机</p>
          </div>
        </div>
        ${
          refresh
            ? '<button class="icon-button" type="button" data-action="refresh" aria-label="刷新观看数据" title="刷新观看数据"><i data-lucide="refresh-cw"></i></button>'
            : ""
        }
      </header>
    `;
  }

  private renderActions(): string {
    if (this.confirmClear !== null) {
      const clearingAll = this.confirmClear === "all";
      return `
        <section class="confirm-row" role="group" aria-labelledby="clear-confirm-title">
          <p id="clear-confirm-title">${clearingAll ? "清除全部本地观看记录？" : "清除当前视频的观看记录？"}</p>
          <div>
            <button class="button button--quiet" type="button" data-action="cancel-clear">取消</button>
            <button class="button button--danger" type="button" data-action="${clearingAll ? "clear-all" : "clear-current"}"><i data-lucide="trash-2"></i><span>${clearingAll ? "全部清除" : "清除当前"}</span></button>
          </div>
        </section>
      `;
    }

    return `
      <div class="actions" aria-label="数据操作">
        <button class="button button--quiet" type="button" data-action="prompt-clear-current"><i data-lucide="trash-2"></i><span>清除当前</span></button>
        <button class="button button--quiet-danger" type="button" data-action="prompt-clear-all"><i data-lucide="trash-2"></i><span>清除全部记录</span></button>
      </div>
    `;
  }

  private privacyFooter(): string {
    return `
      <footer class="privacy-status">
        <i data-lucide="shield-check"></i>
        <span>评论正文不保存、不上传 · 记录闲置 7 天后清理</span>
      </footer>
    `;
  }

  private setText(selector: string, value: string): void {
    const element = this.root.querySelector<HTMLElement>(selector);
    if (element) {
      element.textContent = value;
    }
  }

  private focusAction(action: string): void {
    queueMicrotask(() => {
      this.root
        .querySelector<HTMLButtonElement>(`[data-action='${action}']`)
        ?.focus();
    });
  }
}
