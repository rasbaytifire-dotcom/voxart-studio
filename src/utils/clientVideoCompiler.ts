/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import {
  computeActiveSlideState,
  computeAnimationMotion,
  getCssFilterForEffect,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
} from './subtitleSettings';

export interface VideoSubtitleSegment {
  start: number;
  end: number;
  text: string;
}

export interface ClientVideoCompileOptions {
  audioBlob: Blob;
  backdropCanvas?: HTMLCanvasElement | null;
  slides?: HTMLImageElement[];
  transitionStyle?: SlideTransitionStyle;
  animationStyle?: SlideAnimationStyle;
  effectStyle?: SlideEffectStyle;
  perPairTransitions?: Record<number, SlideTransitionStyle>;
  slideDurationSec?: number;
  autoFitSlidesToAudio?: boolean;
  bgVideoBlob?: Blob | null;
  width: number;
  height: number;
  durationSec: number;
  subtitleStyle?: string;
  subtitlePosition?: 'bottom' | 'center' | 'top';
  subtitleFontPx?: number;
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
  offsetY = 0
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
  const dx = (canvasW - drawW) / 2 + offsetX;
  const dy = (canvasH - drawH) / 2 + offsetY;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

function applyCanvasEffectFilter(
  ctx: CanvasRenderingContext2D,
  effectStyle: SlideEffectStyle
) {
  const filterCss = getCssFilterForEffect(effectStyle);
  if ('filter' in ctx) {
    ctx.filter = filterCss === 'none' ? 'none' : filterCss;
  }
}

function drawCanvasEffectOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  effectStyle: SlideEffectStyle
) {
  if (effectStyle === 'vignette') {
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.28,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.74)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'warm_cinema') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, 'rgba(245, 158, 11, 0.16)');
    grad.addColorStop(1, 'rgba(180, 83, 9, 0.08)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'neon_night') {
    const g1 = ctx.createRadialGradient(width * 0.2, height * 0.2, 8, width * 0.2, height * 0.2, width * 0.55);
    g1.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
    g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, width, height);
    const g2 = ctx.createRadialGradient(width * 0.8, height * 0.8, 8, width * 0.8, height * 0.8, width * 0.55);
    g2.addColorStop(0, 'rgba(192, 132, 252, 0.16)');
    g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, width, height);
  } else if (effectStyle === 'soft_dream') {
    const grad = ctx.createRadialGradient(width / 2, height / 2, 10, width / 2, height / 2, Math.max(width, height) * 0.65);
    grad.addColorStop(0, 'rgba(255, 248, 235, 0.14)');
    grad.addColorStop(1, 'rgba(15, 15, 26, 0.14)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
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
  perPairTransitions: Record<number, SlideTransitionStyle> | undefined,
  slideDurationSec: number,
  autoFitSlidesToAudio: boolean,
  title?: string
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
    perPairTransitions
  );
  const currImg = validSlides[state.currentIndex];
  const nextImg = validSlides[state.nextIndex];
  const activeTrans = state.activeTransitionStyle;
  const tpRaw = validSlides.length > 1 ? state.transitionProgress : 0;
  const tp = tpRaw < 0.5 ? 4 * tpRaw * tpRaw * tpRaw : 1 - Math.pow(-2 * tpRaw + 2, 3) / 2;

  const currMotion = computeAnimationMotion(animationStyle, state.slideProgress);
  const nextMotion = computeAnimationMotion(animationStyle, Math.max(0, tp * 0.25));
  const currOx = currMotion.panXRatio * width;
  const currOy = currMotion.panYRatio * height;
  const nextOx = nextMotion.panXRatio * width;
  const nextOy = nextMotion.panYRatio * height;

  ctx.save();
  applyCanvasEffectFilter(ctx, effectStyle);

  if (validSlides.length === 1 || tp <= 0 || activeTrans === 'none') {
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy);
  } else if (activeTrans === 'slide') {
    const shiftX = Math.round(tp * width);
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx - shiftX, currOy);
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx + (width - shiftX), nextOy);
  } else if (activeTrans === 'slide_up') {
    const shiftY = Math.round(tp * height);
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy - shiftY);
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy + (height - shiftY));
  } else if (activeTrans === 'zoom') {
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, 1 - tp * 0.75);
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom + tp * 0.14, currOx, currOy);
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = tp;
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom + (1 - tp) * 0.14, nextOx, nextOy);
    ctx.restore();
  } else if (activeTrans === 'wipe') {
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, Math.round(width * tp), height);
    ctx.clip();
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy);
    ctx.restore();
  } else if (activeTrans === 'fade_black') {
    if (tp < 0.5) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - tp * 2);
      drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy);
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (tp - 0.5) * 2);
      drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy);
      ctx.restore();
    }
  } else {
    drawCoverImageWithOffset(ctx, currImg, width, height, currMotion.zoom, currOx, currOy);
    ctx.save();
    ctx.globalAlpha = tp;
    drawCoverImageWithOffset(ctx, nextImg, width, height, nextMotion.zoom, nextOx, nextOy);
    ctx.restore();
  }

  ctx.restore();

  drawCanvasEffectOverlay(ctx, width, height, effectStyle);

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
  subtitleFontPx: number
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

  const isGold = subtitleStyle === 'gold_slam';
  const isCyan = subtitleStyle === 'neon_cyan';
  const bgColor = isGold
    ? 'rgba(20, 12, 4, 0.84)'
    : isCyan
    ? 'rgba(6, 16, 28, 0.84)'
    : 'rgba(0, 0, 0, 0.74)';
  const borderColor = isGold
    ? 'rgba(245, 158, 11, 0.65)'
    : isCyan
    ? 'rgba(56, 189, 248, 0.65)'
    : 'rgba(255, 255, 255, 0.22)';
  const textColor = isGold ? '#fde68a' : isCyan ? '#e0f2fe' : '#ffffff';

  const fadeAlpha = Math.min(1, Math.max(0.25, (timeSec - activeCue.start) / 0.12));

  ctx.save();
  ctx.globalAlpha = fadeAlpha;
  ctx.font = `bold ${subtitleFontPx}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const isVertical = height > width;
  const maxTextWidth = width - (isVertical ? 110 : 190);
  const lines = wrapSubtitleLines(ctx, activeCue.text, maxTextWidth);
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

  drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 16);
  ctx.fillStyle = bgColor;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 4;
  lines.forEach((line, idx) => {
    const ly = boxY + padY + lineHeight * (idx + 0.5);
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
  const candidates = [
    'avc1.42001f',
    'avc1.42E01E',
    'avc1.4d001f',
    'avc1.4d0028',
    'avc1.640028',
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
    slides,
    transitionStyle = 'fade',
    animationStyle = 'ken_burns_in',
    effectStyle = 'none',
    perPairTransitions,
    slideDurationSec = 4,
    autoFitSlidesToAudio = true,
    title,
    segments,
    onProgress,
  } = options;

  const actualDuration = Math.max(1.5, audioBuffer.duration || options.durationSec || 2);
  const fps = actualDuration > 120 ? 18 : 24;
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
    bitrate: width >= 1080 ? 2_800_000 : 1_800_000,
    framerate: fps,
  });

  audioEncoder.configure({
    codec: 'mp4a.40.2',
    numberOfChannels: channels,
    sampleRate,
    bitrate: 128_000,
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
      perPairTransitions,
      slideDurationSec,
      autoFitSlidesToAudio,
      title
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
      subtitleFontPx
    );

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
    transitionStyle = 'fade',
    animationStyle = 'ken_burns_in',
    effectStyle = 'none',
    perPairTransitions,
    slideDurationSec = 4,
    autoFitSlidesToAudio = true,
    title,
    subtitleStyle = 'gold_slam',
    subtitlePosition = 'bottom',
    subtitleFontPx = 36,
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
  const canvasStream = workCanvas.captureStream(24);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(combinedStream, {
    mimeType: picked.mimeType,
    videoBitsPerSecond: width >= 1080 ? 2_500_000 : 1_600_000,
    audioBitsPerSecond: 128_000,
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
          perPairTransitions,
          slideDurationSec,
          autoFitSlidesToAudio,
          title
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
        subtitleFontPx
      );
    };

    drawFrame(0);
    recorder.start(250);
    const startWallMs = performance.now();
    source.start(0);

    drawTimer = window.setInterval(() => {
      if (finished) return;
      const elapsedSec = (performance.now() - startWallMs) / 1000;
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
    }, 41);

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
    const fps = (audioBuffer.duration || options.durationSec) > 120 ? 18 : 24;
    const h264Codec = await findSupportedH264Codec(
      width,
      height,
      fps,
      width >= 1080 ? 2_800_000 : 1_800_000
    );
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
