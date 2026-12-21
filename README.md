# stillframe

![CI](https://github.com/byafnan/stillframe/actions/workflows/ci.yml/badge.svg)

Extract single frames and build contact sheets from local video files in your browser. Nothing uploads to a server.

Live demo: https://byafnan.github.io/stillframe/

![stillframe contact sheet preview](docs/preview.png)

## What it does

- Opens local MP4, WebM, and MOV files supported by your browser.
- Steps forward and back by 1 frame or 10 frames with keyboard or dock buttons.
- Copies the current frame to the clipboard or saves it as PNG, WebP, or JPEG.
- Generates 2×2, 3×3, 4×3, and 4×4 contact sheets with optional timestamps, header metadata, and light or dark sheet themes.
- Lets you set In and Out points in Frame mode to sample only part of a video.
- Includes a built-in calibration clip so you can try the controls without picking a file.

## How to use it

1. Drop a video onto the page, click **Choose file**, or click **Load sample clip**.
2. In **Frame** mode, scrub the timeline or use the arrow keys to land on a frame. Click **Copy** or **Export Frame**.
3. Use **In** and **Out** (or press `I` and `O`) if you want a contact sheet for a specific section.
4. Switch to **Contact Sheet** mode, pick a grid size and appearance, then click **Export Sheet**.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play or pause |
| `←` / `→` | Step 1 frame |
| `Shift` + `←` / `→` | Step 10 frames |
| `I` / `O` | Set In or Out trim point |
| `C` | Copy current frame |
| `S` | Export current frame or contact sheet |
| `?` | Show shortcut list |

## Local development

Requires Node.js 20 or newer.

```bash
npm install
npm run dev
```

## Checks and tests

```bash
npm run typecheck
npm test
npm run build
```

## Browser support

Decoding relies on your browser's native `<video>` support. Modern Chrome, Edge, Firefox, and Safari handle H.264 MP4 and WebM clips well.

© Afnan Amirruddin. All rights reserved. Shared for viewing and learning.
