# Bilibili Viewing Footprint - Implementation Plan

## Product Contract

Build a Chrome/Edge Manifest V3 extension for ordinary Bilibili video pages. It records local viewing coverage and optionally appends a plain-text viewing footprint to a comment immediately before the user manually publishes it.

The suffix is a voluntary local record, not verification. The extension never posts comments itself, calls private comment APIs, reads cookies or account data, stores comment text, or sends viewing data off-device.

## Architecture Decisions

- Use WXT with TypeScript for deterministic MV3 builds, content-script packaging, popup entry points, and distributable ZIP output.
- Match only `https://www.bilibili.com/video/*` and request only `storage` and `activeTab`.
- Keep timing in the content script. Do not use a service worker as a timer.
- Key records by `BVID + part number`; never store video titles, user IDs, comment bodies, or full browsing history.
- Store records in `storage.local`, expire inactive records after seven days, and provide current/all-record deletion.
- Treat deduplicated played-content coverage as the primary metric. Track foreground playback time separately.
- Support the current open Shadow DOM comment component and a textarea fallback through a small adapter boundary.
- Insert or replace a single trailing footprint while preserving existing rich text, mentions, emoji, and images.

## Phase 1: Foundation

### Task 1: Project and domain scaffold

Acceptance criteria:

- WXT builds an installable Chrome MV3 directory.
- Unit-test, type-check, lint, build, and ZIP commands are documented and runnable.
- The generated manifest contains no permissions beyond `storage`, `activeTab`, and the Bilibili video-page content-script match.

Verification:

- `pnpm typecheck`
- `pnpm test`
- `pnpm build`

### Task 2: Playback coverage engine

Acceptance criteria:

- Played ranges merge without double-counting overlap or replay.
- A seek changes the playhead but does not fill the skipped interval.
- Foreground playback excludes pause, buffering, hidden-tab gaps, and abnormal sampling gaps.

Verification:

- Unit tests cover continuous playback, disjoint ranges, replay, seek, 2x playback, hidden state, and long gaps.

## Phase 2: Bilibili Integration

### Task 3: Video lifecycle and persistence

Acceptance criteria:

- The tracker rebinds when the `<video>`, BVID, or `p` value changes on SPA navigation.
- Refreshing or revisiting merges with the existing local record.
- Records expire after seven inactive days and can be cleared without affecting settings.

Verification:

- DOM and storage tests cover refresh, SPA replacement, part isolation, expiry, and clearing.

### Task 4: Comment adapter and manual insertion

Acceptance criteria:

- The current `bili-comments > bili-comment-box > bili-comment-rich-textarea` path is supported.
- A plain textarea fallback is supported.
- Repeated publish attempts replace the prior trailing footprint instead of duplicating it.
- Existing structured rich text remains intact.
- A near-limit comment publishes without a suffix rather than losing or truncating user text.

Verification:

- Shadow DOM fixtures cover rich text, emoji-like elements, textarea fallback, duplicate prevention, and the length boundary.

## Phase 3: Product UI

### Task 5: Popup and in-page control

Acceptance criteria:

- Popup shows current coverage, covered duration, foreground playback time, local-only status, and the exact comment preview.
- Popup covers active, unsupported-page, unavailable-video, empty-record, and error states.
- Comment UI has an explicit binary control and visible preview; publishing remains the native Bilibili action.
- Keyboard focus, reduced motion, contrast, narrow width, and long Chinese labels are verified.

Verification:

- Browser screenshots at popup and narrow preview sizes.
- Accessibility and web-interface guideline review of all changed UI files.

### Task 6: Privacy and lifecycle controls

Acceptance criteria:

- Users can clear the current record or all records.
- The UI states that records stay on the device and expire after seven inactive days.
- No network request, analytics package, remote script, or remote font exists in the build.

Verification:

- Static build audit and browser network smoke test.

## Phase 4: Delivery

### Task 7: Extension smoke tests and package

Acceptance criteria:

- A packaged extension loads in an isolated Chromium profile.
- It injects only on matching Bilibili video URLs.
- A Bilibili-shaped fixture verifies the control and comment insertion end to end.
- A live Bilibili page is checked for video discovery and current Shadow DOM compatibility.
- The release ZIP, install instructions, privacy note, and current screenshots are present.

Verification:

- `pnpm verify`
- Inspect `.output/chrome-mv3/manifest.json`.
- Inspect `artifacts/bilibili-viewing-footprint-1.0.0.zip`.

## Definition Of Done

- All automated tests, type checks, lint checks, build checks, and smoke tests pass.
- No requested permission or stored field exceeds the product contract.
- Normal playback, seek, replay, 2x playback, pause/buffer, hidden tab, refresh, SPA navigation, part changes, duplicate insertion, and length boundaries are covered.
- Current popup and in-page screenshots are captured after the final build.
- The unpacked directory and ZIP install cleanly in Chrome/Edge.

