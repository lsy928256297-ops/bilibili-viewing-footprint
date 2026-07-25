import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { stdout } from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const packageJson = JSON.parse(
  await readFile(path.join(projectRoot, "package.json"), "utf8")
);
const version = packageJson.version;
if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/u.test(version)) {
  throw new Error("package.json must contain a semantic version");
}

const guideUrl = pathToFileURL(
  path.join(
    projectRoot,
    ".output/simple-installer",
    `B站观看足迹-简易安装包-v${version}`,
    "安装说明.html"
  )
).href;
const outputDirectory = path.join(projectRoot, "artifacts/screenshots");
const browser = await chromium.launch({ channel: "chromium" });

try {
  const desktop = await browser.newPage({
    viewport: { width: 1280, height: 800 }
  });
  await desktop.goto(guideUrl, { waitUntil: "load" });
  await desktop.screenshot({
    path: path.join(outputDirectory, "simple-installer-guide.png"),
    fullPage: true
  });

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 }
  });
  await mobile.goto(guideUrl, { waitUntil: "load" });
  await mobile.screenshot({
    path: path.join(outputDirectory, "simple-installer-guide-mobile.png"),
    fullPage: true
  });
} finally {
  await browser.close();
}

stdout.write(`Captured installer guide for v${version}.\n`);
