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
Uncompressed files: 66,298 bytes
Release ZIP: 28,416 bytes
ZIP SHA-256: 058f2d9fa3936adba9215befe57d6006141a0a02d7a8a33000a7a6d7dcd0cc56
Popup screenshot SHA-256: a5ff08dc7cec30bfd1635510c3606b849b7654bf28c5de5f2c17543545db3051
In-page screenshot SHA-256: 344fbb5021d032e94458ed7709056fc8415aafd66c8f8dc90d7199d336cbc13b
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

- Simple installer ZIP: 188,632 bytes.
- Simple installer SHA-256: `cde107b3d00fc91ad3ced86d8e3f2d8a7efa2aba6b5d10ce4ae99ae52ac4a2fd`.
- Desktop guide screenshot: 1280 × 1128, SHA-256 `7a62e58f49c3d91327d3422aea595a28854ae9f98a791dcab2ec52d0ea7c7c41`.
- Mobile guide screenshot: 390 × 1708, SHA-256 `d56b3564411827e3c820cc96906d789290a5d83812a77bf3b5ef31009d1aef1b`.
- Chrome Web Store screenshots: two RGB PNG files at exactly 1280 × 800, SHA-256 `b9c28295442cfdc4058b1fdd81490e7e2d1e4db2134d2c67cceb35301e2e44af` and `6ca4590d98f7431b4f646b6a255d277686c0939dc5d0fced35d770d73dbf6a4c`.
- Desktop and mobile guide layouts were checked for overflow, clipping, missing images, keyboard focus, skip-link behavior, and clipboard fallback.

## Publication Safety

- Gitleaks 8.30.1 scanned the complete pre-publication Git history and working tree and found no secrets.
- `pnpm licenses list --prod` reported only `lucide` under the ISC license.
- `THIRD_PARTY_NOTICES.txt` is included in both the Chrome ZIP and the nested extension inside the simple installer ZIP.
