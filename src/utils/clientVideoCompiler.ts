/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  computeActiveSlideState,
  computeAnimationMotion,
  getCssFilterForEffect,
  getSubtitleBgColorRgba,
  getSubtitleBorderColorRgba,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
  type SubtitleBgTintOption,
  type SubtitleCornerStyleOption,
} from './subtitleSettings';
import { drawKemanSealOverlay } from './kemanSeal';

export interface VideoSubtitleSegment {
  start: number;
  end: number;
  text: string;
}

export interface ClientVideoCompileOptions {
  audioBlob: Blob;
  backdropCanvas?: HTMLCanvasElement | null;
  slides?: HTMLImageElement[];
  kemanSealImage?: HTMLImageElement | null;
  transitionStyle?: SlideTransitionStyle;
  animationStyle?: SlideAnimationStyle;
  effectStyle?: SlideEffectStyle;
  effectIntensity?: number;
  perPairTransitions?: Record<number, SlideTransitionStyle>;
  perSlideDurations?: Record<number, number>;
  perSlideStartTimes?: Record<number, number>;
  slideDurationSec?: number;
  autoFitSlidesToAudio?: boolean;
  bgVideoBlob?: Blob | null;
  width: number;
  height: number;
  durationSec: number;
  subtitleStyle?: string;
  subtitlePosition?: 'bottom' | 'center' | 'top';
  subtitleFontPx?: number;
  subtitleBgOpacity?: number;
  subtitleBgTint?: SubtitleBgTintOption;
  subtitleOutline?: boolean;
  subtitleUppercase?: boolean;
  subtitleCornerStyle?: SubtitleCornerStyleOption;
  segments: VideoSubtitleSegment[];
  title?: string;
  onProgress?: (pct: number) => void;
}

export interface ClientVideoCompileResult {
  blob: Blob;
  mimeType: string;
  extension: 'mp4' | 'webm';
  engine: 'webcodecs_mp4' | 'mediarecorder_mp4' | 'mediarecorder_webm';
}

function createFallbackBackdropCanvas(width: number, height: number, title?: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#1e1b4b');
  grad.addColorStop(0.5, '#181825');
  grad.addColorStop(1, '#09090b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  if (title && title.trim()) {
    const isVertical = height > width;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f59e0b';
    ctx.font = `bold ${isVertical ? 26 : 28}px sans-serif`;
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 8;
    ctx.fillText(title.trim().toUpperCase(), width / 2, isVertical ? 96 : 68, width - 80);
    ctx.shadowBlur = 0;
  }
  return canvas;
}

function drawCoverImageWithOffset(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  canvasW: number,
  canvasH: number,
  zoom = 1.02,
  offsetX = 0,
  offsetY = 0,
  rotateDeg = 0
) {
  const nw = img.naturalWidth || img.width || canvasW;
  const nh = img.naturalHeight || img.height || canvasH;
  const imgRatio = nw / Math.max(1, nh);
  const canvasRatio = canvasW / Math.max(1, canvasH);
  let drawW = canvasW;
  let drawH = canvasH;
  if (imgRatio > canvasRatio) {
    drawH = canvasH * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = canvasW * zoom;
    drawH = drawW / imgRatio;
  }
  if (Math.abs(rotateDeg) > 0.05) {
    ctx.save();
    ctx.translate(canvasW / 2 + offsetX, canvasH / 2 + offsetY);
    ctx.rotate((rotateDeg * Math.PI) / 180);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else {
    const dx = (canvasW - drawW) / 2 + offsetX;
    const dy = (canvasH - drawH) / 2 + offsetY;
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }
}

function applyCanvasEffectFilter(
  ctx: CanvasRenderingContext2D,
  effectStyle: SlideEffectStyle,
  effectIntensity = 70
) {
  const filterCss = getCssFilterForEffect(effectStyle, effectIntensity);
  if ('filter' in ctx) {
    ctx.filter = filterCss === 'none' ? 'none' : filterCss;
  }
}

function drawCanvasEffectOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effectStyle: SlideEffectStyle,
  effectIntensity = 70,
  tSec = 0,
  activeImg?: HTMLImageElement
) {
  const k = Math.max(0, Math.min(1, effectIntensity / 100));

  if (effectStyle === 'ridia_solar_gold') {
    const grad = ctx.createRadialGradient(width * 0.28, height * 0.2, 8, width * 0.28, height * 0.2, Math.max(width, height) * 0.85);
    grad.addColorStop(0, `rgba(254, 240, 138, ${(0.42 * k).toFixed(2)})`);
    grad.addColorStop(0.45, `rgba(245, 158, 11, ${(0.22 * k).toFixed(2)})`);
    grad.addColorStop(1, 'transparent');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effectStyle === 'ridia_sacred_geo') {
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.36;
    ctx.save();
    ctx.globalAlpha = 0.55 * k;
    ctx.translate(cx, cy);
    ctx.rotate((tSec * 16 * Math.PI) / 180);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = Math.max(2, Math.round(width * 0.003));
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    for (let tri = 0; tri < 2; tri++) {
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const ang = (i * (Math.PI * 2)) / 3 + (tri === 0 ? -Math.PI / 2 : Math.PI / 2);
        const px = Math.cos(ang) * radius * 0.94;
        const py = Math.sin(ang) * radius * 0.94;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  } else if (effectStyle === 'ridia_ancestral_aura') {
    const grad = ctx.createRadialGradient(width / 2, height * 0.45, 10, width / 2, height * 0.45, Math.max(width, height) * 0.72);
    grad.addColorStop(0, `rgba(251, 191, 36, ${(0.14 * k).toFixed(2)})`);
    grad.addColorStop(0.55, `rgba(126, 34, 206, ${(0.34 * k).toFixed(2)})`);
    grad.addColorStop(1, `rgba(15, 10, 42, ${(0.72 * k).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'ridia_vibranium_grid') {
    const pulse = (0.38 + 0.28 * Math.sin(tSec * 3.4)) * k;
    const grad = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.16, width / 2, height / 2, Math.max(width, height) * 0.68);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(0.65, `rgba(168, 85, 247, ${(0.4 * pulse).toFixed(2)})`);
    grad.addColorStop(1, `rgba(251, 191, 36, ${(0.44 * pulse).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'ridia_kente_hologram') {
    const bandH = Math.max(8, Math.round(height * 0.016));
    const colors = ['#fbbf24', '#10b981', '#b45309', '#09090b'];
    const segW = Math.max(24, Math.round(width / 16));
    ctx.save();
    ctx.globalAlpha = 0.8 * k;
    for (let x = 0, idx = 0; x < width; x += segW, idx++) {
      ctx.fillStyle = colors[idx % colors.length];
      ctx.fillRect(x, 0, segW, bandH);
      ctx.fillStyle = colors[(idx + 2) % colors.length];
      ctx.fillRect(x, height - bandH, segW, bandH);
    }
    ctx.restore();
  } else if (effectStyle === 'ridia_sun_ra_cosmos') {
    ctx.save();
    ctx.fillStyle = `rgba(16, 10, 36, ${(0.22 * k).toFixed(2)})`;
    ctx.fillRect(0, 0, width, height);
    const stars = [
      [0.12, 0.15], [0.34, 0.09], [0.71, 0.13], [0.89, 0.27],
      [0.18, 0.48], [0.82, 0.59], [0.14, 0.83], [0.55, 0.87], [0.86, 0.84],
    ];
    stars.forEach(([sx, sy], idx) => {
      const tw = 0.65 + 0.45 * Math.sin(tSec * 2.5 + idx);
      ctx.fillStyle = idx % 2 === 0 ? '#fde68a' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(width * sx, height * sy, Math.max(2, width * 0.004 * tw), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  } else if (effectStyle === 'anamorphic_flare') {
    const yCenter = height * (0.44 + Math.sin(tSec * 1.4) * 0.06);
    const flareH = Math.max(12, Math.round(height * 0.025 * (0.6 + k)));
    const grad = ctx.createLinearGradient(0, yCenter, width, yCenter);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(0.32, `rgba(56, 189, 248, ${(0.65 * k).toFixed(2)})`);
    grad.addColorStop(0.5, `rgba(254, 249, 195, ${(0.9 * k).toFixed(2)})`);
    grad.addColorStop(0.68, `rgba(56, 189, 248, ${(0.65 * k).toFixed(2)})`);
    grad.addColorStop(1, 'transparent');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, yCenter - flareH / 2, width, flareH);
    ctx.restore();
  } else if (effectStyle === 'halation_35mm') {
    const grad = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.72);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(1, `rgba(239, 68, 68, ${(0.45 * k).toFixed(2)})`);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effectStyle === 'teal_orange_lut') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, `rgba(245, 158, 11, ${(0.28 * k).toFixed(2)})`);
    grad.addColorStop(1, `rgba(13, 148, 136, ${(0.32 * k).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'biolum_prism' || effectStyle === 'frosted_prism') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(
      0,
      effectStyle === 'frosted_prism'
        ? `rgba(255, 255, 255, ${(0.24 * k).toFixed(2)})`
        : `rgba(236, 72, 153, ${(0.28 * k).toFixed(2)})`
    );
    grad.addColorStop(0.5, 'transparent');
    grad.addColorStop(1, `rgba(34, 211, 238, ${(0.32 * k).toFixed(2)})`);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effectStyle === 'rain_noir') {
    ctx.save();
    ctx.strokeStyle = `rgba(186, 230, 253, ${(0.34 * k).toFixed(2)})`;
    ctx.lineWidth = Math.max(1.5, Math.round(width * 0.002));
    for (let i = 0; i < 36; i++) {
      const rx = ((i * 97 + tSec * 140) % (width + 80)) - 40;
      const ry = ((i * 131 + tSec * 520) % (height + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 14, ry + 34);
      ctx.stroke();
    }
    ctx.restore();
  } else if (effectStyle === 'mirror_split' && activeImg) {
    const halfW = Math.round(width * (0.5 * Math.max(0.35, k)));
    ctx.save();
    ctx.beginPath();
    ctx.rect(width - halfW, 0, halfW, height);
    ctx.clip();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    applyCanvasEffectFilter(ctx, effectStyle, effectIntensity);
    drawCoverImageWithOffset(ctx, activeImg, width, height, 1.02, 0, 0, 0);
    ctx.restore();
  } else if (effectStyle === 'quad_mirror' && activeImg) {
    const hw = Math.round(width / 2);
    const hh = Math.round(height / 2);
    ctx.save();
    applyCanvasEffectFilter(ctx, effectStyle, effectIntensity);
    // Top-right (flip X)
    ctx.save();
    ctx.beginPath();
    ctx.rect(hw, 0, width - hw, hh);
    ctx.clip();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    drawCoverImageWithOffset(ctx, activeImg, width, height, 1.02, 0, 0, 0);
    ctx.restore();
    // Bottom-left (flip Y)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, hh, hw, height - hh);
    ctx.clip();
    ctx.translate(0, height);
    ctx.scale(1, -1);
    drawCoverImageWithOffset(ctx, activeImg, width, height, 1.02, 0, 0, 0);
    ctx.restore();
    // Bottom-right (flip XY)
    ctx.save();
    ctx.beginPath();
    ctx.rect(hw, hh, width - hw, height - hh);
    ctx.clip();
    ctx.translate(width, height);
    ctx.scale(-1, -1);
    drawCoverImageWithOffset(ctx, activeImg, width, height, 1.02, 0, 0, 0);
    ctx.restore();
    ctx.restore();
  } else if (effectStyle === 'edge_glow') {
    const grad = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.32, width / 2, height / 2, Math.max(width, height) * 0.72);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(1, `rgba(251, 191, 36, ${(0.55 * k).toFixed(2)})`);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (
    effectStyle === 'glitch_rgb' ||
    effectStyle === 'rgb_shift' ||
    effectStyle === 'glitch_wave' ||
    effectStyle === 'cyber_slice' ||
    effectStyle === 'beat_rgb_pulse' ||
    effectStyle === 'effect_impact_rgb'
  ) {
    const shift = Math.round(
      (effectStyle === 'glitch_rgb' || effectStyle === 'effect_impact_rgb'
        ? Math.sin(tSec * 29) * 16
        : 7) * k
    );
    if (shift !== 0 || effectStyle === 'beat_rgb_pulse') {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const pulseAlpha =
        effectStyle === 'beat_rgb_pulse'
          ? (0.12 + 0.25 * (0.5 + 0.5 * Math.sin(tSec * 5.2))) * k
          : 0.16 * k;
      const barW = Math.max(6, Math.abs(shift));
      ctx.fillStyle = `rgba(239, 68, 68, ${pulseAlpha.toFixed(2)})`;
      ctx.fillRect(0, 0, barW, height);
      ctx.fillStyle = `rgba(34, 211, 238, ${pulseAlpha.toFixed(2)})`;
      ctx.fillRect(width - barW, 0, barW, height);
      if (effectStyle === 'glitch_rgb' || effectStyle === 'cyber_slice' || effectStyle === 'glitch_wave') {
        const barY = Math.round(((Math.sin(tSec * 19) + 1) * 0.5) * (height - 28));
        ctx.fillStyle = `rgba(56, 189, 248, ${(0.26 * k).toFixed(2)})`;
        ctx.fillRect(0, barY, width, 10);
        if (effectStyle === 'cyber_slice') {
          const barY2 = Math.round(((Math.cos(tSec * 13) + 1) * 0.5) * (height - 28));
          ctx.fillStyle = `rgba(236, 72, 153, ${(0.26 * k).toFixed(2)})`;
          ctx.fillRect(0, barY2, width, 12);
        }
      }
      ctx.restore();
    }
  } else if (effectStyle === 'signal_noise') {
    ctx.save();
    for (let i = 0; i < 140; i++) {
      const nx = Math.round(((Math.sin(i * 12.9898 + tSec * 19) + 1) * 0.5) * width);
      const ny = Math.round(((Math.cos(i * 78.233 + tSec * 23) + 1) * 0.5) * height);
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,255,255,${(0.28 * k).toFixed(2)})` : `rgba(0,0,0,${(0.32 * k).toFixed(2)})`;
      ctx.fillRect(nx, ny, 4, 3);
    }
    ctx.restore();
  } else if (effectStyle === 'vhs_retro' || effectStyle === 'old_tv_crt') {
    ctx.save();
    ctx.fillStyle = `rgba(0, 0, 0, ${((effectStyle === 'old_tv_crt' ? 0.36 : 0.28) * k).toFixed(2)})`;
    const offset = Math.round((tSec * 24) % 6);
    for (let y = offset; y < height; y += 6) {
      ctx.fillRect(0, y, width, 2);
    }
    if (effectStyle === 'old_tv_crt') {
      const grad = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.34, width / 2, height / 2, Math.max(width, height) * 0.72);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(1, `rgba(0,0,0,${(0.82 * k).toFixed(2)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  } else if (effectStyle === 'super8_frame') {
    const sideW = Math.max(18, Math.round(width * 0.055));
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, sideW, height);
    ctx.fillRect(width - sideW, 0, sideW, height);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    const holeH = Math.max(12, Math.round(height * 0.024));
    const step = holeH * 2.4;
    for (let y = 12; y < height; y += step) {
      ctx.fillRect(Math.round(sideW * 0.28), y, Math.round(sideW * 0.45), holeH);
      ctx.fillRect(width - Math.round(sideW * 0.72), y, Math.round(sideW * 0.45), holeH);
    }
  } else if (effectStyle === 'light_leak_amber') {
    const grad = ctx.createRadialGradient(width * 0.14, height * 0.18, 12, width * 0.14, height * 0.18, Math.max(width, height) * 0.7);
    grad.addColorStop(0, `rgba(251, 146, 60, ${(0.75 * k).toFixed(2)})`);
    grad.addColorStop(0.45, `rgba(245, 158, 11, ${(0.35 * k).toFixed(2)})`);
    grad.addColorStop(1, 'transparent');
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  } else if (effectStyle === 'sepia_dust') {
    ctx.save();
    ctx.strokeStyle = `rgba(253, 230, 138, ${(0.35 * k).toFixed(2)})`;
    ctx.lineWidth = 1.5;
    const lx = ((Math.sin(tSec * 5) * 0.5 + 0.5) * width * 0.8) + width * 0.1;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx - 6, height);
    ctx.stroke();
    ctx.fillStyle = `rgba(254, 243, 199, ${(0.55 * k).toFixed(2)})`;
    for (let i = 0; i < 12; i++) {
      const dx = ((i * 73 + tSec * 31) % width);
      const dy = ((i * 119 + tSec * 47) % height);
      ctx.fillRect(dx, dy, 3, 3);
    }
    ctx.restore();
  } else if (effectStyle === 'camcorder_rec') {
    ctx.save();
    ctx.globalAlpha = Math.max(0.45, k);
    ctx.fillStyle = Math.sin(tSec * 6) > 0 ? '#ef4444' : 'rgba(239,68,68,0.25)';
    const dotR = Math.max(6, Math.round(width * 0.01));
    ctx.beginPath();
    ctx.arc(36, 42, dotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(16, Math.round(width * 0.028))}px monospace`;
    ctx.fillText('REC', 54, 48);
    ctx.restore();
  } else if (effectStyle === 'flash_beat' || effectStyle === 'beat_strobe_gold' || effectStyle === 'effect_quake_blur') {
    const pulse = Math.max(0, Math.pow(Math.max(0, Math.sin(tSec * 4.8)), 6)) * (0.72 * k);
    if (pulse > 0.01) {
      ctx.fillStyle =
        effectStyle === 'beat_strobe_gold'
          ? `rgba(251, 191, 36, ${pulse.toFixed(2)})`
          : `rgba(255, 255, 255, ${pulse.toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    }
  } else if (effectStyle === 'beat_flash_color') {
    const pulse = Math.max(0, Math.pow(Math.max(0, Math.sin(tSec * 4.5)), 5)) * (0.62 * k);
    if (pulse > 0.01) {
      ctx.fillStyle =
        Math.sin(tSec * 4.5) > 0
          ? `rgba(236, 72, 153, ${pulse.toFixed(2)})`
          : `rgba(34, 211, 238, ${pulse.toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    }
  } else if (effectStyle === 'beat_shockwave') {
    const phase = (tSec * 1.4) % 1;
    const rad = Math.hypot(width, height) * 0.52 * phase;
    ctx.save();
    ctx.strokeStyle = `rgba(103, 232, 249, ${((1 - phase) * 0.8 * k).toFixed(2)})`;
    ctx.lineWidth = Math.max(4, Math.round(width * 0.012));
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, rad, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (effectStyle === 'fade_pulse') {
    const alpha = (0.14 + 0.44 * (0.5 + 0.5 * Math.sin(tSec * 2.4))) * k;
    ctx.fillStyle = `rgba(0, 0, 0, ${alpha.toFixed(2)})`;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'vignette' || effectStyle === 'cinema_lens_vignette' || effectStyle === 'spotlight_focus') {
    const innerRatio = effectStyle === 'spotlight_focus' ? 0.2 : 0.34 - 0.08 * k;
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * innerRatio,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(
      1,
      `rgba(0, 0, 0, ${((effectStyle === 'spotlight_focus' ? 0.92 : 0.82) * Math.max(0.25, k)).toFixed(2)})`
    );
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'mist_veil') {
    const grad = ctx.createLinearGradient(0, height * 0.2, 0, height);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(1, `rgba(248, 250, 252, ${(0.65 * k).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'warm_cinema' || effectStyle === 'kodachrome_gold') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, `rgba(245, 158, 11, ${(0.22 * k).toFixed(2)})`);
    grad.addColorStop(1, `rgba(180, 83, 9, ${(0.1 * k).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'neon_night') {
    const g1 = ctx.createRadialGradient(width * 0.2, height * 0.2, 8, width * 0.2, height * 0.2, width * 0.55);
    g1.addColorStop(0, `rgba(56, 189, 248, ${(0.22 * k).toFixed(2)})`);
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);
    const g2 = ctx.createRadialGradient(width * 0.8, height * 0.8, 8, width * 0.8, height * 0.8, width * 0.55);
    g2.addColorStop(0, `rgba(192, 132, 252, ${(0.22 * k).toFixed(2)})`);
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'soft_dream' || effectStyle === 'radial_blur_fx') {
    const grad = ctx.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, Math.max(width, height) * 0.65);
    grad.addColorStop(0, `rgba(255, 248, 235, ${(0.18 * k).toFixed(2)})`);
    grad.addColorStop(1, `rgba(15, 15, 26, ${(0.18 * k).toFixed(2)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'cinema_bars') {
    const barH = Math.round(height * (0.06 + 0.09 * k));
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  } else if (effectStyle === 'pixel_mosaic') {
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.14 * k).toFixed(2)})`;
    ctx.lineWidth = 1;
    const step = Math.max(8, Math.round(8 + 10 * k));
    for (let x = 0; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSlideshowBackdrop(
  ctx: CanvasRenderingContext2D,
  slides: HTMLImageElement[] | undefined,
  fallbackCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  tSec: number,
  totalDurationSec: number,
  transitionStyle: SlideTransitionStyle,
  animationStyle: SlideAnimationStyle,
  effectStyle: SlideEffectStyle,
  effectIntensity: number,
  perPairTransitions: Record<number, SlideTransitionStyle> | undefined,
  perSlideDurations: Record<number, number> | undefined,
  slideDurationSec: number,
  autoFitSlidesToAudio: boolean,
  title?: string,
  perSlideStartTimes?: Record<number, number>
) {
  const validSlides = (slides || []).filter((img) => img && (img.naturalWidth || img.width) > 0);
  if (validSlides.length === 0) {
    ctx.drawImage(fallbackCanvas, 0, 0, width, height);
    return;
  }

  ctx.fillStyle = '#050509';
  ctx.fillRect(0, 0, width, height);

  const state = computeActiveSlideState(
    validSlides.length,
    tSec,
    totalDurationSec,
    transitionStyle,
    slideDurationSec,
    autoFitSlidesToAudio,
    perPairTransitions,
    perSlideDurations,
    perSlideStartTimes
  );
  const currImg = validSlides[state.currentIndex];
  const nextImg = validSlides[state.nextIndex];
  const activeTrans = state.activeTransitionStyle;
  const tpRaw = validSlides.length > 1 ? state.transitionProgress : 0;
  const tp = tpRaw < 0.5 ? 4 * tpRaw * tpRaw * tpRaw : 1 - Math.pow(-2 * tpRaw + 2, 3) / 2;

  const currMotion = computeAnimationMotion(animationStyle, state.slideProgress, effectIntensity, tSec);
  const nextMotion = computeAnimationMotion(animationStyle, Math.max(0, tp * 0.25), effectIntensity, tSec);
  const currOx = currMotion.panXRatio * width;
  const currOy = currMotion.panYRatio * height;
  const currRot = currMotion.rotateDeg || 0;
  const nextOx = nextMotion.panXRatio * width;
  const nextOy = nextMotion.panYRatio * height;
  const nextRot = nextMotion.rotateDeg || 0;

  ctx.save();
  applyCanvasEffectFilter(ctx, effectStyle, effectIntensity);

  if (validSlides.length === 1 || tp <= 0 || activeTrans === 'none') {
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy, currRot);
  } else if (activeTrans === 'whip_pan' || activeTrans === 'slide' || activeTrans === 'motion_blur_slide') {
    const shiftX = Math.round(tp * width);
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx - shiftX, currOy, currRot);
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx + (width - shiftX), nextOy, nextRot);
  } else if (activeTrans === 'slide_up') {
    const shiftY = Math.round(tp * height);
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy - shiftY, currRot);
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy + (height - shiftY), nextRot);
  } else if (activeTrans === 'zoom' || activeTrans === 'zoom_blur_rush') {
    const amp = activeTrans === 'zoom_blur_rush' ? 0.45 : 0.14;
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, 1 - tp * 0.75);
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom + tp * amp, currOx, currOy, currRot);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = tp;
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom + (1 - tp) * amp, nextOx, nextOy, nextRot);
    ctx.restore();
  } else if (activeTrans === 'wipe' || activeTrans === 'kente_wipe') {
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy, currRot);
    const edgeX = Math.round(width * tp);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, edgeX, height);
    ctx.clip();
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy, nextRot);
    ctx.restore();
    if (activeTrans === 'kente_wipe') {
      const kColors = ['#fbbf24', '#10b981', '#b45309'];
      const bandW = Math.max(12, Math.round(width * 0.02));
      const segH = Math.max(16, Math.round(height / 14));
      for (let y = 0, idx = 0; y < height; y += segH, idx++) {
        ctx.fillStyle = kColors[idx % kColors.length];
        ctx.fillRect(edgeX - bandW / 2, y, bandW, segH);
      }
    }
  } else if (activeTrans === 'split_curtain') {
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy, currRot);
    const halfOpenW = Math.round((width / 2) * tp);
    ctx.save();
    ctx.beginPath();
    ctx.rect(Math.round(width / 2 - halfOpenW), 0, halfOpenW * 2, height);
    ctx.clip();
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy, nextRot);
    ctx.restore();
  } else if (activeTrans === 'crt_power_off') {
    if (tp < 0.5) {
      const p1 = tp * 2;
      const halfH = Math.max(2, Math.round((height / 2) * (1 - p1)));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, Math.round(height / 2 - halfH), width, halfH * 2);
      ctx.clip();
      drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy, currRot);
      ctx.restore();
    } else {
      const p2 = (tp - 0.5) * 2;
      const halfH = Math.max(2, Math.round((height / 2) * p2));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, Math.round(height / 2 - halfH), width, halfH * 2);
      ctx.clip();
      drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy, nextRot);
      ctx.restore();
    }
    ctx.fillStyle = `rgba(255,255,255,${Math.sin(tp * Math.PI).toFixed(2)})`;
    ctx.fillRect(0, Math.round(height / 2 - 2), width, 4);
  } else if (activeTrans === 'spin_cut') {
    if (tp < 0.5) {
      const p1 = tp * 2;
      drawCoverImageWithOffset(
        ctx,
        currImg,
        width,
        height,
        Math.max(0.25, currMotion.zoom * (1 - p1 * 0.55)),
        currOx,
        currOy,
        currRot + p1 * 180
      );
    } else {
      const p2 = (tp - 0.5) * 2;
      drawCoverImageWithOffset(
        ctx,
        nextImg,
        width,
        height,
        Math.max(0.35, nextMotion.zoom * (0.45 + p2 * 0.55)),
        nextOx,
        nextOy,
        nextRot - (1 - p2) * 180
      );
    }
  } else if (activeTrans === 'iris_reveal' || activeTrans === 'solar_gold_eclipse') {
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy, currRot);
    const rad = Math.hypot(width, height) * 0.55 * tp;
    ctx.save();
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, rad, 0, Math.PI * 2);
    ctx.clip();
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy, nextRot);
    ctx.restore();
    if (activeTrans === 'solar_gold_eclipse') {
      ctx.save();
      ctx.strokeStyle = `rgba(251, 191, 36, ${Math.sin(tp * Math.PI).toFixed(2)})`;
      ctx.lineWidth = Math.max(6, Math.round(width * 0.015));
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  } else if (
    activeTrans === 'flash_white' ||
    activeTrans === 'strobe_cut' ||
    activeTrans === 'glitch_cut' ||
    activeTrans === 'rgb_split_cut' ||
    activeTrans === 'shake_cut' ||
    activeTrans === 'beat_pump_cut' ||
    activeTrans === 'super8_flash'
  ) {
    const isSecond = tp >= 0.5;
    const shakeWave = activeTrans === 'shake_cut' ? Math.sin(tp * Math.PI) : 0;
    const sx = shakeWave * Math.sin(tp * 44) * width * 0.06;
    const sy = shakeWave * Math.cos(tp * 38) * height * 0.05;
    const pumpZoom =
      activeTrans === 'beat_pump_cut' ? Math.abs(Math.sin(tp * Math.PI * 2)) * 0.18 : 0;
    drawCoverImageWithOffset(
      ctx,
      isSecond ? nextImg : currImg,
      width,
      height,
      (isSecond ? nextMotion.zoom : currMotion.zoom) + pumpZoom,
      (isSecond ? nextOx : currOx) + sx,
      (isSecond ? nextOy : currOy) + sy,
      isSecond ? nextRot : currRot
    );
    if (activeTrans === 'flash_white') {
      ctx.fillStyle = `rgba(255, 255, 255, ${(Math.pow(Math.sin(tp * Math.PI), 2) * 0.92).toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    } else if (activeTrans === 'strobe_cut') {
      const st = Math.pow(Math.abs(Math.sin(tp * Math.PI * 2)), 2.2) * 0.9;
      ctx.fillStyle = `rgba(255, 255, 255, ${st.toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    } else if (activeTrans === 'super8_flash') {
      ctx.fillStyle = `rgba(245, 158, 11, ${(Math.pow(Math.sin(tp * Math.PI), 1.6) * 0.85).toFixed(2)})`;
      ctx.fillRect(0, 0, width, height);
    }
  } else if (activeTrans === 'fade_black') {
    if (tp < 0.5) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - tp * 2);
      drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy, currRot);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (tp - 0.5) * 2);
      drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy, nextRot);
      ctx.restore();
    }
  } else {
    // fade, film_burn, blur_dissolve, kaleido_flip
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy, currRot);
    ctx.save();
    ctx.globalAlpha = tp;
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy, nextRot);
    ctx.restore();
    if (activeTrans === 'film_burn') {
      const grad = ctx.createRadialGradient(width * 0.75, height * 0.25, 10, width * 0.75, height * 0.25, Math.max(width, height) * 0.8);
      grad.addColorStop(0, `rgba(254, 240, 138, ${(Math.sin(tp * Math.PI) * 0.75).toFixed(2)})`);
      grad.addColorStop(0.5, `rgba(249, 115, 22, ${(Math.sin(tp * Math.PI) * 0.55).toFixed(2)})`);
      grad.addColorStop(1, 'transparent');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  ctx.restore();

  drawCanvasEffectOverlay(ctx, width, height, effectStyle, effectIntensity, tSec, currImg);

  // Scrim léger pour garantir la lisibilité des sous-titres sur chaque photo
  ctx.fillStyle = 'rgba(10, 10, 18, 0.34)';
  ctx.fillRect(0, 0, width, height);

  if (title && title.trim()) {
    const isVertical = height > width;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f59e0b';
    ctx.font = `bold ${isVertical ? 26 : 28}px sans-serif`;
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 8;
    ctx.fillText(title.trim().toUpperCase(), width / 2, isVertical ? 96 : 68, width - 80);
    ctx.restore();
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapSubtitleLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const explicitLines = String(text || '')
    .replace(/\r\n/g, '\n')
    .split('\n');
  const out: string[] = [];
  for (const rawLine of explicitLines) {
    const words = rawLine.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width > maxWidth && current) {
        out.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

function drawVideoFrameDecorations(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  totalDurationSec: number,
  segments: VideoSubtitleSegment[],
  subtitleStyle: string,
  subtitlePosition: 'bottom' | 'center' | 'top',
  subtitleFontPx: number,
  subtitleBgOpacity = 80,
  subtitleBgTint: SubtitleBgTintOption = 'auto',
  subtitleOutline = true,
  subtitleUppercase = false,
  subtitleCornerStyle: SubtitleCornerStyleOption = 'rounded'
) {
  // Subtle timeline progress bar at bottom edge
  const progressRatio = totalDurationSec > 0 ? Math.max(0, Math.min(1, timeSec / totalDurationSec)) : 0;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, height - 4, width, 4);
  ctx.fillStyle = subtitleStyle === 'neon_cyan' ? '#38bdf8' : '#f59e0b';
  ctx.fillRect(0, height - 4, Math.round(width * progressRatio), 4);

  if (!segments || segments.length === 0) return;

  const activeCue =
    segments.find((s) => timeSec >= s.start && timeSec < s.end) ||
    (timeSec >= (segments[segments.length - 1]?.end || 0) &&
    timeSec <= (segments[segments.length - 1]?.end || 0) + 0.6
      ? segments[segments.length - 1]
      : null);

  if (!activeCue || !activeCue.text?.trim()) return;

  const isGold = subtitleStyle === 'gold_slam' || subtitleStyle === 'yellow';
  const isCyan = subtitleStyle === 'neon_cyan';
  const isAfro = subtitleStyle === 'afro';
  const clampedOpacity = Math.max(0, Math.min(100, subtitleBgOpacity));
  const bgColor = getSubtitleBgColorRgba(subtitleStyle, clampedOpacity, subtitleBgTint);
  const borderColor = getSubtitleBorderColorRgba(subtitleStyle, clampedOpacity, subtitleBgTint);
  const textColor = isAfro
    ? '#fbbf24'
    : isGold
    ? '#fde68a'
    : isCyan
    ? '#e0f2fe'
    : '#ffffff';

  const fadeAlpha = Math.min(1, Math.max(0.25, (timeSec - activeCue.start) / 0.12));

  ctx.save();
  ctx.globalAlpha = fadeAlpha;
  ctx.font = `bold ${subtitleFontPx}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const isVertical = height > width;
  const maxTextWidth = width - (isVertical ? 110 : 190);
  const rawCueText = subtitleUppercase ? activeCue.text.toUpperCase() : activeCue.text;
  const lines = wrapSubtitleLines(ctx, rawCueText, maxTextWidth);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const lineHeight = Math.round(subtitleFontPx * 1.28);
  const padX = Math.round(subtitleFontPx * 0.75);
  const padY = Math.round(subtitleFontPx * 0.45);
  const longestLineW = lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
  const boxW = Math.min(width - 48, Math.round(longestLineW + padX * 2));
  const boxH = Math.round(lines.length * lineHeight + padY * 2);
  const boxX = Math.round((width - boxW) / 2);

  let boxY: number;
  if (subtitlePosition === 'top') {
    boxY = Math.round(height * (isVertical ? 0.15 : 0.14));
  } else if (subtitlePosition === 'center') {
    boxY = Math.round((height - boxH) / 2);
  } else {
    boxY = Math.round(height - boxH - height * (isVertical ? 0.14 : 0.12));
  }

  if (clampedOpacity > 0) {
    const cornerRadius =
      subtitleCornerStyle === 'sharp'
        ? 4
        : subtitleCornerStyle === 'pill'
        ? Math.round(boxH / 2)
        : 16;
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, cornerRadius);
    ctx.fillStyle = bgColor;
    ctx.fill();
    if (clampedOpacity >= 8) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = borderColor;
      ctx.stroke();
    }
  }

  ctx.fillStyle = textColor;
  ctx.shadowColor = subtitleOutline ? 'rgba(0, 0, 0, 0.92)' : 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = subtitleOutline ? 6 : 2;
  lines.forEach((line, idx) => {
    const ly = boxY + padY + lineHeight * (idx + 0.5);
    if (subtitleOutline) {
      ctx.lineWidth = Math.max(3, Math.round(subtitleFontPx * 0.14));
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
      ctx.strokeText(line, width / 2, ly, boxW - padX * 1.2);
    }
    ctx.fillText(line, width / 2, ly, boxW - padX * 1.2);
  });

  ctx.restore();
}

async function decodeAndNormalizeAudio(audioBlob: Blob, targetSampleRate = 44100): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('AudioContext indisponible dans ce navigateur.');
  }
  const ctx = new AudioCtx();
  try {
    const ab = await audioBlob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(ab.slice(0));
    const channels = Math.min(2, Math.max(1, decoded.numberOfChannels));
    if (decoded.sampleRate === targetSampleRate && decoded.numberOfChannels <= 2) {
      return decoded;
    }
    const outFrames = Math.max(1, Math.ceil(decoded.duration * targetSampleRate));
    const offline = new OfflineAudioContext(channels, outFrames, targetSampleRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start(0);
    return await offline.startRendering();
  } finally {
    ctx.close().catch(() => {});
  }
}

async function findSupportedH264Codec(
  width: number,
  height: number,
  fps: number,
  bitrate: number
): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }
  const isFullHd = width * height > 1280 * 720;
  const candidates = isFullHd
    ? [
        'avc1.64002a',
        'avc1.640028',
        'avc1.4d002a',
        'avc1.4d0028',
        'avc1.42E028',
        'avc1.420028',
      ]
    : [
        'avc1.640028',
        'avc1.4d0028',
        'avc1.4d001f',
        'avc1.42001f',
        'avc1.42E01E',
      ];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (support.supported) {
        return codec;
      }
    } catch {
      // try next profile
    }
  }
  return null;
}

async function isAacEncoderSupported(channels: number, sampleRate: number): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    return false;
  }
  try {
    const support = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      numberOfChannels: channels,
      sampleRate,
      bitrate: 128_000,
    });
    return Boolean(support.supported);
  } catch {
    return false;
  }
}

async function compileWithWebCodecsMp4(
  options: ClientVideoCompileOptions,
  audioBuffer: AudioBuffer,
  baseCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  h264Codec: string
): Promise<ClientVideoCompileResult> {
  const {
    subtitleStyle = 'gold_slam',
    subtitlePosition = 'bottom',
    subtitleFontPx = 36,
    subtitleBgOpacity = 80,
    subtitleBgTint = 'auto',
    subtitleOutline = true,
    subtitleUppercase = false,
    subtitleCornerStyle = 'rounded',
    slides,
    kemanSealImage = null,
    transitionStyle = 'fade',
    animationStyle = 'ken_burns_in',
    effectStyle = 'none',
    effectIntensity = 70,
    perPairTransitions,
    perSlideDurations,
    perSlideStartTimes,
    slideDurationSec = 4,
    autoFitSlidesToAudio = true,
    title,
    segments,
    onProgress,
  } = options;

  const actualDuration = Math.max(1.5, audioBuffer.duration || options.durationSec || 2);
  const fps = actualDuration > 120 ? 24 : 30;
  const targetBitrate =
    width * height >= 1920 * 1080 ? 5_500_000 : width >= 1080 ? 4_200_000 : 2_800_000;
  const channels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const sampleRate = audioBuffer.sampleRate;

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    audio: {
      codec: 'aac',
      numberOfChannels: channels,
      sampleRate,
    },
    fastStart: 'in-memory',
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });

  videoEncoder.configure({
    codec: h264Codec,
    width,
    height,
    bitrate: targetBitrate,
    framerate: fps,
  });

  audioEncoder.configure({
    codec: 'mp4a.40.2',
    numberOfChannels: channels,
    sampleRate,
    bitrate: 160_000,
  });

  onProgress?.(45);

  // 1. Encode all audio frames in fast chunks
  const totalSamples = audioBuffer.length;
  const audioChunkSamples = 4096;
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = channels >= 2 ? audioBuffer.getChannelData(1) : null;

  const flushWithTimeout = async (encoder: VideoEncoder | AudioEncoder, name: string, timeoutMs = 9000) => {
    let timer: number | null = null;
    try {
      await Promise.race([
        encoder.flush(),
        new Promise<void>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error(`Délai dépassé pendant l'encodage ${name}.`)), timeoutMs);
        }),
      ]);
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  };

  for (let offset = 0; offset < totalSamples; offset += audioChunkSamples) {
    if (encodeError) throw encodeError;
    const count = Math.min(audioChunkSamples, totalSamples - offset);
    const planar = new Float32Array(count * channels);
    planar.set(ch0.subarray(offset, offset + count), 0);
    if (ch1) {
      planar.set(ch1.subarray(offset, offset + count), count);
    }
    const timestampUs = Math.round((offset / sampleRate) * 1_000_000);
    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: count,
      numberOfChannels: channels,
      timestamp: timestampUs,
      data: planar,
    });
    audioEncoder.encode(audioData);
    audioData.close();

    if (audioEncoder.encodeQueueSize > 24) {
      await new Promise((r) => setTimeout(r, 10));
    }
  }
  await flushWithTimeout(audioEncoder, 'audio', 8000);
  if (encodeError) throw encodeError;
  onProgress?.(58);

  // 2. Render & encode video frames faster-than-realtime
  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const ctx = workCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible pour encodage MP4.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const totalFrames = Math.max(1, Math.ceil(actualDuration * fps));
  const frameDurationUs = Math.round(1_000_000 / fps);

  for (let i = 0; i < totalFrames; i++) {
    if (encodeError) throw encodeError;
    const tSec = i / fps;
    ctx.clearRect(0, 0, width, height);
    drawSlideshowBackdrop(
      ctx,
      slides,
      baseCanvas,
      width,
      height,
      tSec,
      actualDuration,
      transitionStyle,
      animationStyle,
      effectStyle,
      effectIntensity,
      perPairTransitions,
      perSlideDurations,
      slideDurationSec,
      autoFitSlidesToAudio,
      title,
      perSlideStartTimes
    );
    drawVideoFrameDecorations(
      ctx,
      width,
      height,
      tSec,
      actualDuration,
      segments,
      subtitleStyle,
      subtitlePosition,
      subtitleFontPx,
      subtitleBgOpacity,
      subtitleBgTint,
      subtitleOutline,
      subtitleUppercase,
      subtitleCornerStyle
    );
    if (kemanSealImage) {
      drawKemanSealOverlay(ctx, kemanSealImage, width, height, tSec);
    }

    const frame = new VideoFrame(workCanvas, {
      timestamp: i * frameDurationUs,
      duration: frameDurationUs,
    });
    videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
    frame.close();

    if (videoEncoder.encodeQueueSize > 6) {
      await new Promise((r) => setTimeout(r, 12));
    } else if (i % 12 === 0) {
      await new Promise((r) => setTimeout(r, 0));
    }

    if (i % 6 === 0 || i === totalFrames - 1) {
      const pct = 58 + Math.round(((i + 1) / totalFrames) * 38);
      onProgress?.(Math.min(96, pct));
    }
  }

  await flushWithTimeout(videoEncoder, 'vidéo', 10000);
  if (encodeError) throw encodeError;

  videoEncoder.close();
  audioEncoder.close();
  muxer.finalize();
  onProgress?.(98);

  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  if (blob.size < 512) {
    throw new Error('Fichier MP4 généré vide.');
  }

  return {
    blob,
    mimeType: 'video/mp4',
    extension: 'mp4',
    engine: 'webcodecs_mp4',
  };
}

function pickMediaRecorderMime(): { mimeType: string; ext: 'mp4' | 'webm' } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const mp4Candidates = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ];
  for (const m of mp4Candidates) {
    if (MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m, ext: 'mp4' };
    }
  }
  const webmCandidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  for (const m of webmCandidates) {
    if (MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m, ext: 'webm' };
    }
  }
  return null;
}

async function compileWithMediaRecorder(
  options: ClientVideoCompileOptions,
  audioBuffer: AudioBuffer,
  baseCanvas: HTMLCanvasElement,
  width: number,
  height: number
): Promise<ClientVideoCompileResult> {
  const {
    bgVideoBlob,
    slides,
    kemanSealImage = null,
    transitionStyle = 'fade',
    animationStyle = 'ken_burns_in',
    effectStyle = 'none',
    effectIntensity = 70,
    perPairTransitions,
    perSlideDurations,
    perSlideStartTimes,
    slideDurationSec = 4,
    autoFitSlidesToAudio = true,
    title,
    subtitleStyle = 'gold_slam',
    subtitlePosition = 'bottom',
    subtitleFontPx = 36,
    subtitleBgOpacity = 80,
    subtitleBgTint = 'auto',
    subtitleOutline = true,
    subtitleUppercase = false,
    subtitleCornerStyle = 'rounded',
    segments,
    onProgress,
  } = options;

  const picked = pickMediaRecorderMime();
  if (!picked) {
    throw new Error('Encodage vidéo navigateur non supporté sur cet appareil.');
  }

  const workCanvas = document.createElement('canvas');
  workCanvas.width = width;
  workCanvas.height = height;
  const ctx = workCanvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let bgVideoEl: HTMLVideoElement | null = null;
  let bgVideoObjectUrl: string | null = null;
  if (bgVideoBlob) {
    bgVideoObjectUrl = URL.createObjectURL(bgVideoBlob);
    bgVideoEl = document.createElement('video');
    bgVideoEl.src = bgVideoObjectUrl;
    bgVideoEl.muted = true;
    bgVideoEl.loop = true;
    bgVideoEl.playsInline = true;
    bgVideoEl.crossOrigin = 'anonymous';
    await new Promise<void>((resolve) => {
      if (!bgVideoEl) return resolve();
      const done = () => resolve();
      bgVideoEl.oncanplay = done;
      bgVideoEl.onerror = done;
      setTimeout(done, 2500);
    });
    bgVideoEl.currentTime = 0;
    await bgVideoEl.play().catch(() => {});
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error('AudioContext indisponible.');

  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();
  const source = audioCtx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(dest);

  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }

  const actualDuration = Math.max(1.5, audioBuffer.duration || options.durationSec || 2);
  const canvasStream = workCanvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType: picked.mimeType,
    videoBitsPerSecond:
      width * height >= 1920 * 1080 ? 5_500_000 : width >= 1080 ? 4_500_000 : 2_800_000,
    audioBitsPerSecond: 160_000,
  });

  const cleanType = picked.ext === 'mp4' ? 'video/mp4' : 'video/webm';

  return await new Promise<ClientVideoCompileResult>((resolve, reject) => {
    let finished = false;
    let drawTimer: number | null = null;
    let hardTimeout: number | null = null;
    let postStopFallbackTimer: number | null = null;

    const cleanup = () => {
      if (drawTimer !== null) clearInterval(drawTimer);
      if (hardTimeout !== null) clearTimeout(hardTimeout);
      if (postStopFallbackTimer !== null) clearTimeout(postStopFallbackTimer);
      try {
        source.stop();
      } catch {}
      audioCtx.close().catch(() => {});
      if (bgVideoEl) {
        try {
          bgVideoEl.pause();
        } catch {}
      }
      if (bgVideoObjectUrl) URL.revokeObjectURL(bgVideoObjectUrl);
      combinedStream.getTracks().forEach((t) => t.stop());
    };

    const finalizeDirectly = () => {
      if (finished) return;
      finished = true;
      cleanup();
      const outBlob = new Blob(chunks, { type: cleanType });
      if (outBlob.size < 256) {
        reject(new Error('Vidéo générée localement vide.'));
        return;
      }
      onProgress?.(98);
      resolve({
        blob: outBlob,
        mimeType: cleanType,
        extension: picked.ext,
        engine: picked.ext === 'mp4' ? 'mediarecorder_mp4' : 'mediarecorder_webm',
      });
    };

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onerror = (ev: any) => {
      if (finished) return;
      finished = true;
      cleanup();
      reject(new Error(ev?.error?.message || 'Erreur lors de l’enregistrement vidéo local.'));
    };

    recorder.onstop = () => {
      finalizeDirectly();
    };

    const drawFrame = (tSec: number) => {
      ctx.clearRect(0, 0, width, height);
      if (bgVideoEl && bgVideoEl.readyState >= 2 && bgVideoEl.videoWidth > 0) {
        const vw = bgVideoEl.videoWidth;
        const vh = bgVideoEl.videoHeight;
        const vRatio = vw / vh;
        const cRatio = width / height;
        let dw = width;
        let dh = height;
        if (vRatio > cRatio) {
          dh = height;
          dw = dh * vRatio;
        } else {
          dw = width;
          dh = dw / vRatio;
        }
        ctx.drawImage(bgVideoEl, (width - dw) / 2, (height - dh) / 2, dw, dh);
        ctx.fillStyle = 'rgba(10, 10, 18, 0.35)';
        ctx.fillRect(0, 0, width, height);
      } else {
        drawSlideshowBackdrop(
          ctx,
          slides,
          baseCanvas,
          width,
          height,
          tSec,
          actualDuration,
          transitionStyle,
          animationStyle,
          effectStyle,
          effectIntensity,
          perPairTransitions,
          perSlideDurations,
          slideDurationSec,
          autoFitSlidesToAudio,
          title,
          perSlideStartTimes
        );
      }

      drawVideoFrameDecorations(
        ctx,
        width,
        height,
        tSec,
        actualDuration,
        segments,
        subtitleStyle,
        subtitlePosition,
        subtitleFontPx,
        subtitleBgOpacity,
        subtitleBgTint,
        subtitleOutline,
        subtitleUppercase,
        subtitleCornerStyle
      );
      if (kemanSealImage) {
        drawKemanSealOverlay(ctx, kemanSealImage, width, height, tSec);
      }
    };

    if (bgVideoEl) {
      try {
        bgVideoEl.currentTime = 0;
      } catch {}
    }
    drawFrame(0);
    recorder.start(250);
    const startWallMs = performance.now();
    const audioOriginCtxTime = audioCtx.currentTime;
    source.start(0);

    drawTimer = window.setInterval(() => {
      if (finished) return;
      const ctxElapsed = audioCtx.currentTime - audioOriginCtxTime;
      const wallElapsed = (performance.now() - startWallMs) / 1000;
      // Lock subtitle & visual clock strictly to AudioContext hardware audio clock
      const elapsedSec = ctxElapsed > 0.01 ? ctxElapsed : wallElapsed;
      if (bgVideoEl && !bgVideoEl.seeking && bgVideoEl.duration > 0.5) {
        const expectedVidTime = elapsedSec % bgVideoEl.duration;
        if (Math.abs(expectedVidTime - bgVideoEl.currentTime) > 0.28) {
          try {
            bgVideoEl.currentTime = expectedVidTime;
          } catch {}
        }
      }
      drawFrame(Math.min(actualDuration, elapsedSec));
      const ratio = Math.min(1, elapsedSec / actualDuration);
      const pct = 45 + Math.round(ratio * 51);
      onProgress?.(Math.min(96, pct));
      if (elapsedSec >= actualDuration) {
        if (drawTimer !== null) {
          clearInterval(drawTimer);
          drawTimer = null;
        }
        onProgress?.(97);
        if (recorder.state === 'recording') {
          try {
            recorder.requestData();
          } catch {}
          try {
            recorder.stop();
          } catch {}
        }
        if (postStopFallbackTimer === null) {
          postStopFallbackTimer = window.setTimeout(() => {
            finalizeDirectly();
          }, 1200);
        }
      }
    }, 33);

    hardTimeout = window.setTimeout(() => {
      if (!finished) {
        if (recorder.state === 'recording') {
          try {
            recorder.requestData();
            recorder.stop();
          } catch {}
        }
        window.setTimeout(() => finalizeDirectly(), 800);
      }
    }, (actualDuration + 3) * 1000);
  });
}

/**
 * Compiles a styled audio+subtitles video directly in the user's browser.
 * Used seamlessly when server FFmpeg is absent/unavailable or upload exceeds server limits.
 */
export async function compileSlamVideoInBrowser(
  options: ClientVideoCompileOptions
): Promise<ClientVideoCompileResult> {
  const width = Math.max(320, Math.min(1920, options.width % 2 === 0 ? options.width : options.width - 1));
  const height = Math.max(320, Math.min(1920, options.height % 2 === 0 ? options.height : options.height - 1));

  options.onProgress?.(42);
  const audioBuffer = await decodeAndNormalizeAudio(options.audioBlob, 44100);
  const baseCanvas = options.backdropCanvas || createFallbackBackdropCanvas(width, height, options.title);

  // Fast offline H.264+AAC MP4 via WebCodecs when no background video stream needs live playback
  if (!options.bgVideoBlob) {
    const fps = (audioBuffer.duration || options.durationSec) > 120 ? 24 : 30;
    const targetBitrate =
      width * height >= 1920 * 1080 ? 5_500_000 : width >= 1080 ? 4_200_000 : 2_800_000;
    const h264Codec = await findSupportedH264Codec(width, height, fps, targetBitrate);
    const channels = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
    const aacOk = h264Codec ? await isAacEncoderSupported(channels, 44100) : false;

    if (h264Codec && aacOk) {
      try {
        return await compileWithWebCodecsMp4(
          options,
          audioBuffer,
          baseCanvas,
          width,
          height,
          h264Codec
        );
      } catch (webCodecsErr) {
        console.warn('WebCodecs MP4 fallback to MediaRecorder:', webCodecsErr);
      }
    }
  }

  return await compileWithMediaRecorder(options, audioBuffer, baseCanvas, width, height);
}
