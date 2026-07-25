import { spawnSync } from "node:child_process";
import { access, chmod, cp, mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { stdout } from "node:process";
import { fileURLToPath } from "node:url";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);
const packageName = "B站观看足迹-简易安装包-v1.0.0";
const stagingRoot = path.join(projectRoot, ".output/simple-installer");
const packageRoot = path.join(stagingRoot, packageName);
const artifactPath = path.join(projectRoot, "artifacts", `${packageName}.zip`);
const extensionSource = path.join(projectRoot, ".output/chrome-mv3");

await access(path.join(extensionSource, "manifest.json"));
await rm(stagingRoot, { recursive: true, force: true });
await rm(artifactPath, { force: true });
await mkdir(path.join(packageRoot, "预览"), { recursive: true });
await cp(extensionSource, path.join(packageRoot, "extension"), { recursive: true });
await cp(
  path.join(projectRoot, "installer/安装说明.html"),
  path.join(packageRoot, "安装说明.html")
);
await cp(
  path.join(projectRoot, "installer/双击开始安装.command"),
  path.join(packageRoot, "双击开始安装.command")
);
await cp(
  path.join(projectRoot, "installer/请先看我.txt"),
  path.join(packageRoot, "请先看我.txt")
);
await cp(
  path.join(projectRoot, "artifacts/screenshots/popup-active.png"),
  path.join(packageRoot, "预览/popup-active.png")
);
await cp(
  path.join(projectRoot, "artifacts/screenshots/in-page-control.png"),
  path.join(packageRoot, "预览/in-page-control.png")
);
await chmod(path.join(packageRoot, "双击开始安装.command"), 0o755);

const zipped = spawnSync(
  "/usr/bin/zip",
  ["-qry", artifactPath, packageName],
  { cwd: stagingRoot, encoding: "utf8" }
);

if (zipped.status !== 0) {
  throw new Error(zipped.stderr || "Failed to create installer archive");
}

stdout.write(`${artifactPath}\n`);
