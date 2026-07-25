import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const outputDirectory = path.join(projectRoot, "artifacts/store");

await mkdir(outputDirectory, { recursive: true });
const browser = await chromium.launch({ channel: "chromium" });

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(
    pathToFileURL(path.join(projectRoot, "store/screenshots.html")).href,
    { waitUntil: "load" }
  );

  const coverage = page.locator("#coverage");
  const comments = page.locator("#comments");
  const smallPromo = page.locator("#small-promo");
  const commentImage = comments.locator(".comment-shot img");
  const promoIcon = smallPromo.locator(".promo-icon-frame img");
  if (
    (await coverage.count()) !== 1 ||
    (await comments.count()) !== 1 ||
    (await smallPromo.count()) !== 1 ||
    (await commentImage.count()) !== 1 ||
    (await promoIcon.count()) !== 1
  ) {
    throw new Error("Store screenshot template is incomplete");
  }

  await coverage.screenshot({
    path: path.join(outputDirectory, "screenshot-1-coverage.png")
  });
  await comments.scrollIntoViewIfNeeded();
  await commentImage.waitFor({ state: "visible" });
  await comments.screenshot({
    path: path.join(outputDirectory, "screenshot-2-comment.png")
  });

  await smallPromo.scrollIntoViewIfNeeded();
  await promoIcon.waitFor({ state: "visible" });
  const promoBounds = await smallPromo.boundingBox();
  if (promoBounds?.width !== 440 || promoBounds.height !== 280) {
    throw new Error(
      `Small promo must render at 440x280; received ${promoBounds?.width ?? "unknown"}x${promoBounds?.height ?? "unknown"}`
    );
  }
  await smallPromo.screenshot({
    path: path.join(outputDirectory, "small-promo-440x280.png")
  });
} finally {
  await browser.close();
}
