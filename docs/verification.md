# Verification Record

Date: 2026-07-27 (Asia/Shanghai)

## Automated Gates

- `pnpm verify`: passed.
- Vitest: 12 test files, 58 tests passed.
- Playwright: 1 production-extension smoke test passed in isolated Chromium.
- The final ZIP was extracted into a fresh temporary directory and loaded successfully as an extension in a second clean Chromium profile.
- The simple installer ZIP was extracted with Unicode filenames intact; its optional `右键打开安装助手.command` retained executable permissions, passed `zsh -n`, and its nested `extension` directory loaded as version 1.0.2 in a fresh Chromium profile.
- Unit and DOM tests cover interval merging, seek gaps, replay, 2x playback, hidden tabs, persistence, expiry, SPA changes, rich text, textarea fallback, duplicate insertion, length limits, popup states, destructive confirmation, queue recovery, and cross-tab clearing.
- Playwright loads the production MV3 directory into an isolated Chromium profile.
- The browser smoke test plays a committed WebM fixture, waits for non-zero coverage, enables the real Shadow DOM checkbox, publishes with the keyboard, and verifies that the native fixture handler receives one suffix.
- The smoke test opens the packaged popup page through the loaded extension ID and verifies active metrics, the shared toggle, keyboard focus, Escape cancellation, and local-only copy.
- Fixture networking is intercepted at `https://www.bilibili.com/**`; the test asserts that no other HTTP(S) request occurs.

## Live Bilibili Read-Only Check

Checked URL: `https://www.bilibili.com/video/BV1eQ4y1C7T4/`

An isolated, logged-out Chromium profile loaded the production extension without interacting with the user's browser profile. The check confirmed:

- one player video under `#bilibili-player`;
- an open `<bili-comments>` Shadow Root;
- a nested `<bili-comment-box>` and `<bili-comment-rich-textarea>`;
- `.brt-editor[contenteditable=true]` and the native “发布” button;
- the injected `data-bvf-comment-control` element;
- a live preview such as `〔本地观看足迹：覆盖45%（9秒）〕`.

Bilibili sets the anonymous comment box to `display: none`, so the injected control is correctly hidden with its unavailable host. No comment text was entered and no publish action was executed during the live check.

## Build Audit

Expected production manifest boundary:

```text
permissions: storage, activeTab
content_scripts.matches: https://www.bilibili.com/video/*
host_permissions: none
background service worker: none
```

The release build must contain only packaged JavaScript, CSS, HTML, PNG assets, and the required third-party license notice. Final file inventory and SHA-256 values are recorded after `pnpm verify` and `pnpm zip`.

Final inventory:

```text
Version: 1.0.2
Uncompressed files: 65,890 bytes
Release ZIP: 27,968 bytes
ZIP SHA-256: 80fbf4b34156b084c203ee24f17f39f6837e32b268e57c2701d7c7b55edfa023
Popup screenshot SHA-256: a4f2fb161f0608f1c09718316d394484e68788032fba0d4a4c11d110492e5870
In-page screenshot SHA-256: bedf8b16c0b51ac23c0064b6df2f231ddaf44c72958c3ae28795fd78b54ccf3c
```

Archive entries:

```text
manifest.json
popup.html
assets/popup-*.css
chunks/popup-*.js
content-scripts/content.js
icon-16.png
icon-32.png
icon-48.png
icon-128.png
THIRD_PARTY_NOTICES.txt
```

Static remote-reference review found no remote script, remote font, analytics SDK, or extension-owned external endpoint. The generated popup contains Vite's local `modulepreload` compatibility helper, which can only fetch linked packaged assets; the current popup contains no remote preload link. WXT diagnostic strings and SVG namespace strings are inert text, not outbound requests.

## Installer And Store Assets

- Simple installer ZIP: 193,345 bytes.
- Simple installer SHA-256: `79de608ab91eeb5a5d8e2e512f7a2261371fda14c6fac6fe937fa32e83297278`.
- Desktop guide screenshot: 1280 × 1182, SHA-256 `217b100e3a161f0f02f788e5cfa04fa59fec54ae3ff8818e342b289cea89d366`.
- Mobile guide screenshot: 390 × 1762, SHA-256 `32f2a214b55bf50f1f437c01e0484c2efcacba5de43460c933b41ce70e360273`.
- Chrome Web Store screenshots: two RGB PNG files at exactly 1280 × 800, SHA-256 `541e98954b44a87c825a1ae8286d1d92cb10f1b0baf31bc521cf02de09efc80e` and `65d23c74501e03ccce8ab2af8a432e0333d97e33978504c7983854198fce6e05`.
- Small promo asset: 440 × 280 RGB PNG without visible text, 8,709 bytes, SHA-256 `7117dea197905e256f2a1571a68fbace3cbd96b35f806639532d00561936852e`.
- The 128 px store icon has transparent pixel bounds from `(19, 19)` through `(108, 108)`, satisfying the recommended transparent margin; SHA-256 `75062210c9a1db43f59dd1192bc32e966393832e6c246490a67bcb72aab7f3f3`.
- Desktop and mobile guide layouts were checked with every help section expanded; both had zero horizontal overflow, no text outside the viewport, and no missing images. Keyboard focus, skip-link behavior, and clipboard fallback were also checked.

## Publication Safety

- Gitleaks 8.30.1 scanned the complete pre-publication Git history and working tree and found no secrets.
- `pnpm licenses list --prod` reported only `lucide` under the ISC license.
- `THIRD_PARTY_NOTICES.txt` is included in both the Chrome ZIP and the nested extension inside the simple installer ZIP.
