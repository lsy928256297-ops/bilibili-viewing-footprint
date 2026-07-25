import { parseVideoIdentity } from "../domain/video-identity";
import type { ExtensionSettings, VideoIdentity } from "../domain/types";
import {
  recordStorageKey,
  STORAGE_KEYS,
  type ViewingRepository
} from "../storage/repository";
import { findCommentBoxes } from "./comment-adapter";
import {
  mountCommentControl,
  type CommentControlBinding
} from "./comment-control";
import {
  PlaybackSession,
  type PlaybackSessionOptions
} from "./playback-session";
import type { ContentCommand, PageState } from "./protocol";

const DEFAULT_SCAN_INTERVAL_MS = 1_000;

export interface BilibiliControllerOptions {
  documentRef?: Document;
  getUrl?: () => string;
  scanIntervalMs?: number;
  sessionOptions?: PlaybackSessionOptions;
}

export interface LocalStorageChanges {
  [key: string]: { newValue?: unknown };
}

export class BilibiliController {
  private readonly commentBindings = new Map<
    HTMLElement,
    CommentControlBinding
  >();

  private readonly documentRef: Document;

  private readonly getUrl: () => string;

  private readonly scanIntervalMs: number;

  private readonly sessionOptions: PlaybackSessionOptions;

  private currentIdentity: VideoIdentity | null = null;

  private currentVideo: HTMLVideoElement | null = null;

  private refreshQueue: Promise<void> = Promise.resolve();

  private scanTimer: number | null = null;

  private session: PlaybackSession | null = null;

  private settings: ExtensionSettings = {
    commentStampEnabled: false,
    retentionDays: 7
  };

  private started = false;

  constructor(
    private readonly repository: ViewingRepository,
    options: BilibiliControllerOptions = {}
  ) {
    this.documentRef = options.documentRef ?? document;
    this.getUrl = options.getUrl ?? (() => location.href);
    this.scanIntervalMs = options.scanIntervalMs ?? DEFAULT_SCAN_INTERVAL_MS;
    this.sessionOptions = options.sessionOptions ?? {};
  }

  async start(): Promise<void> {
    if (this.started) {
      return;
    }

    this.started = true;
    this.settings = await this.repository.getSettings();
    await this.repository.cleanupExpiredRecords();
    try {
      await this.refresh();
    } catch (error) {
      console.error("[Viewing Footprint] Initial refresh failed", error);
    }

    if (this.scanIntervalMs > 0) {
      this.scanTimer = window.setInterval(() => {
        void this.refresh().catch((error: unknown) => {
          console.error("[Viewing Footprint] Refresh failed", error);
        });
      }, this.scanIntervalMs);
    }
  }

  refresh(): Promise<void> {
    const operation = this.refreshQueue
      .catch(() => undefined)
      .then(() => this.performRefresh());
    this.refreshQueue = operation.catch(() => undefined);
    return operation;
  }

  state(): PageState {
    const identity = parseVideoIdentity(this.getUrl());
    if (!identity) {
      return { kind: "unsupported" };
    }

    if (
      !this.session ||
      !this.currentIdentity ||
      this.currentIdentity.key !== identity.key
    ) {
      return {
        kind: "loading",
        commentStampEnabled: this.settings.commentStampEnabled
      };
    }

    const status = this.session.status();
    return {
      kind: "active",
      commentStampEnabled: this.settings.commentStampEnabled,
      footprint: status.footprint,
      identity: this.currentIdentity,
      metrics: status.metrics
    };
  }

  async handle(command: ContentCommand): Promise<PageState> {
    switch (command.type) {
      case "bvf:refresh":
        await this.refresh();
        break;
      case "bvf:set-comment-stamp":
        this.settings = await this.repository.updateSettings({
          commentStampEnabled: command.enabled
        });
        this.updateCommentControls();
        break;
      case "bvf:clear-current":
        await this.refresh();
        if (this.currentIdentity?.key === command.expectedVideoKey) {
          await this.session?.reset();
          this.updateCommentControls();
        }
        break;
      case "bvf:clear-all":
        await this.repository.clearAllRecords();
        await this.session?.reset();
        this.updateCommentControls();
        break;
      case "bvf:get-state":
        await this.refresh();
        break;
    }

    return this.state();
  }

  async handleStorageChanges(changes: LocalStorageChanges): Promise<void> {
    let shouldUpdateControls = false;
    if (STORAGE_KEYS.settings in changes) {
      this.settings = await this.repository.getSettings();
      shouldUpdateControls = true;
    }

    const currentKey = this.currentIdentity?.key;
    const currentRecordChange = currentKey
      ? changes[recordStorageKey(currentKey)]
      : undefined;
    if (
      STORAGE_KEYS.recordsGeneration in changes ||
      (currentRecordChange && currentRecordChange.newValue === undefined)
    ) {
      await this.refresh();
      await this.session?.resetFromStorage();
      shouldUpdateControls = true;
    }
    if (shouldUpdateControls) {
      this.updateCommentControls();
    }
  }

  async stop(): Promise<void> {
    if (this.scanTimer !== null) {
      window.clearInterval(this.scanTimer);
      this.scanTimer = null;
    }
    for (const binding of this.commentBindings.values()) {
      binding.destroy();
    }
    this.commentBindings.clear();
    await this.session?.stop();
    this.session = null;
    this.currentIdentity = null;
    this.currentVideo = null;
  }

  private async performRefresh(): Promise<void> {
    const identity = parseVideoIdentity(this.getUrl());
    const video = this.findVideo();

    if (!identity || !video) {
      if (this.session) {
        await this.session.stop();
      }
      this.session = null;
      this.currentIdentity = null;
      this.currentVideo = null;
      this.pruneCommentControls();
      return;
    }

    const changed =
      this.currentVideo !== video || this.currentIdentity?.key !== identity.key;

    if (changed) {
      await this.session?.stop();
      this.session = null;
      this.currentIdentity = null;
      this.currentVideo = null;
      const nextSession = new PlaybackSession(
        video,
        identity,
        this.repository,
        this.sessionOptions
      );
      await nextSession.start();
      this.currentVideo = video;
      this.currentIdentity = identity;
      this.session = nextSession;
    }

    this.syncCommentControls();
  }

  private findVideo(): HTMLVideoElement | null {
    return (
      this.documentRef.querySelector<HTMLVideoElement>("#bilibili-player video") ??
      this.documentRef.querySelector<HTMLVideoElement>("video")
    );
  }

  private syncCommentControls(): void {
    this.pruneCommentControls();

    for (const commentBox of findCommentBoxes(this.documentRef)) {
      const existing = this.commentBindings.get(commentBox);
      if (existing) {
        existing.update();
        continue;
      }

      const binding = mountCommentControl(commentBox, {
        getEnabled: () => this.settings.commentStampEnabled,
        getFootprint: () =>
          this.session?.status().footprint ??
          "〔本地观看足迹：覆盖0%（0秒）〕",
        setEnabled: async (enabled) => {
          this.settings = await this.repository.updateSettings({
            commentStampEnabled: enabled
          });
          this.updateCommentControls();
        }
      });

      if (binding) {
        this.commentBindings.set(commentBox, binding);
      }
    }
  }

  private updateCommentControls(): void {
    for (const binding of this.commentBindings.values()) {
      binding.update();
    }
  }

  private pruneCommentControls(): void {
    for (const [commentBox, binding] of this.commentBindings) {
      if (!commentBox.isConnected) {
        binding.destroy();
        this.commentBindings.delete(commentBox);
      }
    }
  }
}
