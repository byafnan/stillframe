import './styles/tokens.css';
import './styles/app.css';
import {
  renderContactSheet,
  type SheetFrame,
  type SheetOptions,
} from './core/contactSheet';
import {
  buildExportFilename,
  canvasToBlob,
  captureFrameCanvas,
  copyCanvasToClipboard,
  downloadBlob,
  formatToMime,
  type ExportFormat,
} from './core/exporter';
import { generateSampleVideoBlob } from './core/sampleClip';
import {
  buildCaptureFilename,
  createTabRecorder,
  isTabCaptureSupported,
  MAX_CAPTURE_SECONDS,
  requestTabStream,
  type TabRecorderHandle,
} from './core/tabCapture';
import {
  DEFAULT_FPS,
  formatCompactTime,
  formatTimecode,
  frameIndex,
  sampleTimestamps,
  stepFrame,
} from './core/timecode';
import { icons } from './ui/icons';

type AppMode = 'frame' | 'sheet';
type ThemeMode = 'light' | 'dark';

interface GridPreset {
  label: string;
  cols: number;
  rows: number;
}

const GRID_PRESETS: GridPreset[] = [
  { label: '2×2', cols: 2, rows: 2 },
  { label: '3×3', cols: 3, rows: 3 },
  { label: '4×3', cols: 4, rows: 3 },
  { label: '4×4', cols: 4, rows: 4 },
];

const SUPPORTED_EXT_RE = /\.(mp4|webm|mov|m4v|ogv|ogg)$/i;
const DECODE_TIMEOUT_MS = 10_000;

const state = {
  mode: 'frame' as AppMode,
  theme: (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') as ThemeMode,
  objectUrl: null as string | null,
  fileName: '',
  duration: 0,
  videoWidth: 0,
  videoHeight: 0,
  currentTime: 0,
  inPoint: 0,
  outPoint: 0,
  hasTrim: false,
  frameFormat: 'png' as ExportFormat,
  sheetFormat: 'png' as ExportFormat,
  sheetGrid: GRID_PRESETS[1],
  sheetRange: 'full' as 'full' | 'trim',
  sheetTimestamps: true,
  sheetHeader: true,
  sheetTheme: 'light' as ThemeMode,
  sheetRunId: 0,
  sheetAbort: null as AbortController | null,
  cachedFramesKey: '',
  cachedFrames: [] as SheetFrame[],
  cleanupDurationFix: null as (() => void) | null,
  captureStream: null as MediaStream | null,
  captureRecorder: null as TabRecorderHandle | null,
  isGeneratingSample: false,
  toastTimer: 0,
  rvfcHandle: 0,
};

const appRoot = document.getElementById('app');
if (!appRoot) {
  throw new Error('Root #app element is missing.');
}

appRoot.innerHTML = `
  <div class="shell">
    <header class="topbar">
      <div class="topbar-left">
        <div class="brand">
          ${icons.film(18)}
          <span class="brand-text">stillframe</span>
        </div>
        <div id="metaPill" class="meta-pill is-hidden">
          <span id="metaTitle" class="meta-title"></span>
          <span id="metaSpecs"></span>
        </div>
      </div>

      <div class="topbar-center">
        <div class="segmented" role="group" aria-label="Workspace mode">
          <button id="modeFrameBtn" type="button" aria-pressed="true" disabled>Frame</button>
          <button id="modeSheetBtn" type="button" aria-pressed="false" disabled>Contact Sheet</button>
        </div>
      </div>

      <div class="topbar-right">
        <button id="captureTopBtn" class="btn is-hidden" type="button" title="Capture a browser tab">
          ${icons.monitor(15)}
          <span class="btn-label-desktop">Capture</span>
        </button>
        <button id="openBtn" class="btn is-hidden" type="button" title="Open video file">
          ${icons.folder(15)}
          <span class="btn-label-desktop">Open</span>
        </button>
        <button id="themeBtn" class="btn btn-quiet btn-icon" type="button" aria-label="Switch to dark theme" title="Toggle theme"></button>
        <button id="helpBtn" class="btn btn-quiet btn-icon" type="button" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">
          ${icons.keyboard(16)}
        </button>
      </div>
    </header>

    <input id="fileInput" class="sr-only" type="file" tabindex="-1" aria-hidden="true" accept="video/*,.mp4,.webm,.mov,.m4v,.ogv" />

    <div id="errorBanner" class="banner is-hidden" role="alert">
      <span class="banner-text">${icons.alert(15)}<span id="errorText"></span></span>
      <button id="errorClose" class="btn btn-quiet btn-icon" type="button" aria-label="Dismiss error">${icons.close(14)}</button>
    </div>

    <main id="mainContent" class="workspace" tabindex="-1">
      <section id="emptyView" class="empty-wrap" aria-label="Load video">
        <div id="dropzone" class="dropzone">
          <div class="dropzone-icon">${icons.upload(26)}</div>
          <h1>Open a video</h1>
          <p>Scrub frame by frame, save clean stills, or build a contact sheet. MP4, WebM, and MOV.</p>
          <div class="dropzone-actions">
            <button id="browseBtn" class="btn btn-primary btn-lg" type="button">
              ${icons.folder(15)}
              <span>Choose file</span>
            </button>
            <button id="captureEmptyBtn" class="btn btn-lg" type="button">
              ${icons.monitor(15)}
              <span>Capture tab</span>
            </button>
            <button id="sampleBtn" class="btn btn-lg" type="button">
              <span>Load sample clip</span>
            </button>
          </div>
          <p class="dropzone-note">Everything stays in your browser. Nothing uploads.</p>
        </div>
      </section>

      <section id="captureView" class="studio is-hidden" aria-label="Browser tab capture">
        <div class="stage-well">
          <video id="captureVideo" class="video-frame" aria-label="Live tab preview" autoplay playsinline muted></video>
        </div>

        <div class="dock">
          <div class="dock-controls">
            <div class="capture-status" role="status" aria-live="polite">
              <span id="captureDot" class="capture-dot" aria-hidden="true"></span>
              <span id="captureStatusText">Tab ready. Snap a frame or record up to 30s.</span>
            </div>

            <div class="export-group">
              <button id="captureCancelBtn" class="btn" type="button">Cancel</button>
              <button id="captureSnapBtn" class="btn" type="button">
                ${icons.download(14)}
                <span>Snap Frame</span>
              </button>
              <button id="captureRecordBtn" class="btn btn-primary" type="button">
                ${icons.record(13)}
                <span>Record Clip</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section id="frameView" class="studio is-hidden" aria-label="Frame extractor">
        <div id="frameStage" class="stage-well">
          <video id="videoEl" class="video-frame" aria-label="Video preview" playsinline preload="auto" muted></video>
        </div>

        <div class="dock">
          <div class="scrub-row">
            <div class="scrub-track">
              <div id="scrubRangeBand" class="scrub-range-band is-hidden"></div>
              <input
                id="scrubber"
                class="scrubber"
                type="range"
                min="0"
                max="0"
                step="0.001"
                value="0"
                aria-label="Video timeline"
              />
              <div id="scrubTooltip" class="scrub-tooltip" aria-hidden="true">00:00.00</div>
            </div>
          </div>

          <div class="dock-controls">
            <div class="transport-group">
              <button id="back10Btn" class="btn btn-quiet btn-icon" type="button" aria-label="Back 10 frames" title="Back 10 frames (Shift+Left)">${icons.fastBack(15)}</button>
              <button id="back1Btn" class="btn btn-quiet btn-icon" type="button" aria-label="Previous frame" title="Previous frame (Left)">${icons.stepBack(15)}</button>
              <button id="playBtn" class="btn btn-icon" type="button" aria-label="Play" title="Play or pause (Space)">${icons.play(16)}</button>
              <button id="fwd1Btn" class="btn btn-quiet btn-icon" type="button" aria-label="Next frame" title="Next frame (Right)">${icons.stepForward(15)}</button>
              <button id="fwd10Btn" class="btn btn-quiet btn-icon" type="button" aria-label="Forward 10 frames" title="Forward 10 frames (Shift+Right)">${icons.fastForward(15)}</button>
            </div>

            <div class="time-group">
              <span id="timeReadout" class="time-readout">00:00.00</span>
              <span id="timeTotal" class="time-sub">/ 00:00.00 · Frame 0</span>
              <button id="setInBtn" class="btn btn-trim" type="button" title="Set In point (I)">In</button>
              <button id="setOutBtn" class="btn btn-trim" type="button" title="Set Out point (O)">Out</button>
              <button id="trimClearBtn" class="trim-chip is-hidden" type="button" title="Click to clear In/Out range"></button>
            </div>

            <div class="export-group">
              <select id="frameFormat" class="select" aria-label="Frame export format">
                <option value="png">PNG</option>
                <option value="webp">WebP</option>
                <option value="jpeg">JPEG</option>
              </select>
              <button id="copyFrameBtn" class="btn" type="button" aria-label="Copy current frame" title="Copy current frame (C)">
                ${icons.copy(14)}
                <span>Copy</span>
              </button>
              <button id="exportFrameBtn" class="btn btn-primary" type="button" title="Export current frame (S)">
                ${icons.download(14)}
                <span>Export Frame</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section id="sheetView" class="sheet-layout is-hidden" aria-label="Contact sheet builder">
        <div id="sheetStage" class="stage-well">
          <div class="sheet-preview-wrap">
            <canvas id="sheetCanvas" class="sheet-canvas" role="img" aria-label="Contact sheet preview"></canvas>
            <div id="sheetStatus" class="time-sub"></div>
            <div
              id="sheetProgressWrap"
              class="progress-bar is-hidden"
              role="progressbar"
              aria-label="Contact sheet rendering progress"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow="0"
            >
              <div id="sheetProgressFill" class="progress-bar-fill"></div>
            </div>
          </div>
        </div>

        <aside class="inspector" aria-label="Contact sheet settings">
          <div class="field">
            <span class="field-label">Grid</span>
            <div id="gridPresets" class="grid-presets" role="group" aria-label="Grid size"></div>
          </div>

          <div class="field">
            <span class="field-label">Range</span>
            <div class="segmented" role="group" aria-label="Time range">
              <button id="rangeFullBtn" type="button" aria-pressed="true">Full video</button>
              <button id="rangeTrimBtn" type="button" aria-pressed="false">In / Out</button>
            </div>
            <p id="rangeHint" class="hint-line">Set In (I) and Out (O) in Frame mode to sample a clip section.</p>
          </div>

          <div class="field">
            <span class="field-label">Appearance</span>
            <div class="segmented" role="group" aria-label="Contact sheet theme">
              <button id="sheetLightBtn" type="button" aria-pressed="true">Light</button>
              <button id="sheetDarkBtn" type="button" aria-pressed="false">Dark</button>
            </div>
          </div>

          <div class="field">
            <label class="toggle-row">
              <span>Timestamps</span>
              <input id="timestampsToggle" type="checkbox" checked />
            </label>
            <label class="toggle-row">
              <span>Header metadata</span>
              <input id="headerToggle" type="checkbox" checked />
            </label>
          </div>

          <div class="field">
            <label class="field-label" for="sheetFormat">Format</label>
            <select id="sheetFormat" class="select">
              <option value="png">PNG</option>
              <option value="webp">WebP</option>
              <option value="jpeg">JPEG</option>
            </select>
          </div>

          <div class="inspector-actions">
            <button id="regenSheetBtn" class="btn" type="button">
              ${icons.refresh(14)}
              <span>Refresh frames</span>
            </button>
            <button id="exportSheetBtn" class="btn btn-primary" type="button" disabled>
              ${icons.download(14)}
              <span>Export Sheet</span>
            </button>
          </div>
        </aside>
      </section>
    </main>

    <dialog id="shortcutsDialog" class="shortcuts-dialog" aria-labelledby="shortcutsTitle">
      <div class="dialog-head">
        <h2 id="shortcutsTitle">Keyboard shortcuts</h2>
        <button id="shortcutsClose" class="btn btn-quiet btn-icon" type="button" aria-label="Close shortcuts">${icons.close(15)}</button>
      </div>
      <div class="shortcut-list">
        <div class="shortcut-row"><span>Play / pause</span><kbd>Space</kbd></div>
        <div class="shortcut-row"><span>Step 1 frame</span><span><kbd>←</kbd> <kbd>→</kbd></span></div>
        <div class="shortcut-row"><span>Step 10 frames</span><span><kbd>Shift</kbd> + <kbd>←</kbd> <kbd>→</kbd></span></div>
        <div class="shortcut-row"><span>Set In / Out trim</span><span><kbd>I</kbd> / <kbd>O</kbd></span></div>
        <div class="shortcut-row"><span>Copy frame</span><kbd>C</kbd></div>
        <div class="shortcut-row"><span>Export frame or sheet</span><kbd>S</kbd></div>
        <div class="shortcut-row"><span>Show this list</span><kbd>?</kbd></div>
      </div>
    </dialog>

    <div id="toast" class="toast" role="status" aria-live="polite"></div>
  </div>
`;

// Element refs
const el = <T extends HTMLElement>(id: string): T => {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
};

const fileInput = el<HTMLInputElement>('fileInput');
const metaPill = el<HTMLDivElement>('metaPill');
const metaTitle = el<HTMLSpanElement>('metaTitle');
const metaSpecs = el<HTMLSpanElement>('metaSpecs');
const modeFrameBtn = el<HTMLButtonElement>('modeFrameBtn');
const modeSheetBtn = el<HTMLButtonElement>('modeSheetBtn');
const captureTopBtn = el<HTMLButtonElement>('captureTopBtn');
const openBtn = el<HTMLButtonElement>('openBtn');
const themeBtn = el<HTMLButtonElement>('themeBtn');
const helpBtn = el<HTMLButtonElement>('helpBtn');
const errorBanner = el<HTMLDivElement>('errorBanner');
const errorText = el<HTMLSpanElement>('errorText');
const errorClose = el<HTMLButtonElement>('errorClose');
const emptyView = el<HTMLElement>('emptyView');
const dropzone = el<HTMLDivElement>('dropzone');
const browseBtn = el<HTMLButtonElement>('browseBtn');
const captureEmptyBtn = el<HTMLButtonElement>('captureEmptyBtn');
const sampleBtn = el<HTMLButtonElement>('sampleBtn');
const captureView = el<HTMLElement>('captureView');
const captureVideo = el<HTMLVideoElement>('captureVideo');
const captureDot = el<HTMLSpanElement>('captureDot');
const captureStatusText = el<HTMLSpanElement>('captureStatusText');
const captureCancelBtn = el<HTMLButtonElement>('captureCancelBtn');
const captureSnapBtn = el<HTMLButtonElement>('captureSnapBtn');
const captureRecordBtn = el<HTMLButtonElement>('captureRecordBtn');
const frameView = el<HTMLElement>('frameView');
const frameStage = el<HTMLDivElement>('frameStage');
const videoEl = el<HTMLVideoElement>('videoEl');
const scrubber = el<HTMLInputElement>('scrubber');
const scrubRangeBand = el<HTMLDivElement>('scrubRangeBand');
const scrubTooltip = el<HTMLDivElement>('scrubTooltip');
const back10Btn = el<HTMLButtonElement>('back10Btn');
const back1Btn = el<HTMLButtonElement>('back1Btn');
const playBtn = el<HTMLButtonElement>('playBtn');
const fwd1Btn = el<HTMLButtonElement>('fwd1Btn');
const fwd10Btn = el<HTMLButtonElement>('fwd10Btn');
const timeReadout = el<HTMLSpanElement>('timeReadout');
const timeTotal = el<HTMLSpanElement>('timeTotal');
const setInBtn = el<HTMLButtonElement>('setInBtn');
const setOutBtn = el<HTMLButtonElement>('setOutBtn');
const trimClearBtn = el<HTMLButtonElement>('trimClearBtn');
const frameFormat = el<HTMLSelectElement>('frameFormat');
const copyFrameBtn = el<HTMLButtonElement>('copyFrameBtn');
const exportFrameBtn = el<HTMLButtonElement>('exportFrameBtn');
const sheetView = el<HTMLElement>('sheetView');
const sheetStage = el<HTMLDivElement>('sheetStage');
const sheetCanvas = el<HTMLCanvasElement>('sheetCanvas');
const sheetStatus = el<HTMLDivElement>('sheetStatus');
const sheetProgressWrap = el<HTMLDivElement>('sheetProgressWrap');
const sheetProgressFill = el<HTMLDivElement>('sheetProgressFill');
const gridPresets = el<HTMLDivElement>('gridPresets');
const rangeFullBtn = el<HTMLButtonElement>('rangeFullBtn');
const rangeTrimBtn = el<HTMLButtonElement>('rangeTrimBtn');
const rangeHint = el<HTMLParagraphElement>('rangeHint');
const sheetLightBtn = el<HTMLButtonElement>('sheetLightBtn');
const sheetDarkBtn = el<HTMLButtonElement>('sheetDarkBtn');
const timestampsToggle = el<HTMLInputElement>('timestampsToggle');
const headerToggle = el<HTMLInputElement>('headerToggle');
const sheetFormat = el<HTMLSelectElement>('sheetFormat');
const regenSheetBtn = el<HTMLButtonElement>('regenSheetBtn');
const exportSheetBtn = el<HTMLButtonElement>('exportSheetBtn');
const shortcutsDialog = el<HTMLDialogElement>('shortcutsDialog');
const shortcutsClose = el<HTMLButtonElement>('shortcutsClose');
const toast = el<HTMLDivElement>('toast');

function applyTheme(theme: ThemeMode): void {
  state.theme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  themeBtn.innerHTML = theme === 'dark' ? icons.sun(15) : icons.moon(15);
  themeBtn.setAttribute(
    'aria-label',
    theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
  );
}

function showError(message: string): void {
  errorText.textContent = message;
  errorBanner.classList.remove('is-hidden');
}

function clearError(): void {
  errorBanner.classList.add('is-hidden');
  errorText.textContent = '';
}

function showToast(message: string): void {
  window.clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');
  state.toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2100);
}

function updateTimeUI(timeSec: number): void {
  state.currentTime = timeSec;
  const formatted = formatTimecode(timeSec, DEFAULT_FPS);
  const fIdx = frameIndex(timeSec, DEFAULT_FPS);
  timeReadout.textContent = formatted;
  timeTotal.textContent = `/ ${formatTimecode(state.duration, DEFAULT_FPS)} · Frame ${fIdx}`;
  scrubber.setAttribute('aria-valuetext', `${formatted}, frame ${fIdx}`);
  if (document.activeElement !== scrubber) {
    scrubber.value = String(timeSec);
  }
}

function updateTrimUI(): void {
  const showBand = state.hasTrim && state.duration > 0 && state.outPoint > state.inPoint;
  if (!showBand) {
    scrubRangeBand.classList.add('is-hidden');
    trimClearBtn.classList.add('is-hidden');
    rangeTrimBtn.disabled = true;
    rangeHint.textContent = 'Use In / Out in Frame mode to sample a clip section.';
    if (state.sheetRange === 'trim') {
      state.sheetRange = 'full';
      rangeFullBtn.setAttribute('aria-pressed', 'true');
      rangeTrimBtn.setAttribute('aria-pressed', 'false');
    }
    return;
  }

  const leftPct = (state.inPoint / state.duration) * 100;
  const widthPct = ((state.outPoint - state.inPoint) / state.duration) * 100;
  scrubRangeBand.style.left = `${leftPct}%`;
  scrubRangeBand.style.width = `${widthPct}%`;
  scrubRangeBand.classList.remove('is-hidden');

  const label = `${formatTimecode(state.inPoint, DEFAULT_FPS)} – ${formatTimecode(state.outPoint, DEFAULT_FPS)}`;
  trimClearBtn.textContent = `${label} `;
  const xSpan = document.createElement('span');
  xSpan.setAttribute('aria-hidden', 'true');
  xSpan.textContent = '×';
  trimClearBtn.appendChild(xSpan);
  trimClearBtn.setAttribute('aria-label', `Clear trim range, ${label}`);
  trimClearBtn.classList.remove('is-hidden');
  rangeTrimBtn.disabled = false;
  rangeHint.textContent = label;
}

function setInPoint(): void {
  if (!state.duration) return;
  state.inPoint = videoEl.currentTime;
  if (!state.hasTrim || state.outPoint <= state.inPoint) {
    state.outPoint = state.duration;
  }
  state.hasTrim = state.outPoint > state.inPoint;
  updateTrimUI();
  showToast(`In point set to ${formatTimecode(state.inPoint, DEFAULT_FPS)}`);
}

function setOutPoint(): void {
  if (!state.duration) return;
  state.outPoint = videoEl.currentTime;
  if (!state.hasTrim || state.outPoint <= state.inPoint) {
    state.inPoint = 0;
  }
  state.hasTrim = state.outPoint > state.inPoint;
  updateTrimUI();
  showToast(`Out point set to ${formatTimecode(state.outPoint, DEFAULT_FPS)}`);
}

function cancelActiveSheetRun(): void {
  state.sheetRunId += 1;
  if (state.sheetAbort) {
    state.sheetAbort.abort();
    state.sheetAbort = null;
  }
}

function setMode(next: AppMode): void {
  if (!state.objectUrl || !state.videoWidth) return;
  state.mode = next;
  const isFrame = next === 'frame';
  modeFrameBtn.setAttribute('aria-pressed', String(isFrame));
  modeSheetBtn.setAttribute('aria-pressed', String(!isFrame));
  frameView.classList.toggle('is-hidden', !isFrame);
  sheetView.classList.toggle('is-hidden', isFrame);

  if (!isFrame) {
    videoEl.pause();
    void generateContactSheet();
  } else {
    cancelActiveSheetRun();
  }
}

function startFrameLoop(): void {
  stopFrameLoop();
  const v = videoEl as HTMLVideoElement & {
    requestVideoFrameCallback?: (cb: () => void) => number;
  };
  if (typeof v.requestVideoFrameCallback === 'function') {
    const tick = () => {
      updateTimeUI(videoEl.currentTime);
      if (!videoEl.paused && !videoEl.ended) {
        state.rvfcHandle = v.requestVideoFrameCallback!(tick);
      }
    };
    state.rvfcHandle = v.requestVideoFrameCallback(tick);
  }
}

function stopFrameLoop(): void {
  const v = videoEl as HTMLVideoElement & {
    cancelVideoFrameCallback?: (id: number) => void;
  };
  if (state.rvfcHandle && typeof v.cancelVideoFrameCallback === 'function') {
    v.cancelVideoFrameCallback(state.rvfcHandle);
  }
  state.rvfcHandle = 0;
}

function seekTo(timeSec: number): void {
  if (!state.duration) return;
  const clamped = Math.min(state.duration, Math.max(0, timeSec));
  videoEl.pause();
  videoEl.currentTime = clamped;
  updateTimeUI(clamped);
}

function loadVideoBlob(blob: Blob, displayName: string): void {
  clearError();
  closeCaptureSession(true);
  cancelActiveSheetRun();
  stopFrameLoop();

  if (state.cleanupDurationFix) {
    state.cleanupDurationFix();
    state.cleanupDurationFix = null;
  }

  state.cachedFramesKey = '';
  state.cachedFrames = [];
  exportSheetBtn.disabled = true;
  sheetStatus.textContent = '';

  if (state.objectUrl) {
    URL.revokeObjectURL(state.objectUrl);
  }

  const url = URL.createObjectURL(blob);
  state.objectUrl = url;
  state.fileName = displayName;
  state.duration = 0;
  state.videoWidth = 0;
  state.videoHeight = 0;
  state.currentTime = 0;
  state.hasTrim = false;
  state.inPoint = 0;
  state.outPoint = 0;
  state.sheetRange = 'full';

  modeFrameBtn.disabled = true;
  modeSheetBtn.disabled = true;
  rangeFullBtn.setAttribute('aria-pressed', 'true');
  rangeTrimBtn.setAttribute('aria-pressed', 'false');
  metaPill.classList.add('is-hidden');

  videoEl.src = url;
  videoEl.load();
}

function handleSelectedFile(file: File | undefined): void {
  if (!file) return;
  const looksLikeVideo = file.type.startsWith('video/') || SUPPORTED_EXT_RE.test(file.name);
  if (!looksLikeVideo) {
    showError(`"${file.name}" is not a supported video file. Try MP4, WebM, or MOV.`);
    return;
  }
  loadVideoBlob(file, file.name);
}

async function handleExportFrame(): Promise<void> {
  if (!state.objectUrl || !videoEl.videoWidth) return;
  try {
    const canvas = captureFrameCanvas(videoEl);
    const mime = formatToMime(state.frameFormat);
    const blob = await canvasToBlob(canvas, mime);
    const stamp = formatTimecode(videoEl.currentTime, DEFAULT_FPS).replace(/[:.]/g, '-');
    const filename = buildExportFilename(state.fileName, 'frame', stamp, state.frameFormat);
    downloadBlob(blob, filename);
    showToast(`Saved ${filename}`);
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Could not export frame.');
  }
}

async function handleCopyFrame(): Promise<void> {
  if (!state.objectUrl || !videoEl.videoWidth) return;
  try {
    const canvas = captureFrameCanvas(videoEl);
    const ok = await copyCanvasToClipboard(canvas);
    showToast(ok ? 'Copied frame to clipboard' : 'Clipboard copy blocked. Use Export Frame.');
  } catch {
    showError('Could not copy frame.');
  }
}

function waitForEvent(
  target: EventTarget,
  okEvent: string,
  errEvent: string,
  signal: AbortSignal,
  timeoutMessage: string,
): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error(timeoutMessage));
    }, DECODE_TIMEOUT_MS);

    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error(timeoutMessage));
    };
    const onAbort = () => {
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const cleanup = () => {
      window.clearTimeout(timer);
      target.removeEventListener(okEvent, onOk);
      target.removeEventListener(errEvent, onErr);
      signal.removeEventListener('abort', onAbort);
    };

    target.addEventListener(okEvent, onOk, { once: true });
    target.addEventListener(errEvent, onErr, { once: true });
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function seekVideoOnce(
  target: HTMLVideoElement,
  timeSec: number,
  signal: AbortSignal,
): Promise<void> {
  if (target.readyState >= 2 && Math.abs(target.currentTime - timeSec) < 0.001) {
    return;
  }
  const wait = waitForEvent(
    target,
    'seeked',
    'error',
    signal,
    'Could not decode frame from this video.',
  );
  target.currentTime = timeSec;
  await wait;
}

function paintSheetFromFrames(frames: SheetFrame[]): void {
  const options: SheetOptions = {
    cols: state.sheetGrid.cols,
    rows: state.sheetGrid.rows,
    width: 1440,
    padding: 24,
    gap: 12,
    showTimestamps: state.sheetTimestamps,
    showHeader: state.sheetHeader,
    theme: state.sheetTheme,
  };

  const rendered = renderContactSheet(
    frames,
    {
      title: state.fileName,
      videoWidth: state.videoWidth,
      videoHeight: state.videoHeight,
      duration: state.duration,
    },
    options,
  );

  sheetCanvas.width = rendered.width;
  sheetCanvas.height = rendered.height;
  const sctx = sheetCanvas.getContext('2d');
  if (sctx) {
    sctx.drawImage(rendered, 0, 0);
  }

  exportSheetBtn.disabled = false;
  sheetProgressWrap.classList.add('is-hidden');
  sheetStatus.textContent = `${rendered.width}×${rendered.height} · ${frames.length} frames`;
}

function sheetFramesKey(): string {
  const useTrim = state.sheetRange === 'trim' && state.hasTrim && state.outPoint > state.inPoint;
  const rangePart = useTrim ? `${state.inPoint.toFixed(3)}-${state.outPoint.toFixed(3)}` : 'full';
  return `${state.objectUrl}|${state.sheetGrid.cols}x${state.sheetGrid.rows}|${rangePart}`;
}

async function generateContactSheet(forceResample = false): Promise<void> {
  if (!state.objectUrl || !state.duration || !state.videoWidth) return;

  const key = sheetFramesKey();
  if (!forceResample && state.cachedFramesKey === key && state.cachedFrames.length > 0) {
    paintSheetFromFrames(state.cachedFrames);
    return;
  }

  cancelActiveSheetRun();
  const runId = state.sheetRunId;
  const abortController = new AbortController();
  state.sheetAbort = abortController;

  exportSheetBtn.disabled = true;
  sheetProgressWrap.classList.remove('is-hidden');
  sheetProgressWrap.setAttribute('aria-valuenow', '0');
  sheetProgressFill.style.width = '0%';
  sheetStatus.textContent = 'Sampling frames...';

  const count = state.sheetGrid.cols * state.sheetGrid.rows;
  const useTrim = state.sheetRange === 'trim' && state.hasTrim && state.outPoint > state.inPoint;
  const timestamps = sampleTimestamps(
    state.duration,
    count,
    useTrim ? state.inPoint : 0,
    useTrim ? state.outPoint : state.duration,
  );

  // Use a detached video element so Frame mode playback position stays intact.
  const sampler = document.createElement('video');
  sampler.muted = true;
  sampler.playsInline = true;
  sampler.preload = 'auto';
  sampler.src = state.objectUrl;

  try {
    const loadWait = waitForEvent(
      sampler,
      'loadeddata',
      'error',
      abortController.signal,
      'Could not open video for contact sheet.',
    );
    sampler.load();
    await loadWait;

    const frames: SheetFrame[] = [];
    const maxThumbW = 480;
    const thumbScale = Math.min(1, maxThumbW / Math.max(1, sampler.videoWidth));
    const thumbW = Math.max(1, Math.round(sampler.videoWidth * thumbScale));
    const thumbH = Math.max(1, Math.round(sampler.videoHeight * thumbScale));

    for (let i = 0; i < timestamps.length; i++) {
      if (runId !== state.sheetRunId) return;
      const t = timestamps[i];
      await seekVideoOnce(sampler, t, abortController.signal);
      if (runId !== state.sheetRunId) return;

      const tile = document.createElement('canvas');
      tile.width = thumbW;
      tile.height = thumbH;
      const tctx = tile.getContext('2d');
      if (tctx) {
        tctx.drawImage(sampler, 0, 0, thumbW, thumbH);
      }
      frames.push({ bitmap: tile, time: t });

      const pct = Math.round(((i + 1) / timestamps.length) * 100);
      sheetProgressFill.style.width = `${pct}%`;
      sheetProgressWrap.setAttribute('aria-valuenow', String(pct));
      sheetStatus.textContent = `Rendering ${i + 1} of ${timestamps.length}...`;
    }

    if (runId !== state.sheetRunId) return;

    state.cachedFramesKey = key;
    state.cachedFrames = frames;
    paintSheetFromFrames(frames);
  } catch (err) {
    if (runId !== state.sheetRunId || (err instanceof DOMException && err.name === 'AbortError')) {
      return;
    }
    sheetProgressWrap.classList.add('is-hidden');
    sheetStatus.textContent = '';
    showError(err instanceof Error ? err.message : 'Failed to generate contact sheet.');
  } finally {
    if (state.sheetAbort === abortController) {
      state.sheetAbort = null;
    }
    sampler.removeAttribute('src');
    sampler.load();
  }
}

async function handleExportSheet(): Promise<void> {
  if (exportSheetBtn.disabled || !sheetCanvas.width || !sheetCanvas.height) return;
  try {
    const mime = formatToMime(state.sheetFormat);
    const blob = await canvasToBlob(sheetCanvas, mime);
    const gridTag = `${state.sheetGrid.cols}x${state.sheetGrid.rows}`;
    const filename = buildExportFilename(state.fileName, 'sheet', gridTag, state.sheetFormat);
    downloadBlob(blob, filename);
    showToast(`Saved ${filename}`);
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Could not export contact sheet.');
  }
}

function initGridPresetButtons(): void {
  gridPresets.innerHTML = '';
  for (const preset of GRID_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'preset-btn';
    btn.textContent = preset.label;
    btn.dataset.preset = preset.label;
    btn.setAttribute('aria-pressed', String(preset.label === state.sheetGrid.label));
    btn.addEventListener('click', () => {
      state.sheetGrid = preset;
      updateGridPresetSelection();
      void generateContactSheet();
    });
    gridPresets.appendChild(btn);
  }
}

function updateGridPresetSelection(): void {
  for (const child of Array.from(gridPresets.children)) {
    const btn = child as HTMLButtonElement;
    btn.setAttribute('aria-pressed', String(btn.dataset.preset === state.sheetGrid.label));
  }
}

function wireDropTarget(target: HTMLElement): void {
  let depth = 0;
  target.addEventListener('dragenter', (ev) => {
    ev.preventDefault();
    depth += 1;
    target.classList.add('is-dragover');
  });
  target.addEventListener('dragover', (ev) => {
    ev.preventDefault();
  });
  target.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1);
    if (depth === 0) target.classList.remove('is-dragover');
  });
  target.addEventListener('drop', (ev) => {
    ev.preventDefault();
    depth = 0;
    target.classList.remove('is-dragover');
    handleSelectedFile(ev.dataTransfer?.files[0]);
  });
}

function openShortcutsDialog(): void {
  if (!shortcutsDialog.open && typeof shortcutsDialog.showModal === 'function') {
    shortcutsDialog.showModal();
  }
}

wireDropTarget(dropzone);
wireDropTarget(frameStage);
wireDropTarget(sheetStage);

function restoreWorkspaceView(): void {
  captureView.classList.add('is-hidden');
  if (state.objectUrl && state.videoWidth) {
    setMode(state.mode);
  } else {
    emptyView.classList.remove('is-hidden');
    frameView.classList.add('is-hidden');
    sheetView.classList.add('is-hidden');
  }
}

function resetCaptureControls(): void {
  captureDot.classList.remove('is-recording');
  captureStatusText.textContent = `Tab ready. Snap a frame or record up to ${MAX_CAPTURE_SECONDS}s.`;
  captureRecordBtn.innerHTML = `${icons.record(13)}<span>Record Clip</span>`;
  captureCancelBtn.textContent = 'Cancel';
}

function closeCaptureSession(cancelRecording: boolean): void {
  if (state.captureRecorder) {
    const rec = state.captureRecorder;
    state.captureRecorder = null;
    if (cancelRecording) {
      rec.cancel();
    } else {
      rec.stop();
    }
  }
  if (state.captureStream) {
    if (cancelRecording) {
      state.captureStream.getTracks().forEach((t) => t.stop());
    }
    state.captureStream = null;
  }
  captureVideo.srcObject = null;
  resetCaptureControls();
}

async function startTabCapture(): Promise<void> {
  if (!isTabCaptureSupported()) {
    showError('Tab capture is unavailable in this browser. Try desktop Chrome or Edge.');
    return;
  }
  clearError();
  closeCaptureSession(true);

  let stream: MediaStream;
  try {
    stream = await requestTabStream();
  } catch (err) {
    if (err instanceof DOMException && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
      return;
    }
    showError('Could not start tab capture.');
    return;
  }

  const videoTrack = stream.getVideoTracks()[0];
  if (!videoTrack) {
    stream.getTracks().forEach((t) => t.stop());
    showError('Selected share has no video track.');
    return;
  }

  videoEl.pause();
  cancelActiveSheetRun();
  state.captureStream = stream;
  captureVideo.srcObject = stream;
  resetCaptureControls();

  emptyView.classList.add('is-hidden');
  frameView.classList.add('is-hidden');
  sheetView.classList.add('is-hidden');
  captureView.classList.remove('is-hidden');

  videoTrack.addEventListener('ended', () => {
    if (state.captureRecorder) {
      state.captureRecorder.stop();
      return;
    }
    if (state.captureStream === stream) {
      closeCaptureSession(true);
      restoreWorkspaceView();
    }
  }, { once: true });
}

function handleToggleCaptureRecording(): void {
  if (state.captureRecorder) {
    state.captureRecorder.stop();
    return;
  }
  if (!state.captureStream) return;
  clearError();

  try {
    state.captureRecorder = createTabRecorder(
      state.captureStream,
      (elapsed) => {
        captureStatusText.textContent = `Recording ${formatCompactTime(elapsed)} / ${formatCompactTime(MAX_CAPTURE_SECONDS)}`;
      },
      (blob) => {
        state.captureRecorder = null;
        state.captureStream = null;
        captureVideo.srcObject = null;
        captureView.classList.add('is-hidden');
        resetCaptureControls();
        loadVideoBlob(blob, buildCaptureFilename());
      },
      (msg) => {
        closeCaptureSession(true);
        restoreWorkspaceView();
        showError(msg);
      },
    );
    captureDot.classList.add('is-recording');
    captureRecordBtn.innerHTML = `${icons.stop(13)}<span>Stop & Open</span>`;
    captureCancelBtn.textContent = 'Discard';
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Could not start tab recording.');
  }
}

async function handleSnapCaptureFrame(): Promise<void> {
  if (!state.captureStream || !captureVideo.videoWidth) return;
  try {
    const canvas = captureFrameCanvas(captureVideo);
    const blob = await canvasToBlob(canvas, 'image/png');
    const stamp = formatTimecode(Date.now() / 1000 % 3600, DEFAULT_FPS).replace(/[:.]/g, '-');
    const filename = buildExportFilename('tab-capture', 'frame', stamp, 'png');
    downloadBlob(blob, filename);
    showToast(`Saved ${filename}`);
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Could not snap frame.');
  }
}

// Events
openBtn.addEventListener('click', () => fileInput.click());
browseBtn.addEventListener('click', () => fileInput.click());
captureTopBtn.addEventListener('click', () => void startTabCapture());
captureEmptyBtn.addEventListener('click', () => void startTabCapture());
captureCancelBtn.addEventListener('click', () => {
  closeCaptureSession(true);
  restoreWorkspaceView();
});
captureSnapBtn.addEventListener('click', () => void handleSnapCaptureFrame());
captureRecordBtn.addEventListener('click', handleToggleCaptureRecording);
fileInput.addEventListener('change', () => {
  handleSelectedFile(fileInput.files?.[0]);
  fileInput.value = '';
});

sampleBtn.addEventListener('click', async () => {
  if (state.isGeneratingSample) return;
  clearError();
  state.isGeneratingSample = true;
  sampleBtn.disabled = true;
  sampleBtn.textContent = 'Preparing clip...';
  try {
    const blob = await generateSampleVideoBlob();
    loadVideoBlob(blob, 'sample-calibration.webm');
  } catch (err) {
    showError(err instanceof Error ? err.message : 'Could not load sample clip.');
  } finally {
    state.isGeneratingSample = false;
    sampleBtn.disabled = false;
    sampleBtn.textContent = 'Load sample clip';
  }
});

themeBtn.addEventListener('click', () => {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
});

helpBtn.addEventListener('click', openShortcutsDialog);
shortcutsClose.addEventListener('click', () => shortcutsDialog.close());
shortcutsDialog.addEventListener('click', (ev) => {
  if (ev.target === shortcutsDialog) shortcutsDialog.close();
});

errorClose.addEventListener('click', clearError);
modeFrameBtn.addEventListener('click', () => setMode('frame'));
modeSheetBtn.addEventListener('click', () => setMode('sheet'));

videoEl.addEventListener('loadedmetadata', () => {
  if (!videoEl.videoWidth || !videoEl.videoHeight) {
    showError('Selected file has no video track. Choose an MP4, WebM, or MOV video.');
    return;
  }

  state.videoWidth = videoEl.videoWidth;
  state.videoHeight = videoEl.videoHeight;
  state.duration = Number.isFinite(videoEl.duration) ? videoEl.duration : 0;

  // MediaRecorder WebM blobs sometimes report Infinity until seeked once.
  if (!state.duration) {
    const fixDuration = () => {
      if (!Number.isFinite(videoEl.duration) || videoEl.duration <= 0) return;
      cleanup();
      state.duration = videoEl.duration;
      scrubber.max = String(state.duration);
      videoEl.currentTime = 0;
      metaSpecs.textContent = `${state.videoWidth}×${state.videoHeight} · ${formatCompactTime(state.duration)}`;
      updateTimeUI(0);
      if (state.mode === 'sheet') void generateContactSheet(true);
    };
    const cleanup = () => {
      videoEl.removeEventListener('timeupdate', fixDuration);
      if (state.cleanupDurationFix === cleanup) {
        state.cleanupDurationFix = null;
      }
    };
    state.cleanupDurationFix = cleanup;
    videoEl.addEventListener('timeupdate', fixDuration);
    videoEl.currentTime = 1e6;
  }

  scrubber.max = String(state.duration);
  scrubber.value = '0';
  metaTitle.textContent = state.fileName;
  metaSpecs.textContent = `${state.videoWidth}×${state.videoHeight} · ${formatCompactTime(state.duration)}`;
  metaPill.classList.remove('is-hidden');

  modeFrameBtn.disabled = false;
  modeSheetBtn.disabled = false;

  const wasEmpty = !emptyView.classList.contains('is-hidden');
  emptyView.classList.add('is-hidden');
  openBtn.classList.remove('is-hidden');
  if (isTabCaptureSupported()) {
    captureTopBtn.classList.remove('is-hidden');
  }
  updateTimeUI(0);
  updateTrimUI();
  setMode('frame');
  if (wasEmpty) {
    playBtn.focus();
  }
});

videoEl.addEventListener('error', () => {
  if (state.cleanupDurationFix) {
    state.cleanupDurationFix();
  }
  showError('This browser could not decode the selected video. Try an H.264 MP4 or WebM file.');
});

videoEl.addEventListener('play', () => {
  playBtn.innerHTML = icons.pause(16);
  playBtn.setAttribute('aria-label', 'Pause');
  startFrameLoop();
});

videoEl.addEventListener('pause', () => {
  playBtn.innerHTML = icons.play(16);
  playBtn.setAttribute('aria-label', 'Play');
  stopFrameLoop();
  updateTimeUI(videoEl.currentTime);
});

videoEl.addEventListener('ended', () => {
  stopFrameLoop();
  updateTimeUI(videoEl.currentTime);
});

videoEl.addEventListener('timeupdate', () => {
  updateTimeUI(videoEl.currentTime);
});

playBtn.addEventListener('click', () => {
  if (!state.objectUrl || !state.videoWidth) return;
  if (videoEl.paused) {
    if (videoEl.ended) videoEl.currentTime = 0;
    videoEl.play().catch((err: unknown) => {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      showError('Could not start video playback.');
    });
  } else {
    videoEl.pause();
  }
});

back10Btn.addEventListener('click', () => seekTo(stepFrame(videoEl.currentTime, -10, state.duration, DEFAULT_FPS)));
back1Btn.addEventListener('click', () => seekTo(stepFrame(videoEl.currentTime, -1, state.duration, DEFAULT_FPS)));
fwd1Btn.addEventListener('click', () => seekTo(stepFrame(videoEl.currentTime, 1, state.duration, DEFAULT_FPS)));
fwd10Btn.addEventListener('click', () => seekTo(stepFrame(videoEl.currentTime, 10, state.duration, DEFAULT_FPS)));

scrubber.addEventListener('input', () => {
  const val = Number(scrubber.value);
  if (Number.isFinite(val)) {
    seekTo(val);
  }
});

scrubber.addEventListener('keydown', (ev) => {
  if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
    ev.preventDefault();
    const step = ev.shiftKey ? 10 : 1;
    const delta = ev.key === 'ArrowLeft' ? -step : step;
    const next = stepFrame(videoEl.currentTime, delta, state.duration, DEFAULT_FPS);
    scrubber.value = String(next);
    seekTo(next);
  }
});

scrubber.addEventListener('pointermove', (ev) => {
  if (!state.duration) return;
  const rect = scrubber.getBoundingClientRect();
  if (rect.width <= 0) return;
  const ratio = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
  scrubTooltip.textContent = formatTimecode(ratio * state.duration, DEFAULT_FPS);
  scrubTooltip.style.left = `${ratio * 100}%`;
  scrubTooltip.classList.add('is-visible');
});

scrubber.addEventListener('pointerleave', () => {
  scrubTooltip.classList.remove('is-visible');
});

setInBtn.addEventListener('click', setInPoint);
setOutBtn.addEventListener('click', setOutPoint);

trimClearBtn.addEventListener('click', () => {
  state.hasTrim = false;
  state.inPoint = 0;
  state.outPoint = 0;
  updateTrimUI();
});

frameFormat.addEventListener('change', () => {
  state.frameFormat = frameFormat.value as ExportFormat;
});
sheetFormat.addEventListener('change', () => {
  state.sheetFormat = sheetFormat.value as ExportFormat;
});

copyFrameBtn.addEventListener('click', () => void handleCopyFrame());
exportFrameBtn.addEventListener('click', () => void handleExportFrame());

rangeFullBtn.addEventListener('click', () => {
  state.sheetRange = 'full';
  rangeFullBtn.setAttribute('aria-pressed', 'true');
  rangeTrimBtn.setAttribute('aria-pressed', 'false');
  void generateContactSheet();
});

rangeTrimBtn.addEventListener('click', () => {
  if (!state.hasTrim) return;
  state.sheetRange = 'trim';
  rangeFullBtn.setAttribute('aria-pressed', 'false');
  rangeTrimBtn.setAttribute('aria-pressed', 'true');
  void generateContactSheet();
});

sheetLightBtn.addEventListener('click', () => {
  state.sheetTheme = 'light';
  sheetLightBtn.setAttribute('aria-pressed', 'true');
  sheetDarkBtn.setAttribute('aria-pressed', 'false');
  void generateContactSheet();
});

sheetDarkBtn.addEventListener('click', () => {
  state.sheetTheme = 'dark';
  sheetLightBtn.setAttribute('aria-pressed', 'false');
  sheetDarkBtn.setAttribute('aria-pressed', 'true');
  void generateContactSheet();
});

timestampsToggle.addEventListener('change', () => {
  state.sheetTimestamps = timestampsToggle.checked;
  void generateContactSheet();
});

headerToggle.addEventListener('change', () => {
  state.sheetHeader = headerToggle.checked;
  void generateContactSheet();
});

regenSheetBtn.addEventListener('click', () => void generateContactSheet(true));
exportSheetBtn.addEventListener('click', () => void handleExportSheet());

// Global keyboard shortcuts
window.addEventListener('keydown', (ev) => {
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  if (shortcutsDialog.open) return;

  const target = ev.target as HTMLElement | null;
  const tag = target?.tagName;
  const isScrubber = target === scrubber;
  if ((tag === 'INPUT' && !isScrubber) || tag === 'TEXTAREA' || tag === 'SELECT') return;

  if (!isScrubber && (ev.key === '?' || (ev.key === '/' && ev.shiftKey))) {
    ev.preventDefault();
    openShortcutsDialog();
    return;
  }

  if (!state.objectUrl || !state.videoWidth) return;

  if (ev.key === ' ' && !isScrubber) {
    if (target?.closest('button, a, [role="button"]')) return;
    if (state.mode === 'frame') {
      ev.preventDefault();
      playBtn.click();
    }
    return;
  }

  if (!isScrubber && ev.key === 'ArrowLeft' && state.mode === 'frame') {
    ev.preventDefault();
    const delta = ev.shiftKey ? -10 : -1;
    seekTo(stepFrame(videoEl.currentTime, delta, state.duration, DEFAULT_FPS));
    return;
  }

  if (!isScrubber && ev.key === 'ArrowRight' && state.mode === 'frame') {
    ev.preventDefault();
    const delta = ev.shiftKey ? 10 : 1;
    seekTo(stepFrame(videoEl.currentTime, delta, state.duration, DEFAULT_FPS));
    return;
  }

  if (ev.key === 'i' || ev.key === 'I') {
    setInPoint();
    return;
  }

  if (ev.key === 'o' || ev.key === 'O') {
    setOutPoint();
    return;
  }

  if (ev.key === 'c' || ev.key === 'C') {
    if (state.mode === 'frame') void handleCopyFrame();
    return;
  }

  if (ev.key === 's' || ev.key === 'S') {
    ev.preventDefault();
    if (state.mode === 'frame') {
      void handleExportFrame();
    } else if (!exportSheetBtn.disabled) {
      void handleExportSheet();
    }
  }
});

window.addEventListener('beforeunload', () => {
  closeCaptureSession(true);
  cancelActiveSheetRun();
  stopFrameLoop();
  if (state.cleanupDurationFix) {
    state.cleanupDurationFix();
  }
  if (state.objectUrl) {
    URL.revokeObjectURL(state.objectUrl);
  }
});

if (!isTabCaptureSupported()) {
  captureEmptyBtn.classList.add('is-hidden');
  captureTopBtn.classList.add('is-hidden');
}

applyTheme(state.theme);
initGridPresetButtons();
