# stillframe

![CI](https://github.com/byafnan/stillframe/actions/workflows/ci.yml/badge.svg)

Pull single frames and build contact sheets from videos directly in your browser. Files stay on your machine and nothing uploads.

Live demo: https://byafnan.github.io/stillframe/

![stillframe contact sheet preview](docs/preview.png)

## What it does

stillframe opens local MP4, WebM, and MOV videos using your browser's built-in video decoder. You can step frame by frame, copy or save individual stills, or arrange frames into a grid image. If you want a moment from a streaming site like YouTube, you can capture that browser tab directly and scrub through the recorded clip.

## How to use it

### Save a frame from a local video

1. Drop a video onto the page, pick Choose file, or click Load sample clip to test the controls.
2. In Frame mode, drag the timeline slider or use the arrow keys to stop on the exact frame.
3. Choose PNG, WebP, or JPEG.
4. Click Copy to put the frame on your clipboard, or click Export Frame to download it.

### Capture from YouTube or another browser tab

1. Open the video in another tab on a desktop browser.
2. In stillframe, click Capture tab (or Capture in the top bar if a video is already open).
3. Select that video tab in the browser sharing prompt.
4. Click Snap Frame to download the current frame as PNG, or click Record Clip to capture up to 30 seconds.
5. Click Stop & Open when you have the moment. The recorded clip opens in Frame mode so you can step back and forth to the exact frame.

### Build a contact sheet

1. Optional: in Frame mode, move to your start and end times and click In and Out (or press `I` and `O`) to limit the range.
2. Switch to Contact Sheet mode in the top bar.
3. Pick a grid size (`2×2`, `3×3`, `4×3`, or `4×4`), light or dark appearance, and whether to include timestamps or header metadata.
4. Click Export Sheet to download the image.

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

Video decoding depends on your browser's native `<video>` support. Recent versions of Chrome, Edge, Firefox, and Safari play H.264 MP4 and WebM files cleanly. Tab capture needs a desktop browser with `getDisplayMedia` support, such as Chrome, Edge, or Firefox. Mobile browsers hide the Capture tab button automatically.

© Afnan Amirruddin. All rights reserved. Shared for viewing and learning.
