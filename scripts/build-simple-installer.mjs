import { spawnSync } from "node:child_process";
import {
  access,
  chmod,
  cp,
  mkdir,
  readFile,
  rm,
  writeFile
} from "node:fs/promises";
import path from "node:path";
import { stdout } from "node:process";
import { fileURLToPath } from "node:url";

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
const packageName = `B站观看足迹-简易安装包-v${version}`;
const stagingRoot = path.join(projectRoot, ".output/simple-installer");
const packageRoot = path.join(stagingRoot, packageName);
const artifactPath = path.join(projectRoot, "artifacts", `${packageName}.zip`);
const extensionSource = path.join(projectRoot, ".output/chrome-mv3");
const helperName = "右键打开安装助手.command";

await access(path.join(extensionSource, "manifest.json"));
await rm(stagingRoot, { recursive: true, force: true });
await rm(artifactPath, { force: true });
await mkdir(path.join(packageRoot, "预览"), { recursive: true });
await cp(extensionSource, path.join(packageRoot, "extension"), { recursive: true });
const installGuide = await readFile(
  path.join(projectRoot, "installer/安装说明.html"),
  "utf8"
);
await writeFile(
  path.join(packageRoot, "安装说明.html"),
  installGuide.replaceAll("__BVF_VERSION__", version)
);
await cp(
  path.join(projectRoot, "installer", helperName),
  path.join(packageRoot, helperName)
);
const readme = await readFile(
  path.join(projectRoot, "installer/请先看我.txt"),
  "utf8"
);
await writeFile(
  path.join(packageRoot, "请先看我.txt"),
  readme.replaceAll("__BVF_VERSION__", version)
);
await cp(
  path.join(projectRoot, "artifacts/screenshots/popup-active.png"),
  path.join(packageRoot, "预览/popup-active.png")
);
await cp(
  path.join(projectRoot, "artifacts/screenshots/in-page-control.png"),
  path.join(packageRoot, "预览/in-page-control.png")
);
await chmod(path.join(packageRoot, helperName), 0o755);

const zipped = spawnSync(
  "/usr/bin/zip",
  ["-qry", artifactPath, packageName],
  { cwd: stagingRoot, encoding: "utf8" }
);

if (zipped.status !== 0) {
  throw new Error(zipped.stderr || "Failed to create installer archive");
}

stdout.write(`${artifactPath}\n`);
