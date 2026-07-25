import { expect, test, chromium, type BrowserContext, type Page } from "@playwright/test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const extensionPath = path.join(projectRoot, ".output/chrome-mv3");
const fixturePath = path.join(projectRoot, "tests/e2e/fixtures/bilibili-video.html");
const videoPath = path.join(projectRoot, "tests/e2e/fixtures/sample.webm");
const videoUrl = "https://www.bilibili.com/video/BV1DAgS6SEqa?p=1";

async function extensionId(context: BrowserContext): Promise<string> {
  const page = await context.newPage();
  await page.goto("chrome://extensions/");
  const item = page.locator("extensions-item").filter({ hasText: "B站观看足迹" });
  await expect(item).toHaveCount(1);
  const id = await item.evaluate((element) => element.id);
  await page.close();
  return id;
}

async function installFixtureRoutes(context: BrowserContext): Promise<string[]> {
  const [html, video] = await Promise.all([readFile(fixturePath), readFile(videoPath)]);
  const externalRequests: string[] = [];

  context.on("request", (request) => {
    const url = request.url();
    if (
      (url.startsWith("http://") || url.startsWith("https://")) &&
      !url.startsWith("https://www.bilibili.com/")
    ) {
      externalRequests.push(url);
    }
  });
  await context.route("https://www.bilibili.com/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/sample.webm") {
      await route.fulfill({ body: video, contentType: "video/webm" });
      return;
    }
    if (route.request().resourceType() === "document") {
      await route.fulfill({ body: html, contentType: "text/html; charset=utf-8" });
      return;
    }
    await route.abort();
  });

  return externalRequests;
}

async function openPopupForActivePage(
  context: BrowserContext,
  activePage: Page,
  id: string
): Promise<Page> {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  const reloaded = popup.waitForEvent("domcontentloaded");
  const activated = await popup.evaluate(async () => {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const current = tabs.find((candidate) => candidate.active);
    const tab = tabs.find((candidate) => !candidate.active);
    if (current?.id === undefined || tab?.id === undefined) {
      return false;
    }
    await chrome.tabs.update(tab.id, { active: true });
    window.setTimeout(() => {
      void chrome.tabs.reload(current.id as number);
    }, 0);
    return true;
  });
  expect(activated).toBe(true);
  await expect.poll(() => activePage.evaluate(() => document.visibilityState)).toBe("visible");
  await reloaded;
  return popup;
}

test("loads the MV3 extension and completes the viewing-footprint flow", async () => {
  const userDataDir = await mkdtemp(path.join(tmpdir(), "bvf-playwright-"));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    headless: process.env.PW_HEADLESS !== "0",
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`
    ],
    viewport: { width: 1280, height: 900 }
  });

  try {
    const externalRequests = await installFixtureRoutes(context);
    const id = await extensionId(context);
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(videoUrl, { waitUntil: "domcontentloaded" });

    const toggle = page.getByRole("checkbox", { name: "附上观看足迹" });
    await expect(toggle).toBeVisible();
    const video = page.locator("#bilibili-player video");
    await video.evaluate(async (element: HTMLVideoElement) => {
      element.muted = true;
      await element.play();
    });
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(1);

    const preview = page.getByRole("status").filter({ hasText: "本地观看足迹" });
    await expect(preview).toContainText(/覆盖[1-9][0-9]?%/u);
    await toggle.check();
    const editor = page.getByRole("textbox", { name: "评论正文" });
    await editor.fill("这是一条端到端测试评论");
    const publish = page.getByRole("button", { name: "发布" });
    await publish.focus();
    await publish.press("Enter");

    const firstPublished = await page.evaluate(() =>
      (window as typeof window & { __fixtureState: { lastPublished: string } }).__fixtureState.lastPublished
    );
    expect(firstPublished).toContain("这是一条端到端测试评论");
    expect(firstPublished).toContain("本地观看足迹");

    await publish.press("Enter");
    const secondPublished = await page.evaluate(() =>
      (window as typeof window & { __fixtureState: { lastPublished: string } }).__fixtureState.lastPublished
    );
    expect(secondPublished.match(/本地观看足迹/gu)).toHaveLength(1);

    await page.screenshot({
      path: path.join(projectRoot, "artifacts/screenshots/in-page-control.png"),
      fullPage: true
    });

    const popup = await openPopupForActivePage(context, page, id);
    await expect(popup.getByRole("heading", { name: "内容覆盖" })).toBeVisible();
    await expect(popup.getByText("仅存于本机")).toBeVisible();
    await expect(
      popup.getByRole("checkbox", { name: "附上观看足迹" })
    ).toBeChecked();
    await popup.getByRole("button", { name: "清除全部记录" }).click();
    const cancelClear = popup.getByRole("button", { name: "取消" });
    await expect(cancelClear).toBeFocused();
    await popup.keyboard.press("Escape");
    await expect(
      popup.getByRole("button", { name: "清除全部记录" })
    ).toBeFocused();
    await popup.locator(".popup-shell").screenshot({
      path: path.join(projectRoot, "artifacts/screenshots/popup-active.png")
    });

    const unsupported = await context.newPage();
    await unsupported.goto("https://www.bilibili.com/", { waitUntil: "domcontentloaded" });
    await expect(
      unsupported.getByRole("checkbox", { name: "附上观看足迹" })
    ).toHaveCount(0);
    expect(externalRequests).toEqual([]);
  } finally {
    await context.close();
    await rm(userDataDir, { recursive: true, force: true });
  }
});
