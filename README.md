# B站观看足迹

一个面向 Chrome 和 Edge 桌面浏览器的 Manifest V3 扩展。它在本地统计 B 站普通视频页中真正连续播放过的内容区间，并由用户选择是否在评论末尾附加一条观看足迹。

```text
〔本地观看足迹：覆盖78%（18分42秒）〕
```

这条尾注是用户自愿展示的本地记录，不是 B 站认证，也不是不可伪造的观看证明。扩展不会代替用户发布评论。

![扩展弹窗](artifacts/screenshots/popup-active.png)

![评论区内联控件](artifacts/screenshots/in-page-control.png)

## 安装

### 最简单的离线安装包

下载并解压 [GitHub Release 简易安装包](https://github.com/lsy928256297-ops/bilibili-viewing-footprint/releases/latest/download/bilibili-viewing-footprint-easy-installer.zip)：

1. 在 Chrome 地址栏打开 `chrome://extensions`。
2. 开启“开发者模式”，点击“加载已解压的扩展程序”。
3. 选择安装包里的 `extension` 文件夹。

需要图文指引时，双击 `安装说明.html`。不需要运行脚本。Mac 用户如果想自动打开所需窗口，可在 Finder 中对 `右键打开安装助手.command` 执行“右键 → 打开”；不要直接双击。完全跳过该助手也不影响安装。

仓库内也保留了同一版本的 [`B站观看足迹-简易安装包-v1.0.2.zip`](artifacts/B站观看足迹-简易安装包-v1.0.2.zip)，便于离线留档。

![简易安装攻略预览](artifacts/screenshots/simple-installer-guide.png)

### 使用发行包

1. 解压 `artifacts/bilibili-viewing-footprint-1.0.2-chrome.zip`。
2. 在 Chrome 打开 `chrome://extensions`，或在 Edge 打开 `edge://extensions`。
3. 开启“开发者模式”。
4. 点击“加载已解压的扩展程序”，选择解压后的目录。

### 从源码构建

需要 Node.js 22 或更新版本，以及 pnpm 11。

```bash
pnpm install
pnpm build
```

然后在浏览器扩展管理页加载 `.output/chrome-mv3`。

## 使用

1. 打开 `https://www.bilibili.com/video/...` 普通视频页并正常播放。
2. 点击扩展图标可查看内容覆盖率、去重覆盖时长、前台播放时间和当前进度。
3. 在弹窗或评论框旁开启“附上观看足迹”。
4. 正常撰写评论并点击 B 站原生“发布”按钮。扩展只在发布动作前更新尾注，最终发布仍由用户完成。

重复发布或数据变化时，旧尾注会被替换，不会反复追加。评论接近字数上限时，扩展会放弃附加尾注，不截断或阻止原评论。

## 统计口径

| 指标 | 含义 |
| --- | --- |
| 内容覆盖 | 正常连续播放过的视频时间轴区间并集，重复观看不重复累计 |
| 已覆盖 | 内容覆盖区间的总时长 |
| 前台播放 | 页面可见或处于画中画时的有效播放墙钟时间 |
| 当前进度 | 评论或查看弹窗时播放头所在位置，不参与覆盖计算 |

暂停、缓冲、拖动跳转、隐藏标签页和异常长采样间隔不计入覆盖。倍速播放按真实播放过的内容区间计算覆盖，前台播放仍按实际经过的墙钟时间计算。

记录按 `BVID + 分P` 隔离，闲置 7 天后自动清理。用户可以单独清除当前视频记录，也可以在二次确认后清除全部记录。

## 隐私与边界

- 所有观看记录只保存在 `chrome.storage.local`。
- 没有后端、分析 SDK、远程脚本或远程字体。
- 不读取 Cookie、账号信息或浏览器历史；仅在发布前于当前页面本地处理评论框内容，以保留正文并追加或更新尾注，不保存、不上传评论正文。
- 不调用 B 站私有评论接口，不自动提交评论。
- 任何人仍可手写相同尾注或修改客户端数据，因此不要把尾注当作认证凭证。

完整说明见 [PRIVACY.md](PRIVACY.md)。

## 兼容范围

- 支持：Chrome/Edge 桌面版，B 站普通视频页 `www.bilibili.com/video/*`。
- 已覆盖：刷新、SPA 视频/分P切换、重复观看、拖动、倍速、隐藏标签页、画中画、富文本评论框、textarea 回退和跨标签页清理。
- 不支持：B 站手机 App、桌面客户端、直播、番剧页和其他视频网站。
- 未登录时，B 站会隐藏评论输入框；扩展仍可统计观看数据，但不会显示不可用的评论控件。

## 开发与验证

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm test:e2e
pnpm verify
pnpm zip
```

`pnpm test:e2e` 会构建扩展并加载到隔离的 Playwright Chromium。测试使用本地拦截的 B 站形态页面，不依赖登录态，也不会向外部网站发送测试请求。

当前验收记录见 [docs/verification.md](docs/verification.md)。

## 目录

```text
entrypoints/        WXT 内容脚本与 popup
src/domain/         覆盖区间、计时与格式化
src/integration/    播放器、评论框和 SPA 生命周期
src/storage/        本地记录、保留期与并发清理
src/popup/          popup 状态与交互
tests/              单元、DOM 和扩展 E2E 测试
artifacts/          当前截图与可安装发行包
```
