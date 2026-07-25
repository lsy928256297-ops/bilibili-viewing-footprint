import { chromium } from "@playwright/test";
import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { stdout } from "node:process";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const source = await readFile(
  path.join(projectRoot, "assets/icon-source.svg"),
  "utf8"
);
const sourceUrl = `data:image/svg+xml;base64,${Buffer.from(source).toString("base64")}`;
const icons = [
  { size: 16, artworkSize: 16 },
  { size: 32, artworkSize: 32 },
  { size: 48, artworkSize: 48 },
  { size: 128, artworkSize: 96 }
];
const browser = await chromium.launch({ channel: "chromium" });

try {
  for (const { size, artworkSize } of icons) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1
    });
    const inset = (size - artworkSize) / 2;
    await page.setContent(`
      <style>
        html, body { width: 100%; height: 100%; margin: 0; background: transparent; }
        img { position: absolute; inset: ${inset}px; width: ${artworkSize}px; height: ${artworkSize}px; }
      </style>
      <img src="${sourceUrl}" alt="" />
    `);
    await page.locator("img").evaluate((image) => image.decode());
    await page.screenshot({
      path: path.join(projectRoot, `public/icon-${size}.png`),
      omitBackground: true
    });
    await page.close();
  }
} finally {
  await browser.close();
}

stdout.write("Generated extension icons (128px store icon includes 16px padding).\n");
