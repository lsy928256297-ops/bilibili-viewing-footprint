import { browser } from "wxt/browser";
import { BilibiliController } from "../src/integration/bilibili-controller";
import {
  isContentCommand,
  type ContentCommand
} from "../src/integration/protocol";
import {
  type LocalStorageArea,
  ViewingRepository
} from "../src/storage/repository";

export default defineContentScript({
  matches: ["https://www.bilibili.com/video/*"],
  runAt: "document_idle",
  main(ctx) {
    const repository = new ViewingRepository(
      browser.storage.local as LocalStorageArea
    );
    const controller = new BilibiliController(repository);
    const ready = controller.start();
    const onMessage = async (message: unknown): Promise<unknown> => {
      if (!isContentCommand(message)) {
        return undefined;
      }
      await ready;
      return controller.handle(message as ContentCommand);
    };
    const onStorageChanged = (
      changes: Record<string, { newValue?: unknown }>,
      areaName: string
    ): void => {
      if (areaName !== "local") {
        return;
      }
      void ready
        .then(() => controller.handleStorageChanges(changes))
        .catch((error: unknown) => {
          console.error("[Viewing Footprint] Storage sync failed", error);
        });
    };

    browser.runtime.onMessage.addListener(onMessage);
    browser.storage.onChanged.addListener(onStorageChanged);
    void ready.catch((error: unknown) => {
      console.error("[Viewing Footprint] Failed to start", error);
    });

    ctx.onInvalidated(() => {
      browser.runtime.onMessage.removeListener(onMessage);
      browser.storage.onChanged.removeListener(onStorageChanged);
      void controller.stop();
    });
  }
});
