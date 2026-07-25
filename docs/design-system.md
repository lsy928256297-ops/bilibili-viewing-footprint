# Design System - Local Viewing Footprint

## Adaptation Profile

- Product: compact browser-extension utility embedded in a media workflow.
- Primary jobs: scan current coverage, opt into a comment suffix, inspect the exact suffix, clear local data.
- Surfaces: a 360px popup and a narrow inline control inside Bilibili's comment component.
- Density: compact and repeat-use oriented; no marketing hero or explanatory feature cards.
- Visual assets: a small extension icon, progress visualization, and familiar control icons.
- Responsive constraint: stable from 320px to 420px without horizontal scrolling or label clipping.
- Accessibility: semantic controls, visible focus, WCAG contrast, reduced-motion support, and no color-only status.

## Refero Selection

Primary reference: [Things](https://styles.refero.design/style/ec0f5bca-8367-49e7-b8aa-73b3fa09a4a0)

Secondary density reference: [Cal.com](https://styles.refero.design/style/5d7aa503-8cfa-49a4-bd3b-0c2f0f075c70)

Other evaluated candidate: [Goodnotes](https://styles.refero.design/style/c7fe6b78-9ce3-4d69-a3f0-b8310c779e7a)

Things supplies the cool off-white canvas, white working surfaces, near-black ink, cool gray secondary text, hairline borders, system typography, restrained elevation, and one low-frequency action color. Cal.com contributes compact spacing and clear binary control hierarchy. Goodnotes was rejected as the primary source because its cyan-led palette and display tracking are a poorer fit for a small Bilibili utility.

## Tokens

```css
:root {
  --color-canvas: #f2f5f7;
  --color-surface: #ffffff;
  --color-ink: #303336;
  --color-muted: #66707c;
  --color-subtle: #8b949f;
  --color-border: #dfe3e8;
  --color-accent: #fb7299;
  --color-accent-strong: #e85b86;
  --color-accent-contrast: #cf3f70;
  --color-accent-soft: #fff0f5;
  --color-success: #1a7b50;
  --color-warning: #a25b00;
  --color-danger: #c33b52;
  --radius-control: 6px;
  --radius-surface: 8px;
  --space-unit: 4px;
  --shadow-surface: 0 2px 8px rgb(24 28 33 / 8%), 0 0 2px rgb(24 28 33 / 10%);
  --font-ui: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
}
```

## Translation Rules

- Preserve Things' canvas/surface/ink/muted/border relationship and system-font restraint.
- Replace the blue action token with Bilibili pink only for active controls, progress, and focus accents.
- Reduce card radius from 18px to 8px and use 6px for controls to suit a fixed utility surface.
- Use a 4px spacing base with 8/12/16/20px groups; do not import the source site's 80px section rhythm.
- Keep letter spacing at zero. Use 600 for compact headings and 400/500 for labels and body copy.
- Use shadows only for the popup's outer working surface; inline controls use borders and flat backgrounds.
- Use Lucide icons for destructive, refresh, status, and settings actions. Every icon-only control gets a tooltip and accessible name.
- Avoid gradients, glass effects, decorative blobs, oversized headings, nested cards, pill-shaped text buttons, and Bilibili trademark artwork.
