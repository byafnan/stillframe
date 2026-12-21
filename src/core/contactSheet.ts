import { formatCompactTime, formatTimecode } from './timecode';

export interface SheetOptions {
  cols: number;
  rows: number;
  width: number;
  padding: number;
  gap: number;
  showTimestamps: boolean;
  showHeader: boolean;
  theme: 'light' | 'dark';
}

export interface SheetCell {
  x: number;
  y: number;
  width: number;
  height: number;
  labelY: number;
}

export interface SheetLayout {
  canvasWidth: number;
  canvasHeight: number;
  headerHeight: number;
  cells: SheetCell[];
}

export interface SheetMeta {
  title: string;
  videoWidth: number;
  videoHeight: number;
  duration: number;
}

export interface SheetFrame {
  bitmap: CanvasImageSource;
  time: number;
}

const FONT_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", sans-serif';

export function computeSheetLayout(
  videoWidth: number,
  videoHeight: number,
  options: SheetOptions,
): SheetLayout {
  const cols = Math.max(1, Math.floor(options.cols));
  const rows = Math.max(1, Math.floor(options.rows));
  const padding = Math.max(0, Math.round(options.padding));
  const gap = Math.max(0, Math.round(options.gap));
  const canvasWidth = Math.max(320, Math.round(options.width));

  const safeW = Number.isFinite(videoWidth) && videoWidth > 0 ? videoWidth : 16;
  const safeH = Number.isFinite(videoHeight) && videoHeight > 0 ? videoHeight : 9;
  const aspect = safeH / safeW;

  const usableWidth = Math.max(1, canvasWidth - padding * 2 - gap * (cols - 1));
  const cellWidth = Math.max(1, Math.floor(usableWidth / cols));
  const cellHeight = Math.max(1, Math.round(cellWidth * aspect));

  const headerHeight = options.showHeader ? 54 : 0;
  const labelHeight = options.showTimestamps ? 22 : 0;
  const rowStride = cellHeight + labelHeight + gap;

  const cells: SheetCell[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = padding + c * (cellWidth + gap);
      const y = padding + headerHeight + r * rowStride;
      cells.push({
        x,
        y,
        width: cellWidth,
        height: cellHeight,
        labelY: y + cellHeight + 16,
      });
    }
  }

  const canvasHeight =
    padding * 2 + headerHeight + rows * (cellHeight + labelHeight) + Math.max(0, rows - 1) * gap;

  return {
    canvasWidth,
    canvasHeight,
    headerHeight,
    cells,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function renderContactSheet(
  frames: SheetFrame[],
  meta: SheetMeta,
  options: SheetOptions,
): HTMLCanvasElement {
  const layout = computeSheetLayout(meta.videoWidth, meta.videoHeight, options);
  const canvas = document.createElement('canvas');
  canvas.width = layout.canvasWidth;
  canvas.height = layout.canvasHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context for contact sheet.');
  }

  const isDark = options.theme === 'dark';
  const bg = isDark ? '#141416' : '#FFFFFF';
  const surface = isDark ? '#232326' : '#F2F2F7';
  const border = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.08)';
  const ink = isDark ? '#F5F5F7' : '#1D1D1F';
  const muted = isDark ? '#98989D' : '#6E6E73';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, layout.canvasWidth, layout.canvasHeight);

  if (options.showHeader) {
    const pad = Math.max(0, Math.round(options.padding));
    const titleY = pad + 20;
    const metaLine = `${meta.videoWidth}×${meta.videoHeight}  ·  ${formatCompactTime(meta.duration)}  ·  ${options.cols}×${options.rows}`;

    ctx.fillStyle = muted;
    ctx.font = `400 13px ${FONT_STACK}`;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'right';
    ctx.fillText(metaLine, layout.canvasWidth - pad, titleY);

    const metaWidth = ctx.measureText(metaLine).width;
    const maxTitleWidth = Math.max(80, layout.canvasWidth - pad * 2 - metaWidth - 24);

    ctx.fillStyle = ink;
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.textAlign = 'left';
    ctx.fillText(truncateText(ctx, meta.title, maxTitleWidth), pad, titleY);

    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad, pad + 36);
    ctx.lineTo(layout.canvasWidth - pad, pad + 36);
    ctx.stroke();
  }

  const cornerRadius = 6;
  for (let i = 0; i < layout.cells.length; i++) {
    const cell = layout.cells[i];
    const frame = frames[i];

    ctx.save();
    drawRoundedRect(ctx, cell.x, cell.y, cell.width, cell.height, cornerRadius);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.clip();

    if (frame) {
      ctx.drawImage(frame.bitmap, cell.x, cell.y, cell.width, cell.height);
    }
    ctx.restore();

    drawRoundedRect(ctx, cell.x + 0.5, cell.y + 0.5, cell.width - 1, cell.height - 1, cornerRadius);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();

    if (options.showTimestamps && frame) {
      ctx.fillStyle = muted;
      ctx.font = `500 11.5px ${FONT_STACK}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(formatTimecode(frame.time), cell.x + 2, cell.labelY);
    }
  }

  return canvas;
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '...';
  let result = text;
  while (result.length > 1 && ctx.measureText(result + ellipsis).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return result + ellipsis;
}
