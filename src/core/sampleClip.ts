import { formatTimecode } from './timecode';

function pickRecorderMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return null;
}

function drawCalibrationFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: number,
  totalFrames: number,
  fps: number,
): void {
  const progress = frame / Math.max(1, totalFrames - 1);
  const timeSec = frame / fps;

  ctx.fillStyle = '#F5F5F7';
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.055)';
  ctx.lineWidth = 1;
  for (let x = 80; x < width; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 80; y < height; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Color swatch strip across top left
  const swatches = ['#1D1D1F', '#0071E3', '#34C759', '#FF9F0A', '#FF3B30', '#8E8E93'];
  swatches.forEach((hex, idx) => {
    ctx.fillStyle = hex;
    ctx.fillRect(72 + idx * 36, 56, 26, 8);
  });

  // Top right label
  ctx.fillStyle = '#6E6E73';
  ctx.font = '500 20px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Calibration Clip · 1280×720 · 30 fps', width - 72, 68);

  // Rotating studio dial in center
  const cx = width / 2;
  const cy = height / 2 - 10;
  const radius = 172;

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
  ctx.stroke();

  // Dial tick marks
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2 - Math.PI / 2;
    const isMajor = i % 5 === 0;
    const r1 = radius - (isMajor ? 22 : 12);
    const r2 = radius - 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1);
    ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2);
    ctx.strokeStyle = isMajor ? '#1D1D1F' : 'rgba(0, 0, 0, 0.25)';
    ctx.lineWidth = isMajor ? 2.5 : 1.5;
    ctx.stroke();
  }

  // Sweeping accent arc
  const sweepAngle = progress * Math.PI * 2 - Math.PI / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 34, -Math.PI / 2, sweepAngle);
  ctx.strokeStyle = '#0071E3';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.stroke();

  // Dial hand
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(
    cx + Math.cos(sweepAngle) * (radius - 46),
    cy + Math.sin(sweepAngle) * (radius - 46),
  );
  ctx.strokeStyle = '#1D1D1F';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#0071E3';
  ctx.fill();

  // Live timecode & frame readout
  ctx.fillStyle = '#1D1D1F';
  ctx.font = '600 44px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatTimecode(timeSec, fps), cx, height - 108);

  ctx.fillStyle = '#6E6E73';
  ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`Frame ${String(frame).padStart(2, '0')} / ${totalFrames}`, cx, height - 70);

  // Bottom progress rule
  const barW = width - 144;
  const barX = 72;
  const barY = height - 40;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(barX, barY, barW, 4);
  ctx.fillStyle = '#0071E3';
  ctx.fillRect(barX, barY, barW * progress, 4);
}

export async function generateSampleVideoBlob(): Promise<Blob> {
  const mime = pickRecorderMime();
  if (!mime) {
    throw new Error('This browser cannot record a sample WebM clip. Open a local video file instead.');
  }

  const width = 1280;
  const height = 720;
  const fps = 30;
  const totalFrames = 90;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx || typeof canvas.captureStream !== 'function') {
    throw new Error('Canvas stream recording is unavailable in this browser.');
  }

  drawCalibrationFrame(ctx, width, height, 0, totalFrames, fps);
  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
  const chunks: BlobPart[] = [];

  return new Promise((resolve, reject) => {
    let timer = 0;
    const stopAll = () => {
      window.clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
    };

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => {
      stopAll();
      reject(new Error('Failed to generate sample video clip.'));
    };
    recorder.onstop = () => {
      stopAll();
      const blob = new Blob(chunks, { type: 'video/webm' });
      if (blob.size === 0) {
        reject(new Error('Generated sample clip was empty.'));
        return;
      }
      resolve(blob);
    };

    try {
      recorder.start();
    } catch {
      stopAll();
      reject(new Error('Failed to start sample video recorder.'));
      return;
    }

    let frame = 0;
    const intervalMs = 1000 / fps;
    timer = window.setInterval(() => {
      frame += 1;
      if (frame >= totalFrames) {
        window.clearInterval(timer);
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        return;
      }
      drawCalibrationFrame(ctx, width, height, frame, totalFrames, fps);
    }, intervalMs);
  });
}
