/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Film,
  Monitor,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  SplitSquareHorizontal,
  Square as SquareIcon,
} from 'lucide-react';
import {
  clampIntensity,
  computeAnimationMotion,
  getAnimationLabel,
  getCssFilterForEffect,
  getEffectLabel,
  getTransitionLabel,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
} from '../utils/subtitleSettings';
import {
  InlineVisualStudioDrawer,
  type VisualDrawerCategory,
} from './InlineVisualStudioDrawer';

export interface VisualSlidePreviewItem {
  id: string;
  name: string;
  src: string;
}

export interface SlideshowStageViewProps {
  currSrc: string;
  nextSrc?: string;
  activeTransitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  effectIntensity?: number;
  timeSec?: number;
  compareOriginal?: boolean;
  slideProgress: number;
  transitionProgress: number;
  isMulti: boolean;
  baseOpacity?: number;
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Composant partagé de rendu visuel temps réel (Transitions + Animations + Effets + Intensité VALEUR).
 * Utilisé à l'identique dans l'aperçu Slam, l'aperçu Doublage/Sous-titres et la page Studio Temps Réel.
 */
export const SlideshowStageView: React.FC<SlideshowStageViewProps> = ({
  currSrc,
  nextSrc,
  activeTransitionStyle,
  animationStyle,
  effectStyle,
  effectIntensity = 70,
  timeSec = 0,
  compareOriginal = false,
  slideProgress,
  transitionProgress,
  isMulti,
  baseOpacity = 1,
}) => {
  const safeIntensity = clampIntensity(effectIntensity, 70);
  const k = safeIntensity / 100;
  const effectiveAnimation: SlideAnimationStyle = compareOriginal ? 'none' : animationStyle;
  const effectiveEffect: SlideEffectStyle = compareOriginal ? 'none' : effectStyle;

  const tpRaw = isMulti ? Math.max(0, Math.min(1, transitionProgress)) : 0;
  const tp = easeInOutCubic(tpRaw);
  const filterCss = getCssFilterForEffect(effectiveEffect, safeIntensity);
  const effectiveTime = timeSec > 0 ? timeSec : slideProgress * 3.2;

  const currMotion = computeAnimationMotion(
    effectiveAnimation,
    slideProgress,
    safeIntensity,
    effectiveTime
  );
  const nextMotion = computeAnimationMotion(
    effectiveAnimation,
    Math.max(0, tp * 0.25),
    safeIntensity,
    effectiveTime
  );

  // Calcule l'échelle, le décalage et la rotation combinés (animation continue + transition active)
  let currScale = currMotion.zoom;
  let currTx = currMotion.panXRatio * 100;
  let currTy = currMotion.panYRatio * 100;
  let currRot = currMotion.rotateDeg || 0;
  let currOpacity = baseOpacity;
  let currExtraBlurPx = 0;

  let nextScale = nextMotion.zoom;
  let nextTx = nextMotion.panXRatio * 100;
  let nextTy = nextMotion.panYRatio * 100;
  let nextRot = nextMotion.rotateDeg || 0;
  let nextOpacity = 0;
  let nextExtraBlurPx = 0;
  let nextClipPath: string | undefined = undefined;
  let showNextLayer = isMulti && tp > 0 && activeTransitionStyle !== 'none' && Boolean(nextSrc);

  // Effet de surimpression lié uniquement aux transitions cinématiques
  let transFlashWhiteAlpha = 0;
  let transFilmBurnAlpha = 0;
  let transSuper8AmberAlpha = 0;
  let transKenteEdgePct: number | null = null;
  let transCrtBeamAlpha = 0;
  let transRgbSplitStrength = 0;
  let transSolarEclipseRadiusPct = 0;
  let transSolarEclipseAlpha = 0;
  let transGlitchOffset = 0;
  let currClipPath: string | undefined = undefined;

  if (showNextLayer) {
    switch (activeTransitionStyle) {
      case 'whip_pan':
      case 'motion_blur_slide': {
        const mult = activeTransitionStyle === 'motion_blur_slide' ? 115 : 108;
        currTx -= tp * mult;
        nextTx += (1 - tp) * mult;
        nextOpacity = baseOpacity;
        const whipPeak = Math.sin(tp * Math.PI);
        const blurAmp = activeTransitionStyle === 'motion_blur_slide' ? 13 : 9;
        currExtraBlurPx = whipPeak * blurAmp;
        nextExtraBlurPx = whipPeak * blurAmp;
        break;
      }
      case 'film_burn': {
        nextOpacity = baseOpacity * tp;
        transFilmBurnAlpha = Math.sin(tp * Math.PI) * 0.9;
        break;
      }
      case 'super8_flash': {
        if (tp < 0.48) {
          showNextLayer = false;
          currTy += Math.sin(tp * 40) * 3.5;
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity;
          nextTy += Math.sin(tp * 40) * 2.5 * (1 - tp);
        }
        transSuper8AmberAlpha = Math.pow(Math.sin(tp * Math.PI), 1.6) * 0.92;
        break;
      }
      case 'flash_white': {
        if (tp < 0.48) {
          showNextLayer = false;
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity;
        }
        transFlashWhiteAlpha = Math.pow(Math.sin(tp * Math.PI), 2) * 0.95;
        break;
      }
      case 'strobe_cut': {
        if (tp < 0.5) {
          showNextLayer = false;
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity;
        }
        transFlashWhiteAlpha = Math.pow(Math.abs(Math.sin(tp * Math.PI * 2)), 2.2) * 0.92;
        break;
      }
      case 'shake_cut': {
        const shakeWave = Math.sin(tp * Math.PI);
        const sx = Math.sin(tp * 44) * shakeWave * 7;
        const sy = Math.cos(tp * 38) * shakeWave * 5;
        if (tp < 0.5) {
          showNextLayer = false;
          currTx += sx;
          currTy += sy;
          currScale += shakeWave * 0.1;
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity;
          nextTx += sx;
          nextTy += sy;
          nextScale += shakeWave * 0.1;
        }
        break;
      }
      case 'beat_pump_cut': {
        const pump = Math.sin(tp * Math.PI * 2) * 0.18;
        if (tp < 0.5) {
          showNextLayer = false;
          currScale += Math.abs(pump);
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity;
          nextScale += Math.abs(pump);
        }
        break;
      }
      case 'spin_cut': {
        if (tp < 0.5) {
          showNextLayer = false;
          const p1 = tp * 2;
          currRot += p1 * 180;
          currScale = Math.max(0.25, currScale * (1 - p1 * 0.55));
          currOpacity = baseOpacity * (1 - p1 * 0.4);
          currExtraBlurPx = p1 * 6;
        } else {
          currOpacity = 0;
          const p2 = (tp - 0.5) * 2;
          nextOpacity = baseOpacity;
          nextRot -= (1 - p2) * 180;
          nextScale = Math.max(0.35, nextScale * (0.45 + p2 * 0.55));
          nextExtraBlurPx = (1 - p2) * 6;
        }
        break;
      }
      case 'crt_power_off': {
        if (tp < 0.5) {
          showNextLayer = false;
          const collapse = Math.min(48.5, tp * 2 * 48.5);
          currClipPath = `inset(${collapse.toFixed(2)}% 0 ${collapse.toFixed(2)}% 0)`;
          transCrtBeamAlpha = tp * 1.9;
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity;
          const open = Math.max(0, (1 - (tp - 0.5) * 2) * 48.5);
          nextClipPath = `inset(${open.toFixed(2)}% 0 ${open.toFixed(2)}% 0)`;
          transCrtBeamAlpha = (1 - tp) * 1.9;
        }
        break;
      }
      case 'iris_reveal': {
        nextOpacity = baseOpacity;
        nextClipPath = `circle(${(tp * 88).toFixed(2)}% at 50% 50%)`;
        break;
      }
      case 'split_curtain': {
        nextOpacity = baseOpacity;
        const insetX = ((1 - tp) * 50).toFixed(2);
        nextClipPath = `inset(0 ${insetX}% 0 ${insetX}%)`;
        break;
      }
      case 'glitch_cut':
      case 'rgb_split_cut': {
        const isCutDone = tp >= 0.5;
        if (isCutDone) {
          currOpacity = 0;
          nextOpacity = baseOpacity;
        } else {
          showNextLayer = false;
        }
        transGlitchOffset = Math.sin(tp * Math.PI * 10) * Math.sin(tp * Math.PI) * 6;
        if (activeTransitionStyle === 'rgb_split_cut') {
          transRgbSplitStrength = Math.sin(tp * Math.PI);
        }
        break;
      }
      case 'blur_dissolve': {
        const blurPeak = Math.sin(tp * Math.PI) * 14;
        currExtraBlurPx = blurPeak;
        nextExtraBlurPx = blurPeak;
        nextOpacity = baseOpacity * tp;
        break;
      }
      case 'kaleido_flip': {
        if (tp < 0.5) {
          showNextLayer = false;
          currScale += tp * 0.25;
          currRot += tp * 14;
          currOpacity = baseOpacity * (1 - tp * 1.4);
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity * Math.min(1, (tp - 0.5) * 2.2);
          nextScale += (1 - tp) * 0.25;
          nextRot -= (1 - tp) * 14;
        }
        break;
      }
      case 'solar_gold_eclipse': {
        nextOpacity = baseOpacity;
        transSolarEclipseRadiusPct = tp * 92;
        transSolarEclipseAlpha = Math.sin(tp * Math.PI);
        nextClipPath = `circle(${transSolarEclipseRadiusPct.toFixed(2)}% at 50% 50%)`;
        break;
      }
      case 'kente_wipe': {
        nextOpacity = baseOpacity;
        nextClipPath = `inset(0 ${((1 - tp) * 100).toFixed(2)}% 0 0)`;
        transKenteEdgePct = tp * 100;
        break;
      }
      case 'slide': {
        currTx -= tp * 100;
        nextTx += (1 - tp) * 100;
        nextOpacity = baseOpacity;
        break;
      }
      case 'slide_up': {
        currTy -= tp * 100;
        nextTy += (1 - tp) * 100;
        nextOpacity = baseOpacity;
        break;
      }
      case 'zoom':
      case 'zoom_blur_rush': {
        const zoomAmp = activeTransitionStyle === 'zoom_blur_rush' ? 0.45 : 0.14;
        currScale += tp * zoomAmp;
        currOpacity = baseOpacity * (1 - tp * 0.78);
        nextScale += (1 - tp) * zoomAmp;
        nextOpacity = baseOpacity * tp;
        if (activeTransitionStyle === 'zoom_blur_rush') {
          const rushBlur = Math.sin(tp * Math.PI) * 10;
          currExtraBlurPx = rushBlur;
          nextExtraBlurPx = rushBlur;
        }
        break;
      }
      case 'wipe': {
        nextOpacity = baseOpacity;
        nextClipPath = `inset(0 ${((1 - tp) * 100).toFixed(2)}% 0 0)`;
        break;
      }
      case 'fade_black': {
        if (tp < 0.5) {
          currOpacity = baseOpacity * Math.max(0, 1 - tp * 2);
          showNextLayer = false;
        } else {
          currOpacity = 0;
          nextOpacity = baseOpacity * Math.min(1, (tp - 0.5) * 2);
        }
        break;
      }
      case 'fade':
      default: {
        nextOpacity = baseOpacity * tp;
        break;
      }
    }
  }

  const currFilterCombined =
    currExtraBlurPx > 0.2
      ? `${filterCss === 'none' ? '' : `${filterCss} `}blur(${currExtraBlurPx.toFixed(1)}px)`.trim()
      : filterCss;
  const nextFilterCombined =
    nextExtraBlurPx > 0.2
      ? `${filterCss === 'none' ? '' : `${filterCss} `}blur(${nextExtraBlurPx.toFixed(1)}px)`.trim()
      : filterCss;

  // Dynamique instantanée pour les effets temporels (Glitch, Séisme, Beats)
  const glitchJitterX =
    effectiveEffect === 'glitch_rgb' ||
    effectiveEffect === 'glitch_wave' ||
    effectiveEffect === 'cyber_slice'
      ? Math.sin(effectiveTime * 29) > 0.52
        ? Math.sin(effectiveTime * 57) * 2.4 * k
        : 0
      : effectiveEffect === 'effect_quake_blur' || effectiveEffect === 'effect_impact_rgb'
      ? Math.sin(effectiveTime * 42) * 2.8 * k
      : 0;

  const glitchJitterY =
    effectiveEffect === 'effect_quake_blur' || effectiveEffect === 'effect_impact_rgb'
      ? Math.cos(effectiveTime * 37) * 2.2 * k
      : 0;

  const flashAlpha =
    effectiveEffect === 'flash_beat' ||
    effectiveEffect === 'beat_strobe_gold' ||
    effectiveEffect === 'effect_quake_blur'
      ? Math.max(0, Math.pow(Math.max(0, Math.sin(effectiveTime * 4.8)), 6)) * (0.72 * k)
      : 0;
  const colorFlashAlpha =
    effectiveEffect === 'beat_flash_color'
      ? Math.max(0, Math.pow(Math.max(0, Math.sin(effectiveTime * 4.5)), 5)) * (0.65 * k)
      : 0;
  const eclipseAlpha =
    effectiveEffect === 'fade_pulse'
      ? (0.14 + 0.44 * (0.5 + 0.5 * Math.sin(effectiveTime * 2.4))) * k
      : 0;

  const activeFrameSrc = showNextLayer && tp > 0.5 && nextSrc ? nextSrc : currSrc;

  return (
    <div className="absolute inset-0 bg-[#050509] overflow-hidden">
      <img
        key={`stage-curr-${currSrc}`}
        src={currSrc}
        alt="Visuel actif"
        style={{
          transform: `translate3d(${(currTx + glitchJitterX + transGlitchOffset).toFixed(2)}%, ${(
            currTy + glitchJitterY
          ).toFixed(2)}%, 0) scale(${currScale.toFixed(4)}) rotate(${currRot.toFixed(2)}deg)`,
          opacity: currOpacity,
          clipPath: currClipPath,
          filter: currFilterCombined,
          transformOrigin: 'center center',
        }}
        className="absolute inset-0 w-full h-full object-cover will-change-transform"
      />

      {showNextLayer && nextSrc && (
        <img
          key={`stage-next-${nextSrc}`}
          src={nextSrc}
          alt="Visuel suivant"
          style={{
            transform: `translate3d(${(nextTx + glitchJitterX + transGlitchOffset).toFixed(2)}%, ${(
              nextTy + glitchJitterY
            ).toFixed(2)}%, 0) scale(${nextScale.toFixed(4)}) rotate(${nextRot.toFixed(2)}deg)`,
            opacity: nextOpacity,
            clipPath: nextClipPath,
            filter: nextFilterCombined,
            transformOrigin: 'center center',
          }}
          className="absolute inset-0 w-full h-full object-cover will-change-transform"
        />
      )}

      {/* Surimpressions de transitions cinématiques */}
      {transFilmBurnAlpha > 0.01 && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            opacity: transFilmBurnAlpha,
            background:
              'radial-gradient(circle at 75% 25%, rgba(254,240,138,0.92) 0%, rgba(249,115,22,0.75) 35%, rgba(220,38,38,0.45) 68%, transparent 100%)',
          }}
        />
      )}
      {transSuper8AmberAlpha > 0.01 && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            opacity: transSuper8AmberAlpha,
            background:
              'radial-gradient(circle at 50% 50%, rgba(254,249,195,0.96) 0%, rgba(245,158,11,0.72) 55%, transparent 90%)',
          }}
        />
      )}
      {transFlashWhiteAlpha > 0.01 && (
        <div
          className="absolute inset-0 bg-white pointer-events-none"
          style={{ opacity: transFlashWhiteAlpha }}
        />
      )}
      {transKenteEdgePct !== null && (
        <div
          className="absolute inset-y-0 w-3.5 pointer-events-none -translate-x-1/2 shadow-[0_0_16px_rgba(251,191,36,0.9)]"
          style={{
            left: `${transKenteEdgePct.toFixed(2)}%`,
            background:
              'repeating-linear-gradient(180deg, #fbbf24 0 14px, #10b981 14px 28px, #b45309 28px 42px)',
          }}
        />
      )}
      {transCrtBeamAlpha > 0.02 && (
        <div
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] bg-white shadow-[0_0_14px_#fff] pointer-events-none"
          style={{ opacity: Math.min(1, transCrtBeamAlpha) }}
        />
      )}
      {transRgbSplitStrength > 0.02 && activeFrameSrc && (
        <>
          <img
            src={activeFrameSrc}
            alt=""
            className="absolute inset-0 w-full h-full object-cover pointer-events-none mix-blend-screen"
            style={{
              opacity: 0.42 * transRgbSplitStrength,
              transform: `translate3d(${(3.5 * transRgbSplitStrength).toFixed(2)}%, 0, 0)`,
              filter: 'hue-rotate(155deg) saturate(2)',
            }}
          />
          <img
            src={activeFrameSrc}
            alt=""
            className="absolute inset-0 w-full h-full object-cover pointer-events-none mix-blend-screen"
            style={{
              opacity: 0.36 * transRgbSplitStrength,
              transform: `translate3d(${(-3.5 * transRgbSplitStrength).toFixed(2)}%, 0, 0)`,
              filter: 'hue-rotate(-140deg) saturate(2)',
            }}
          />
        </>
      )}
      {transSolarEclipseAlpha > 0.01 && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: transSolarEclipseAlpha,
            background: `radial-gradient(circle at 50% 50%, rgba(251,191,36,0) ${Math.max(
              0,
              transSolarEclipseRadiusPct - 10
            ).toFixed(1)}%, rgba(251,191,36,0.9) ${transSolarEclipseRadiusPct.toFixed(
              1
            )}%, rgba(180,83,9,0) ${(transSolarEclipseRadiusPct + 12).toFixed(1)}%)`,
          }}
        />
      )}

      {/* Miroir symétrique sur la moitié droite */}
      {effectiveEffect === 'mirror_split' && activeFrameSrc && (
        <div
          className="absolute inset-y-0 right-0 overflow-hidden pointer-events-none border-l border-white/15"
          style={{ width: `${Math.round(50 * Math.max(0.35, k))}%` }}
        >
          <img
            src={activeFrameSrc}
            alt=""
            style={{
              transform: `scaleX(-1) scale(${currScale.toFixed(4)})`,
              filter: filterCss,
              opacity: baseOpacity,
            }}
            className="w-full h-full object-cover"
          />
        </div>
      )}

      {/* Miroir Kaléidoscope 4 quadrants */}
      {effectiveEffect === 'quad_mirror' && activeFrameSrc && (
        <div
          className="absolute inset-0 grid grid-cols-2 grid-rows-2 pointer-events-none"
          style={{ opacity: Math.max(0.45, k) }}
        >
          <div className="overflow-hidden border-r border-b border-white/15">
            <img src={activeFrameSrc} alt="" className="w-full h-full object-cover" style={{ filter: filterCss }} />
          </div>
          <div className="overflow-hidden border-b border-white/15">
            <img src={activeFrameSrc} alt="" className="w-full h-full object-cover scale-x-[-1]" style={{ filter: filterCss }} />
          </div>
          <div className="overflow-hidden border-r border-white/15">
            <img src={activeFrameSrc} alt="" className="w-full h-full object-cover scale-y-[-1]" style={{ filter: filterCss }} />
          </div>
          <div className="overflow-hidden">
            <img src={activeFrameSrc} alt="" className="w-full h-full object-cover scale-[-1]" style={{ filter: filterCss }} />
          </div>
        </div>
      )}

      {/* =====================================================================
          UNIVERS AFROFUTURISME ENDOGÈNE — STUDIO RIDIALART-VISION
         ===================================================================== */}
      {effectiveEffect === 'ridia_solar_gold' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            opacity: 0.72 * k,
            background:
              'radial-gradient(circle at 26% 18%, rgba(254,240,138,0.62) 0%, rgba(245,158,11,0.28) 42%, rgba(120,53,15,0.08) 78%, transparent 100%)',
          }}
        />
      )}

      {effectiveEffect === 'ridia_sacred_geo' && (
        <svg
          viewBox="0 0 200 200"
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ opacity: 0.55 * k }}
          aria-hidden="true"
        >
          <g transform={`rotate(${(effectiveTime * 16) % 360} 100 100)`}>
            <circle cx="100" cy="100" r="78" fill="none" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="8 5" />
            <circle cx="100" cy="100" r="56" fill="none" stroke="#fde68a" strokeWidth="0.9" />
            <polygon points="100,26 164,137 36,137" fill="none" stroke="#f59e0b" strokeWidth="1" />
            <polygon points="100,174 164,63 36,63" fill="none" stroke="#fbbf24" strokeWidth="1" />
          </g>
          <circle cx="100" cy="100" r="18" fill="none" stroke="#fef3c7" strokeWidth="1.1" />
        </svg>
      )}

      {effectiveEffect === 'ridia_ancestral_aura' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: Math.max(0.25, k),
            background:
              'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.12) 0%, rgba(126,34,206,0.34) 55%, rgba(15,10,42,0.72) 100%)',
          }}
        />
      )}

      {effectiveEffect === 'ridia_vibranium_grid' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: (0.38 + 0.28 * Math.sin(effectiveTime * 3.4)) * k,
            background:
              'radial-gradient(circle at 50% 50%, transparent 28%, rgba(168,85,247,0.42) 66%, rgba(251,191,36,0.45) 100%)',
          }}
        />
      )}

      {effectiveEffect === 'ridia_kente_hologram' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{ opacity: 0.78 * k }}
        >
          <div
            className="absolute inset-x-0 top-0 h-2.5"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, #fbbf24 0 18px, #10b981 18px 36px, #b45309 36px 54px, #09090b 54px 68px)',
            }}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-2.5"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, #09090b 0 14px, #fbbf24 14px 32px, #10b981 32px 50px, #b45309 50px 68px)',
            }}
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(245,158,11,0.14) 0%, transparent 18%, transparent 82%, rgba(16,185,129,0.14) 100%)',
            }}
          />
        </div>
      )}

      {effectiveEffect === 'ridia_sun_ra_cosmos' && (
        <svg
          viewBox="0 0 200 200"
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ opacity: 0.78 * k }}
          aria-hidden="true"
        >
          <rect width="200" height="200" fill="rgba(16,10,36,0.22)" />
          {[
            [24, 30, 2.1],
            [68, 18, 1.5],
            [142, 26, 2.4],
            [178, 54, 1.4],
            [36, 95, 1.6],
            [164, 118, 2.0],
            [28, 166, 1.8],
            [110, 174, 1.5],
            [172, 168, 2.2],
          ].map(([cx, cy, r], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={r * (0.75 + 0.45 * Math.sin(effectiveTime * 2.5 + idx))}
              fill={idx % 2 === 0 ? '#fde68a' : '#fbbf24'}
            />
          ))}
        </svg>
      )}

      {/* =====================================================================
          EFFETS SPÉCIAUX CINÉMA INÉDITS (Anamorphique, 35mm, Teal & Or, etc.)
         ===================================================================== */}
      {effectiveEffect === 'anamorphic_flare' && (
        <div
          className="absolute inset-x-0 pointer-events-none mix-blend-screen"
          style={{
            top: `${(44 + Math.sin(effectiveTime * 1.4) * 6).toFixed(1)}%`,
            height: `${Math.round(12 + 16 * k)}px`,
            opacity: 0.85 * k,
            background:
              'linear-gradient(90deg, transparent 0%, rgba(56,189,248,0.8) 32%, rgba(254,249,195,0.95) 50%, rgba(56,189,248,0.8) 68%, transparent 100%)',
            filter: 'blur(3px)',
          }}
        />
      )}

      {effectiveEffect === 'halation_35mm' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            opacity: 0.72 * k,
            boxShadow: 'inset 0 0 42px rgba(239,68,68,0.68), inset 0 0 18px rgba(251,146,60,0.55)',
          }}
        />
      )}

      {effectiveEffect === 'teal_orange_lut' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-soft-light"
          style={{
            opacity: 0.78 * k,
            background:
              'linear-gradient(135deg, rgba(245,158,11,0.48) 0%, rgba(13,148,136,0.52) 100%)',
          }}
        />
      )}

      {effectiveEffect === 'biolum_prism' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            opacity: 0.72 * k,
            background:
              'linear-gradient(125deg, rgba(236,72,153,0.34) 0%, transparent 45%, rgba(34,211,238,0.42) 100%)',
          }}
        />
      )}

      {effectiveEffect === 'rain_noir' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: 0.45 * k,
            backgroundImage:
              'repeating-linear-gradient(112deg, transparent 0px, transparent 10px, rgba(186,230,253,0.45) 10px, rgba(186,230,253,0.45) 11.5px)',
            backgroundPosition: `${Math.round(-effectiveTime * 36)}px ${Math.round(effectiveTime * 92)}px`,
          }}
        />
      )}

      {effectiveEffect === 'cinema_lens_vignette' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: Math.max(0.28, k),
            background:
              'radial-gradient(circle at center, rgba(0,0,0,0) 48%, rgba(0,0,0,0.78) 100%)',
            boxShadow: 'inset 0 0 24px rgba(56,189,248,0.18)',
          }}
        />
      )}

      {effectiveEffect === 'edge_glow' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: 0.85 * k,
            boxShadow: 'inset 0 0 32px rgba(251,191,36,0.75), inset 0 0 10px rgba(254,240,138,0.9)',
          }}
        />
      )}

      {/* Couches Glitch RGB, Chromatique, Onde TV, Cyber Slice, Choc RVB */}
      {(effectiveEffect === 'glitch_rgb' ||
        effectiveEffect === 'rgb_shift' ||
        effectiveEffect === 'effect_impact_rgb' ||
        effectiveEffect === 'beat_rgb_pulse') && (
        <>
          <img
            src={activeFrameSrc}
            alt=""
            className="absolute inset-0 w-full h-full object-cover pointer-events-none mix-blend-screen"
            style={{
              opacity:
                (effectiveEffect === 'beat_rgb_pulse'
                  ? 0.16 + 0.35 * (0.5 + 0.5 * Math.sin(effectiveTime * 5.2))
                  : effectiveEffect === 'glitch_rgb' || effectiveEffect === 'effect_impact_rgb'
                  ? 0.36
                  : 0.28) * k,
              transform: `translate3d(${(
                (effectiveEffect === 'glitch_rgb' || effectiveEffect === 'effect_impact_rgb'
                  ? Math.cos(effectiveTime * 37) * 2.6
                  : 1.5) * k
              ).toFixed(2)}%, 0, 0) scale(${currScale.toFixed(4)}) rotate(${currRot.toFixed(2)}deg)`,
              filter: 'hue-rotate(155deg) saturate(2)',
            }}
          />
          <img
            src={activeFrameSrc}
            alt=""
            className="absolute inset-0 w-full h-full object-cover pointer-events-none mix-blend-screen"
            style={{
              opacity:
                (effectiveEffect === 'beat_rgb_pulse'
                  ? 0.14 + 0.3 * (0.5 + 0.5 * Math.cos(effectiveTime * 5.2))
                  : effectiveEffect === 'glitch_rgb' || effectiveEffect === 'effect_impact_rgb'
                  ? 0.3
                  : 0.22) * k,
              transform: `translate3d(${(
                -(effectiveEffect === 'glitch_rgb' || effectiveEffect === 'effect_impact_rgb'
                  ? Math.sin(effectiveTime * 41) * 2.4
                  : 1.5) * k
              ).toFixed(2)}%, 0, 0) scale(${currScale.toFixed(4)}) rotate(${currRot.toFixed(2)}deg)`,
              filter: 'hue-rotate(-140deg) saturate(2)',
            }}
          />
        </>
      )}

      {effectiveEffect === 'glitch_wave' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: 0.52 * k,
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent 0 8px, rgba(56,189,248,0.28) 8px 10px, transparent 10px 20px, rgba(236,72,153,0.24) 20px 22px)',
            backgroundPositionY: `${Math.round((effectiveTime * 48) % 22)}px`,
          }}
        />
      )}

      {effectiveEffect === 'signal_noise' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: 0.42 * k,
            backgroundImage:
              'repeating-radial-gradient(circle at 25% 30%, rgba(255,255,255,0.42) 0 1px, rgba(0,0,0,0.45) 1px 2px)',
            backgroundSize: '6px 6px',
            backgroundPosition: `${Math.round((effectiveTime * 87) % 12)}px ${Math.round(
              (effectiveTime * 61) % 12
            )}px`,
          }}
        />
      )}

      {effectiveEffect === 'cyber_slice' && (
        <div className="absolute inset-0 pointer-events-none" style={{ opacity: 0.78 * k }}>
          <div
            className="absolute inset-x-0 h-1.5 bg-[#22d3ee]/75 mix-blend-screen"
            style={{ top: `${(22 + Math.sin(effectiveTime * 9) * 8).toFixed(1)}%` }}
          />
          <div
            className="absolute inset-x-0 h-2 bg-[#ec4899]/70 mix-blend-screen"
            style={{ top: `${(68 + Math.cos(effectiveTime * 11) * 9).toFixed(1)}%` }}
          />
        </div>
      )}

      {/* VHS / CRT 90s */}
      {(effectiveEffect === 'vhs_retro' || effectiveEffect === 'old_tv_crt') && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: (effectiveEffect === 'old_tv_crt' ? 0.56 : 0.45) * k,
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,0,0,0.55) 0px, rgba(0,0,0,0.55) 2px, transparent 2px, transparent 5px)',
            backgroundPositionY: `${Math.round((effectiveTime * 24) % 10)}px`,
            boxShadow: effectiveEffect === 'old_tv_crt' ? 'inset 0 0 38px rgba(0,0,0,0.88)' : undefined,
          }}
        />
      )}

      {/* Analogique : Super 8, Fuite Or, Grain 16mm, Caméscope */}
      {effectiveEffect === 'super8_frame' && (
        <div className="absolute inset-0 pointer-events-none" style={{ opacity: Math.max(0.35, k) }}>
          <div className="absolute inset-y-0 left-0 w-[6%] bg-black border-r-2 border-dashed border-white/65" />
          <div className="absolute inset-y-0 right-0 w-[6%] bg-black border-l-2 border-dashed border-white/65" />
        </div>
      )}

      {effectiveEffect === 'light_leak_amber' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            opacity: 0.82 * k,
            background:
              'radial-gradient(circle at 12% 18%, rgba(251,146,60,0.85) 0%, rgba(245,158,11,0.38) 42%, transparent 78%)',
          }}
        />
      )}

      {effectiveEffect === 'sepia_dust' && (
        <svg
          viewBox="0 0 200 200"
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ opacity: 0.65 * k }}
          aria-hidden="true"
        >
          <line
            x1={32 + Math.sin(effectiveTime * 5) * 4}
            y1="0"
            x2={29 + Math.sin(effectiveTime * 5) * 4}
            y2="200"
            stroke="#fde68a"
            strokeWidth="0.9"
            opacity="0.55"
          />
          <line
            x1={154 + Math.cos(effectiveTime * 7) * 5}
            y1="0"
            x2={156 + Math.cos(effectiveTime * 7) * 5}
            y2="200"
            stroke="#fef3c7"
            strokeWidth="0.7"
            opacity="0.4"
          />
          <circle cx={(40 + effectiveTime * 19) % 190} cy="48" r="1.4" fill="#fef3c7" />
          <circle cx={(160 - effectiveTime * 13) % 190} cy="142" r="1.2" fill="#fde68a" />
          <circle cx="96" cy={(72 + effectiveTime * 23) % 180} r="1.1" fill="#ffffff" />
        </svg>
      )}

      {effectiveEffect === 'camcorder_rec' && (
        <div
          className="absolute inset-2 pointer-events-none flex flex-col justify-between p-2"
          style={{ opacity: Math.max(0.45, k) }}
        >
          <div className="flex items-center justify-between text-[11px] font-black tracking-widest text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            <span className="flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block"
                style={{ opacity: Math.sin(effectiveTime * 6) > 0 ? 1 : 0.25 }}
              />
              <span>REC</span>
            </span>
            <span>SP · 16:9</span>
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
            <span>AF AUTO</span>
            <span>00:{String(Math.floor(effectiveTime) % 60).padStart(2, '0')}</span>
          </div>
        </div>
      )}

      {/* Flashs rythmiques & Onde de choc */}
      {(effectiveEffect === 'flash_beat' || effectiveEffect === 'effect_quake_blur') && flashAlpha > 0.01 && (
        <div
          className="absolute inset-0 bg-white pointer-events-none"
          style={{ opacity: flashAlpha }}
        />
      )}

      {effectiveEffect === 'beat_strobe_gold' && flashAlpha > 0.01 && (
        <div
          className="absolute inset-0 bg-[#fbbf24] pointer-events-none mix-blend-screen"
          style={{ opacity: flashAlpha * 0.9 }}
        />
      )}

      {effectiveEffect === 'beat_flash_color' && colorFlashAlpha > 0.01 && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            opacity: colorFlashAlpha,
            background:
              Math.sin(effectiveTime * 4.5) > 0
                ? 'radial-gradient(circle, rgba(236,72,153,0.85), rgba(168,85,247,0.45))'
                : 'radial-gradient(circle, rgba(34,211,238,0.85), rgba(59,130,246,0.45))',
          }}
        />
      )}

      {effectiveEffect === 'beat_shockwave' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="rounded-full border-2 border-[#67e8f9] shadow-[0_0_24px_rgba(103,232,249,0.85)]"
            style={{
              width: `${Math.round(25 + ((effectiveTime * 1.4) % 1) * 95)}%`,
              aspectRatio: '1 / 1',
              opacity: (1 - ((effectiveTime * 1.4) % 1)) * 0.85 * k,
            }}
          />
        </div>
      )}

      {/* Éclipse Douce */}
      {effectiveEffect === 'fade_pulse' && (
        <div
          className="absolute inset-0 bg-black pointer-events-none"
          style={{ opacity: eclipseAlpha }}
        />
      )}

      {/* Disparaître : Vignette, Projecteur, Brume, Halo */}
      {effectiveEffect === 'vignette' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at center, rgba(0,0,0,0) ${Math.round(
              52 - 14 * k
            )}%, rgba(0,0,0,${(0.86 * Math.max(0.25, k)).toFixed(2)}) 100%)`,
          }}
        />
      )}

      {effectiveEffect === 'spotlight_focus' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `radial-gradient(circle at center, rgba(255,255,255,${(0.12 * k).toFixed(
              2
            )}) 0%, rgba(0,0,0,0) ${Math.round(36 - 10 * k)}%, rgba(0,0,0,${(
              0.92 * Math.max(0.35, k)
            ).toFixed(2)}) 82%)`,
          }}
        />
      )}

      {effectiveEffect === 'mist_veil' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: Math.max(0.25, k),
            background:
              'linear-gradient(180deg, transparent 18%, rgba(226,232,240,0.42) 68%, rgba(248,250,252,0.78) 100%)',
          }}
        />
      )}

      {(effectiveEffect === 'warm_cinema' || effectiveEffect === 'kodachrome_gold') && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-soft-light"
          style={{
            opacity: Math.max(0.25, k),
            background:
              'linear-gradient(135deg, rgba(245,158,11,0.3) 0%, rgba(180,83,9,0.16) 100%)',
          }}
        />
      )}
      {effectiveEffect === 'neon_night' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: Math.max(0.25, k),
            background:
              'radial-gradient(circle at 20% 20%, rgba(56,189,248,0.24), transparent 55%), radial-gradient(circle at 80% 80%, rgba(192,132,252,0.24), transparent 55%)',
          }}
        />
      )}
      {effectiveEffect === 'soft_dream' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: Math.max(0.25, k),
            background:
              'radial-gradient(circle at center, rgba(255,248,235,0.22) 0%, rgba(15,15,26,0.2) 100%)',
          }}
        />
      )}

      {/* Cadre Cinéma 21:9 */}
      {effectiveEffect === 'cinema_bars' && (
        <>
          <div
            className="absolute inset-x-0 top-0 bg-black pointer-events-none"
            style={{ height: `${Math.round(6 + 9 * k)}%` }}
          />
          <div
            className="absolute inset-x-0 bottom-0 bg-black pointer-events-none"
            style={{ height: `${Math.round(6 + 9 * k)}%` }}
          />
        </>
      )}

      {/* Brouille : Verre Givrée, Tunnel Flou Zoom, Cristal */}
      {effectiveEffect === 'pixel_mosaic' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: 0.35 * k,
            backgroundImage:
              'linear-gradient(90deg, rgba(255,255,255,0.2) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.2) 1px, transparent 1px)',
            backgroundSize: `${Math.max(4, Math.round(4 + 8 * k))}px ${Math.max(
              4,
              Math.round(4 + 8 * k)
            )}px`,
          }}
        />
      )}

      {effectiveEffect === 'radial_blur_fx' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            opacity: Math.max(0.3, k),
            background:
              'radial-gradient(circle at center, transparent 36%, rgba(255,255,255,0.2) 100%)',
          }}
        />
      )}

      {effectiveEffect === 'frosted_prism' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            opacity: 0.65 * k,
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.24) 0%, transparent 46%, rgba(103,232,249,0.26) 100%)',
          }}
        />
      )}
    </div>
  );
};

interface VisualTransitionStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  slides: VisualSlidePreviewItem[];
  initialPairIndex?: number;
  initialAspectFormat?: '9:16' | '16:9' | '1:1';
  transitionStyle: SlideTransitionStyle;
  animationStyle: SlideAnimationStyle;
  effectStyle: SlideEffectStyle;
  effectIntensity?: number;
  perPairTransitions: Record<number, SlideTransitionStyle>;
  onChangeGlobalTransition: (style: SlideTransitionStyle) => void;
  onChangePairTransition: (pairIdx: number, style: SlideTransitionStyle | null) => void;
  onChangeAnimation: (style: SlideAnimationStyle) => void;
  onChangeEffect: (style: SlideEffectStyle) => void;
  onChangeEffectIntensity?: (val: number) => void;
}

const DEMO_CYCLE_SEC = 3.2;
const TRANSITION_START_RATIO = 0.42;
const TRANSITION_END_RATIO = 0.72;

export const VisualTransitionStudioModal: React.FC<VisualTransitionStudioModalProps> = ({
  isOpen,
  onClose,
  slides,
  initialPairIndex = 0,
  initialAspectFormat = '9:16',
  transitionStyle,
  animationStyle,
  effectStyle,
  effectIntensity = 70,
  perPairTransitions,
  onChangeGlobalTransition,
  onChangePairTransition,
  onChangeAnimation,
  onChangeEffect,
  onChangeEffectIntensity,
}) => {
  const safePairCount = Math.max(0, slides.length - 1);
  const [pairIndex, setPairIndex] = useState<number>(
    Math.min(Math.max(0, initialPairIndex), Math.max(0, safePairCount - 1))
  );
  const [previewFormat, setPreviewFormat] = useState<'9:16' | '16:9' | '1:1'>(initialAspectFormat);
  const [isPlayingDemo, setIsPlayingDemo] = useState<boolean>(true);
  const [cycleProgress, setCycleProgress] = useState<number>(0.36);
  const [compareOriginal, setCompareOriginal] = useState<boolean>(false);

  const cycleProgressRef = useRef<number>(0.36);
  const lastRafTsRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const clampedIdx = Math.min(Math.max(0, initialPairIndex), Math.max(0, slides.length - 2));
    setPairIndex(clampedIdx);
    setPreviewFormat(initialAspectFormat);
    cycleProgressRef.current = 0.34;
    setCycleProgress(0.34);
    setIsPlayingDemo(true);
    setCompareOriginal(false);
    lastRafTsRef.current = null;
  }, [isOpen, initialPairIndex, initialAspectFormat, slides.length]);

  useEffect(() => {
    if (!isOpen || !isPlayingDemo) {
      lastRafTsRef.current = null;
      return;
    }
    let rafId = 0;
    const step = (now: number) => {
      if (lastRafTsRef.current === null) {
        lastRafTsRef.current = now;
      }
      const dtSec = Math.min(0.08, (now - lastRafTsRef.current) / 1000);
      lastRafTsRef.current = now;
      const nextP = (cycleProgressRef.current + dtSec / DEMO_CYCLE_SEC) % 1;
      cycleProgressRef.current = nextP;
      setCycleProgress(nextP);
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      lastRafTsRef.current = null;
    };
  }, [isOpen, isPlayingDemo]);

  const { imgA, imgB } = useMemo(() => {
    if (slides.length === 0) {
      return { imgA: null, imgB: null };
    }
    if (slides.length === 1) {
      return { imgA: slides[0], imgB: slides[0] };
    }
    const idxA = Math.min(pairIndex, slides.length - 2);
    const idxB = idxA + 1;
    return { imgA: slides[idxA], imgB: slides[idxB] };
  }, [slides, pairIndex]);

  if (!isOpen) return null;

  const activeTransitionForPair: SlideTransitionStyle =
    perPairTransitions[pairIndex] !== undefined
      ? perPairTransitions[pairIndex]
      : transitionStyle;

  const isInTransition =
    cycleProgress >= TRANSITION_START_RATIO && cycleProgress <= TRANSITION_END_RATIO;
  const isSettledOnB = cycleProgress > TRANSITION_END_RATIO;

  const demoTransitionProgress = isInTransition
    ? (cycleProgress - TRANSITION_START_RATIO) / (TRANSITION_END_RATIO - TRANSITION_START_RATIO)
    : 0;

  const demoCurrSrc = isSettledOnB && imgB ? imgB.src : imgA?.src || '';
  const demoNextSrc = imgB?.src || imgA?.src || '';
  const demoSlideProgress = isSettledOnB
    ? (cycleProgress - TRANSITION_END_RATIO) / (1 - TRANSITION_END_RATIO)
    : cycleProgress / TRANSITION_END_RATIO;

  const phaseLabel = isInTransition
    ? `Transition : ${getTransitionLabel(activeTransitionForPair)}`
    : isSettledOnB
    ? `Image #${Math.min(pairIndex + 2, Math.max(1, slides.length))}`
    : `Image #${pairIndex + 1}`;

  const triggerReplayTransition = () => {
    cycleProgressRef.current = 0.36;
    setCycleProgress(0.36);
    lastRafTsRef.current = null;
    setIsPlayingDemo(true);
  };

  const handleDrawerOptionPicked = (category: VisualDrawerCategory) => {
    setCompareOriginal(false);
    if (category === 'transitions') {
      triggerReplayTransition();
    } else if (category === 'animations' || category === 'effects') {
      if (!isPlayingDemo) {
        lastRafTsRef.current = null;
        setIsPlayingDemo(true);
      }
      if (category === 'animations' && cycleProgressRef.current > 0.35 && cycleProgressRef.current < 0.72) {
        cycleProgressRef.current = 0.05;
        setCycleProgress(0.05);
      }
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] h-[100dvh] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] bg-[#0b0b12] text-[#cdd6f4] flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Studio Visuel Temps Réel"
    >
      {/* En-tête fixe compact */}
      <header className="h-11 sm:h-13 shrink-0 px-2.5 sm:px-5 bg-[#13131f] border-b border-[#313244] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] px-2.5 rounded-xl bg-[#1e1e2e] hover:bg-[#313244] border border-[#313244] text-[#cdd6f4] flex items-center gap-1.5 text-xs font-bold cursor-pointer shrink-0 transition-colors whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 text-[#89b4fa]" />
          <span>Visuel Vidéo</span>
        </button>

        <div className="min-w-0 text-center">
          <h2 className="text-xs sm:text-sm font-extrabold text-white truncate">
            Visuel Temps Réel
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] px-3 py-1 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#11111b] text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0 shadow-md whitespace-nowrap"
        >
          <Check className="w-4 h-4" />
          <span>Valider</span>
        </button>
      </header>

      {/* Corps zéro scroll : Stage temps réel + comparateur [|] + Tiroir complet style capture */}
      <div className="flex-1 min-h-0 flex flex-col max-w-4xl w-full mx-auto p-2 sm:p-3 gap-2 overflow-hidden">
        {/* Barre compacte paires & format */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-1.5 px-2.5 py-1 rounded-xl bg-[#181825] border border-[#313244]">
          {slides.length >= 2 ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={pairIndex <= 0}
                onClick={() => {
                  const nextIdx = Math.max(0, pairIndex - 1);
                  setPairIndex(nextIdx);
                  triggerReplayTransition();
                }}
                className="min-h-[30px] min-w-[30px] rounded-lg bg-[#11111b] border border-[#313244] text-[#cdd6f4] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                aria-label="Transition précédente"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold text-[#cdd6f4] px-1 whitespace-nowrap">
                {pairIndex + 1} ⇄ {pairIndex + 2}
              </span>
              <button
                type="button"
                disabled={pairIndex >= slides.length - 2}
                onClick={() => {
                  const nextIdx = Math.min(slides.length - 2, pairIndex + 1);
                  setPairIndex(nextIdx);
                  triggerReplayTransition();
                }}
                className="min-h-[30px] min-w-[30px] rounded-lg bg-[#11111b] border border-[#313244] text-[#cdd6f4] disabled:opacity-35 flex items-center justify-center cursor-pointer"
                aria-label="Transition suivante"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-white min-w-0">
              <Film className="w-3.5 h-3.5 text-[#f59e0b] shrink-0" />
              <span className="truncate">{phaseLabel}</span>
            </div>
          )}

          <div className="flex items-center gap-1">
            {(
              [
                { id: '9:16', Icon: Smartphone, label: '9:16' },
                { id: '1:1', Icon: SquareIcon, label: '1:1' },
                { id: '16:9', Icon: Monitor, label: '16:9' },
              ] as const
            ).map(({ id, Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setPreviewFormat(id)}
                className={`min-h-[28px] px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                  previewFormat === id
                    ? 'bg-[#f59e0b] text-[#11111b] border-[#f59e0b]'
                    : 'bg-[#11111b] text-[#a6adc8] border-[#313244] hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Espace de visualisation temps réel */}
        <div className="relative flex-1 min-h-0 bg-[#09090f] rounded-2xl border border-[#313244] p-2 flex flex-col items-center justify-center gap-1.5 overflow-hidden">
          <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
            <div
              onClick={() => setIsPlayingDemo((p) => !p)}
              className={`relative overflow-hidden rounded-xl border border-[#313244] shadow-2xl cursor-pointer max-h-full max-w-full ${
                previewFormat === '9:16'
                  ? 'aspect-[9/16] h-full w-auto max-h-[280px] sm:max-h-[380px]'
                  : previewFormat === '1:1'
                  ? 'aspect-square h-full w-auto max-h-[280px] sm:max-h-[360px]'
                  : 'aspect-video w-full max-w-[520px]'
              }`}
            >
              {imgA ? (
                <SlideshowStageView
                  currSrc={demoCurrSrc}
                  nextSrc={demoNextSrc}
                  activeTransitionStyle={activeTransitionForPair}
                  animationStyle={animationStyle}
                  effectStyle={effectStyle}
                  effectIntensity={effectIntensity}
                  timeSec={cycleProgress * DEMO_CYCLE_SEC}
                  compareOriginal={compareOriginal}
                  slideProgress={demoSlideProgress}
                  transitionProgress={demoTransitionProgress}
                  isMulti={slides.length >= 2 && isInTransition}
                />
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 text-[#a6adc8] text-xs">
                  Aucune image sélectionnée pour la prévisualisation.
                </div>
              )}

              {/* Bouton Play central translucide lorsque l'aperçu est en pause (comme sur la capture) */}
              {!isPlayingDemo && imgA && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-12 h-12 rounded-full bg-white/85 text-[#11111b] flex items-center justify-center shadow-lg">
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  </div>
                </div>
              )}

              {compareOriginal && (
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/80 border border-white/30 text-[10px] font-black text-white pointer-events-none">
                  ORIGINAL
                </div>
              )}

              <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/85 via-black/35 to-transparent pointer-events-none flex items-center justify-between gap-2 text-[10px] font-semibold text-white/95">
                <span className="truncate">{phaseLabel}</span>
                <span className="shrink-0 text-[#67e8f9]">
                  {getTransitionLabel(activeTransitionForPair, true)} ·{' '}
                  {getAnimationLabel(animationStyle, true)} · {getEffectLabel(effectStyle, true)}
                </span>
              </div>
            </div>

            {/* Bouton comparateur Avant / Après [|] en bas à droite de la zone de visualisation */}
            <button
              type="button"
              onClick={() => setCompareOriginal((prev) => !prev)}
              aria-pressed={compareOriginal}
              title={compareOriginal ? 'Revenir à l’aperçu avec effet' : 'Comparer avec l’image originale'}
              aria-label="Comparer original et effet"
              className={`absolute bottom-1 right-1 sm:bottom-2 sm:right-2 w-10 h-10 rounded-full border flex items-center justify-center cursor-pointer transition-all shadow-lg ${
                compareOriginal
                  ? 'bg-white text-[#11111b] border-white'
                  : 'bg-[#181825]/90 hover:bg-[#313244] text-white border-white/25'
              }`}
            >
              <SplitSquareHorizontal className="w-4 h-4" />
            </button>
          </div>

          {/* Barre compacte Play/Pause + timeline + Rejouer */}
          <div className="w-full shrink-0 flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => setIsPlayingDemo((p) => !p)}
              className="min-h-[32px] px-2.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              {isPlayingDemo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlayingDemo ? 'Pause' : 'Lire'}</span>
            </button>

            <input
              type="range"
              min={0}
              max={0.999}
              step={0.005}
              value={cycleProgress}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                cycleProgressRef.current = val;
                setCycleProgress(val);
                setIsPlayingDemo(false);
              }}
              aria-label="Position dans l'aperçu temps réel"
              className="flex-1 accent-[#67e8f9] cursor-pointer min-w-0"
            />

            <button
              type="button"
              onClick={triggerReplayTransition}
              className="min-h-[32px] px-2.5 rounded-lg bg-[#f59e0b]/20 hover:bg-[#f59e0b]/30 text-[#f59e0b] border border-[#f59e0b]/45 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rejouer</span>
            </button>
          </div>
        </div>

        {/* Tiroir style capture sous l'écran de visualisation (Basique/Glitch/Disparaître/Film/Brouille + VALEUR + vignettes) */}
        <div className="shrink-0">
          <InlineVisualStudioDrawer
            slidesCount={Math.max(1, slides.length)}
            pairIndex={pairIndex}
            transitionStyle={transitionStyle}
            animationStyle={animationStyle}
            effectStyle={effectStyle}
            effectIntensity={effectIntensity}
            perPairTransitions={perPairTransitions}
            onChangeGlobalTransition={onChangeGlobalTransition}
            onChangePairTransition={onChangePairTransition}
            onChangeAnimation={onChangeAnimation}
            onChangeEffect={onChangeEffect}
            onChangeEffectIntensity={onChangeEffectIntensity}
            previewThumbUrl={imgA?.src || null}
            defaultOpen={true}
            initialTab="effects"
            onOptionPicked={handleDrawerOptionPicked}
            onValidate={onClose}
          />
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};
