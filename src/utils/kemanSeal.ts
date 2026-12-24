/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const KEMAN_SEAL_IMAGE_URL = '/assets/aistudio/image_bef51855_7d1a5054.jpg';
export const KEMAN_SEAL_ANIMATED_GIF_URL =
  '/assets/aistudio/Emblem_seal_rotating_and_pulsing_9fa1ba9e_173c6c1e.gif';
export const KEMAN_SEAL_INTRO_VIDEO_URL =
  '/assets/aistudio/Emblem_materializes_from_golden___0bcd7d55_8bc960d7.mp4';

let cachedSealImagePromise: Promise<HTMLImageElement | null> | null = null;

export function loadKemanSealImage(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (cachedSealImagePromise) return cachedSealImagePromise;

  cachedSealImagePromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      cachedSealImagePromise = null;
      resolve(null);
    };
    img.src = KEMAN_SEAL_IMAGE_URL;
  });

  return cachedSealImagePromise;
}

/**
 * Draws the circular cropped Keman AI by RidiaLArt seal in the bottom-right corner
 * of a canvas (cropping out the outer black margin into a crisp circular medallion).
 * When timeSec is provided (e.g. during video export), adds a subtle living cyan/gold aura pulse.
 */
export function drawKemanSealOverlay(
  ctx: CanvasRenderingContext2D,
  sealImg: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  timeSec?: number
): void {
  const iw = sealImg.naturalWidth || sealImg.width;
  const ih = sealImg.naturalHeight || sealImg.height;
  if (!iw || !ih) return;

  const minSide = Math.min(canvasW, canvasH);
  const baseSize = Math.round(Math.max(76, Math.min(144, minSide * 0.125)));
  const pulseFactor = typeof timeSec === 'number' ? 1 + 0.025 * Math.sin(timeSec * 2.4) : 1;
  const size = Math.round(baseSize * pulseFactor);
  const margin = Math.round(Math.max(18, Math.min(36, minSide * 0.032)));
  const baseX = canvasW - baseSize - margin;
  const baseY = canvasH - baseSize - margin;
  const cx = baseX + baseSize / 2;
  const cy = baseY + baseSize / 2;
  const x = cx - size / 2;
  const y = cy - size / 2;
  const radius = size / 2;

  // Crop strictly inside the outer gold circle to remove black square padding
  const cropRatio = 0.864;
  const cropOffset = (1 - cropRatio) / 2;
  const sx = iw * cropOffset;
  const sy = ih * cropOffset;
  const sw = iw * cropRatio;
  const sh = ih * cropRatio;

  // Subtle living cyan-gold glow behind the medallion during video playback
  if (typeof timeSec === 'number') {
    const glowAlpha = 0.22 + 0.16 * (0.5 + 0.5 * Math.sin(timeSec * 3.0));
    const glowGrad = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius * 1.24);
    glowGrad.addColorStop(0, `rgba(56, 189, 248, ${glowAlpha.toFixed(2)})`);
    glowGrad.addColorStop(0.6, `rgba(251, 191, 36, ${(glowAlpha * 0.65).toFixed(2)})`);
    glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.save();
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = Math.max(6, Math.round(size * 0.12));
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(sealImg, sx, sy, sw, sh, x, y, size, size);
  ctx.restore();

  // Subtle gold outer rim highlight
  ctx.save();
  ctx.globalAlpha = typeof timeSec === 'number' ? 0.55 + 0.25 * (0.5 + 0.5 * Math.sin(timeSec * 2.4)) : 0.55;
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = Math.max(1, size * 0.015);
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Stamps the Keman AI seal onto a raster image URL (data URL, blob URL, or asset path)
 * and returns a PNG/JPEG data URL suitable for gallery export.
 */
export async function stampKemanSealOnImageUrl(sourceUrl: string): Promise<string> {
  const [baseImg, sealImg] = await Promise.all([
    new Promise<HTMLImageElement | null>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = sourceUrl;
    }),
    loadKemanSealImage(),
  ]);

  if (!baseImg || !sealImg) return sourceUrl;

  const w = baseImg.naturalWidth || baseImg.width || 1080;
  const h = baseImg.naturalHeight || baseImg.height || 1080;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return sourceUrl;

  ctx.drawImage(baseImg, 0, 0, w, h);
  drawKemanSealOverlay(ctx, sealImg, w, h);
  return canvas.toDataURL('image/jpeg', 0.94);
}
