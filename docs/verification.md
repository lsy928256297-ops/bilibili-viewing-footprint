# Verification Record

Date: 2026-07-26 (Asia/Shanghai)

## Automated Gates

- `pnpm verify`: passed.
- Vitest: 12 test files, 58 tests passed.
- Playwright: 1 production-extension smoke test passed in isolated Chromium.
- The final ZIP was extracted into a fresh temporary directory and loaded successfully as an extension in a second clean Chromium profile.
- The simple installer ZIP was extracted with Unicode filenames intact; its `.command` file retained executable permissions, passed `zsh -n`, and its nested `extension` directory loaded successfully in a fresh Chromium profile.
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
Version: 1.0.1
Uncompressed files: 65,890 bytes
Release ZIP: 27,968 bytes
ZIP SHA-256: 7eb6f2ccc6cca9598ac87c3b3d6feced6d4a5056670961f4d26c880d97a61456
Popup screenshot SHA-256: a5ff08dc7cec30bfd1635510c3606b849b7654bf28c5de5f2c17543545db3051
In-page screenshot SHA-256: 5e0b7dbd8ae52076c1580cc2aff995806ffc531f7bbb9cbb705c0ec802813e3c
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

- Simple installer ZIP: 187,887 bytes.
- Simple installer SHA-256: `1e4574abaddb463ca21798af7e0989f20dd4599bd30520880e4a3105b02997b7`.
- Desktop guide screenshot: 1280 × 1128, SHA-256 `147f7a241cc3b081ec8ada493604eabbb0df27bb78905b102932b84c1be06ce1`.
- Mobile guide screenshot: 390 × 1708, SHA-256 `8e5cc9db31f87e309bc731d29aa63db30321bae67298772fdd13f64a31670252`.
- Chrome Web Store screenshots: two RGB PNG files at exactly 1280 × 800, SHA-256 `541e98954b44a87c825a1ae8286d1d92cb10f1b0baf31bc521cf02de09efc80e` and `65d23c74501e03ccce8ab2af8a432e0333d97e33978504c7983854198fce6e05`.
- Small promo asset: 440 × 280 RGB PNG without visible text, 8,709 bytes, SHA-256 `7117dea197905e256f2a1571a68fbace3cbd96b35f806639532d00561936852e`.
- The 128 px store icon has transparent pixel bounds from `(19, 19)` through `(108, 108)`, satisfying the recommended transparent margin; SHA-256 `75062210c9a1db43f59dd1192bc32e966393832e6c246490a67bcb72aab7f3f3`.
- Desktop and mobile guide layouts were checked for overflow, clipping, missing images, keyboard focus, skip-link behavior, and clipboard fallback.

## Publication Safety

- Gitleaks 8.30.1 scanned the complete pre-publication Git history and working tree and found no secrets.
- `pnpm licenses list --prod` reported only `lucide` under the ISC license.
- `THIRD_PARTY_NOTICES.txt` is included in both the Chrome ZIP and the nested extension inside the simple installer ZIP.
