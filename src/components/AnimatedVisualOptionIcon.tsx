/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  getCssFilterForEffect,
  type SlideAnimationStyle,
  type SlideEffectStyle,
  type SlideTransitionStyle,
} from '../utils/subtitleSettings';

export interface AnimatedVisualOptionIconProps {
  category: 'transitions' | 'animations' | 'effects';
  optionId: SlideTransitionStyle | SlideAnimationStyle | SlideEffectStyle;
  isActive?: boolean;
  previewThumbUrl?: string | null;
  intensity?: number;
  fillCard?: boolean;
}

const MiniLandscapeSvg: React.FC<{ variant?: 'a' | 'b' }> = ({ variant = 'a' }) => {
  if (variant === 'b') {
    return (
      <svg viewBox="0 0 40 28" className="w-full h-full block" aria-hidden="true">
        <defs>
          <linearGradient id="voxGradB" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#92400e" />
            <stop offset="60%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#fbbf24" />
          </linearGradient>
        </defs>
        <rect width="40" height="28" fill="url(#voxGradB)" />
        <circle cx="29" cy="9" r="3.5" fill="#fef3c7" />
        <path d="M0 28 L12 16 L21 22 L32 13 L40 21 L40 28 Z" fill="#1c0f04" opacity="0.88" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 28" className="w-full h-full block" aria-hidden="true">
      <defs>
        <linearGradient id="voxGradA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1e1b4b" />
          <stop offset="65%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <rect width="40" height="28" fill="url(#voxGradA)" />
      <circle cx="11" cy="9" r="3.2" fill="#e0f2fe" />
      <path d="M0 28 L10 17 L19 22 L28 14 L40 23 L40 28 Z" fill="#0b0f1e" opacity="0.88" />
    </svg>
  );
};

const ThumbVisual: React.FC<{
  thumbUrl?: string | null;
  fallbackVariant?: 'a' | 'b';
  extraClassName?: string;
}> = ({ thumbUrl, fallbackVariant = 'b', extraClassName = '' }) => {
  if (thumbUrl) {
    return (
      <img
        src={thumbUrl}
        alt=""
        draggable={false}
        className={`w-full h-full object-cover select-none ${extraClassName}`}
      />
    );
  }
  return <MiniLandscapeSvg variant={fallbackVariant} />;
};

export const AnimatedVisualOptionIcon: React.FC<AnimatedVisualOptionIconProps> = ({
  category,
  optionId,
  isActive = false,
  previewThumbUrl = null,
  intensity = 70,
  fillCard = false,
}) => {
  const frameClass = fillCard
    ? 'relative w-full h-full overflow-hidden bg-[#09090f]'
    : `relative w-12 h-9 rounded-md overflow-hidden border bg-[#09090f] shrink-0 ${
        isActive ? 'border-[#67e8f9]' : 'border-[#313244]'
      }`;

  if (category === 'transitions') {
    const transId = optionId as SlideTransitionStyle;
    let overlayStyle: React.CSSProperties = {};

    if (transId === 'fade') {
      overlayStyle = { animation: 'voxAnimFade 2.2s ease-in-out infinite' };
    } else if (transId === 'zoom' || transId === 'zoom_blur_rush') {
      overlayStyle = { animation: 'voxAnimZoomTrans 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite' };
    } else if (transId === 'slide') {
      overlayStyle = { animation: 'voxAnimSlideLeft 2.2s ease-in-out infinite' };
    } else if (transId === 'slide_up') {
      overlayStyle = { animation: 'voxAnimSlideUp 2.2s ease-in-out infinite' };
    } else if (transId === 'wipe' || transId === 'kente_wipe') {
      overlayStyle = { animation: 'voxAnimWipe 2.1s ease-in-out infinite' };
    } else if (transId === 'whip_pan' || transId === 'motion_blur_slide') {
      overlayStyle = { animation: 'voxAnimWhipPan 1.6s cubic-bezier(0.22, 1, 0.36, 1) infinite' };
    } else if (transId === 'iris_reveal') {
      overlayStyle = { animation: 'voxAnimIris 2.2s ease-in-out infinite' };
    } else if (transId === 'split_curtain') {
      overlayStyle = { animation: 'voxAnimSplitCurtain 2.2s ease-in-out infinite' };
    } else if (transId === 'blur_dissolve') {
      overlayStyle = { animation: 'voxAnimBlurDissolve 2.2s ease-in-out infinite' };
    } else if (transId === 'kaleido_flip') {
      overlayStyle = { animation: 'voxAnimKaleidoFlip 2.2s ease-in-out infinite' };
    } else if (transId === 'spin_cut') {
      overlayStyle = { animation: 'voxAnimSpinCut 2.0s ease-in-out infinite' };
    } else if (transId === 'crt_power_off') {
      overlayStyle = { animation: 'voxAnimCrtOff 2.1s ease-in-out infinite' };
    } else if (transId === 'shake_cut') {
      overlayStyle = { animation: 'voxAnimCut 2.0s linear infinite, voxAnimQuakeHard 0.55s linear infinite' };
    } else if (transId === 'beat_pump_cut') {
      overlayStyle = { animation: 'voxAnimCut 1.8s linear infinite, voxAnimPulseBeat 0.9s ease-in-out infinite' };
    } else if (transId === 'film_burn' || transId === 'solar_gold_eclipse' || transId === 'super8_flash') {
      overlayStyle = { animation: 'voxAnimFade 2.2s ease-in-out infinite' };
    } else if (transId === 'flash_white' || transId === 'fade_black' || transId === 'strobe_cut') {
      overlayStyle = { animation: 'voxAnimCut 2.2s linear infinite' };
    } else if (transId === 'glitch_cut' || transId === 'rgb_split_cut') {
      overlayStyle = { animation: 'voxAnimCut 1.9s linear infinite, voxAnimGlitch 1.4s steps(2) infinite' };
    } else {
      overlayStyle = { animation: 'voxAnimCut 1.6s linear infinite' };
    }

    return (
      <div className={frameClass}>
        <div className="absolute inset-0">
          <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="a" extraClassName="brightness-75 contrast-110" />
        </div>
        <div className="absolute inset-0" style={overlayStyle}>
          <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="b" />
        </div>
        {transId === 'fade_black' && (
          <div
            className="absolute inset-0 bg-black pointer-events-none"
            style={{ animation: 'voxAnimFadeBlack 2.4s ease-in-out infinite' }}
          />
        )}
        {(transId === 'flash_white' || transId === 'strobe_cut') && (
          <div
            className="absolute inset-0 bg-white pointer-events-none"
            style={{
              animation:
                transId === 'strobe_cut'
                  ? 'voxAnimFlash 0.9s ease-out infinite'
                  : 'voxAnimFlash 2.2s ease-out infinite',
            }}
          />
        )}
        {(transId === 'film_burn' || transId === 'super8_flash') && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-screen"
            style={{
              background:
                transId === 'super8_flash'
                  ? 'radial-gradient(circle at 50% 50%, rgba(254,240,138,0.95), rgba(245,158,11,0.55) 55%, transparent 80%)'
                  : 'radial-gradient(circle at 75% 25%, rgba(251,146,60,0.9), rgba(220,38,38,0.55) 45%, transparent 75%)',
              animation: 'voxAnimFadeBlack 2.2s ease-in-out infinite',
            }}
          />
        )}
        {transId === 'kente_wipe' && (
          <div
            className="absolute inset-y-0 left-0 w-2 pointer-events-none"
            style={{
              background: 'repeating-linear-gradient(180deg, #fbbf24 0 5px, #10b981 5px 10px, #b45309 10px 15px)',
              animation: 'voxAnimGleam 2.1s ease-in-out infinite',
            }}
          />
        )}
        {transId === 'rgb_split_cut' && (
          <div
            className="absolute inset-0 pointer-events-none mix-blend-screen"
            style={{
              boxShadow: 'inset 3px 0 0 rgba(239,68,68,0.75), inset -3px 0 0 rgba(34,211,238,0.75)',
            }}
          />
        )}
        {transId === 'crt_power_off' && (
          <div
            className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[2px] bg-white/90 shadow-[0_0_8px_#fff] pointer-events-none"
            style={{ animation: 'voxAnimFlash 2.1s ease-out infinite' }}
          />
        )}
        {transId === 'solar_gold_eclipse' && (
          <div
            className="absolute inset-0 pointer-events-none flex items-center justify-center"
            style={{ animation: 'voxAnimFadeBlack 2.2s ease-in-out infinite' }}
          >
            <div className="w-10 h-10 rounded-full border-2 border-[#fbbf24] shadow-[0_0_16px_rgba(245,158,11,0.9)] bg-[#f59e0b]/25" />
          </div>
        )}
      </div>
    );
  }

  if (category === 'animations') {
    const animId = optionId as SlideAnimationStyle;
    let motionStyle: React.CSSProperties = {};

    if (animId === 'ken_burns_in') {
      motionStyle = { animation: 'voxAnimKenBurnsIn 2.6s ease-in-out infinite' };
    } else if (animId === 'jump_zoom' || animId === 'beat_bump_in') {
      motionStyle = { animation: 'voxAnimJumpZoom 1.15s cubic-bezier(0.22, 1, 0.36, 1) infinite' };
    } else if (animId === 'beat_bounce_v') {
      motionStyle = { animation: 'voxAnimBounceV 1.05s ease-in-out infinite' };
    } else if (animId === 'beat_swing_lr' || animId === 'ripple_sway') {
      motionStyle = {
        animation:
          animId === 'beat_swing_lr'
            ? 'voxAnimSwingLR 1.25s ease-in-out infinite'
            : 'voxAnimSwingLR 2.2s ease-in-out infinite',
      };
    } else if (animId === 'ken_burns_out') {
      motionStyle = { animation: 'voxAnimKenBurnsOut 2.6s ease-in-out infinite' };
    } else if (animId === 'dutch_tilt' || animId === 'pendulum_tilt') {
      motionStyle = { animation: 'voxAnimDutchTilt 2.5s ease-in-out infinite' };
    } else if (animId === 'vertigo_dolly') {
      motionStyle = { animation: 'voxAnimVertigo 2.4s ease-in-out infinite' };
    } else if (animId === 'crane_up') {
      motionStyle = { animation: 'voxAnimCraneUp 2.8s ease-in-out infinite' };
    } else if (animId === 'crane_down') {
      motionStyle = { animation: 'voxAnimCraneDown 2.8s ease-in-out infinite' };
    } else if (animId === 'handheld_doc' || animId === 'super8_gate') {
      motionStyle = {
        animation:
          animId === 'super8_gate'
            ? 'voxAnimHandheld 0.7s steps(3) infinite'
            : 'voxAnimHandheld 1.6s ease-in-out infinite',
      };
    } else if (animId === 'vhs_jitter') {
      motionStyle = { animation: 'voxAnimGlitch 1.2s steps(2) infinite' };
    } else if (animId === 'orbit_drift') {
      motionStyle = { animation: 'voxAnimOrbit 3.0s linear infinite' };
    } else if (animId === 'tremble') {
      motionStyle = { animation: 'voxAnimTremble 0.45s linear infinite' };
    } else if (animId === 'quake_hard' || animId === 'jolt_snap') {
      motionStyle = {
        animation:
          animId === 'quake_hard'
            ? 'voxAnimQuakeHard 0.45s linear infinite'
            : 'voxAnimQuakeHard 0.85s steps(3) infinite',
      };
    } else if (animId === 'pulse_beat' || animId === 'fade_breathe') {
      motionStyle = {
        animation:
          animId === 'fade_breathe'
            ? 'voxAnimPulseBeat 2.4s ease-in-out infinite'
            : 'voxAnimPulseBeat 1.1s ease-in-out infinite',
      };
    } else if (animId === 'pan_left') {
      motionStyle = { animation: 'voxAnimPanLeft 2.6s ease-in-out infinite' };
    } else if (animId === 'pan_right') {
      motionStyle = { animation: 'voxAnimPanRight 2.6s ease-in-out infinite' };
    } else if (animId === 'float') {
      motionStyle = { animation: 'voxAnimFloat 2.4s ease-in-out infinite' };
    }

    return (
      <div className={frameClass}>
        <div className="w-full h-full will-change-transform" style={motionStyle}>
          <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="b" />
        </div>
      </div>
    );
  }

  // Effets visuels, Cinéma VFX & Afrofuturisme RidiaLArt-Vision
  const effId = optionId as SlideEffectStyle;
  const cssFilter = getCssFilterForEffect(effId, intensity);

  let thumbAnim: string | undefined;
  if (effId === 'glitch_rgb' || effId === 'glitch_wave' || effId === 'cyber_slice') {
    thumbAnim = 'voxAnimGlitch 1.4s steps(2) infinite';
  } else if (effId === 'effect_quake_blur' || effId === 'effect_impact_rgb') {
    thumbAnim = 'voxAnimQuakeHard 0.55s linear infinite';
  }

  return (
    <div className={frameClass}>
      <div
        className="w-full h-full will-change-transform"
        style={{
          filter: cssFilter,
          animation: thumbAnim,
        }}
      >
        <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="b" />
      </div>

      {/* RidiaLArt Afrofuturism Effects */}
      {effId === 'ridia_solar_gold' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            background:
              'radial-gradient(circle at 30% 25%, rgba(251,191,36,0.52), rgba(217,119,6,0.18) 55%, transparent 80%)',
          }}
        />
      )}

      {effId === 'ridia_sacred_geo' && (
        <svg
          viewBox="0 0 64 64"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-85"
          style={{ animation: 'voxAnimSpinSlow 9s linear infinite' }}
          aria-hidden="true"
        >
          <circle cx="32" cy="32" r="24" fill="none" stroke="#fbbf24" strokeWidth="1.2" strokeDasharray="4 3" />
          <polygon points="32,8 53,44 11,44" fill="none" stroke="#f59e0b" strokeWidth="1" opacity="0.85" />
          <polygon points="32,56 53,20 11,20" fill="none" stroke="#fde68a" strokeWidth="1" opacity="0.7" />
          <circle cx="32" cy="32" r="6" fill="none" stroke="#fbbf24" strokeWidth="1.2" />
        </svg>
      )}

      {effId === 'ridia_ancestral_aura' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(251,191,36,0.18) 0%, rgba(126,34,206,0.34) 55%, rgba(30,27,75,0.68) 100%)',
          }}
        />
      )}

      {effId === 'ridia_vibranium_grid' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, transparent 25%, rgba(168,85,247,0.42) 65%, rgba(251,191,36,0.38) 100%)',
            animation: 'voxAnimFadePulse 1.5s ease-in-out infinite',
          }}
        />
      )}

      {effId === 'ridia_kente_hologram' && (
        <div
          className="absolute inset-0 pointer-events-none border-y-[4px]"
          style={{
            borderImage:
              'repeating-linear-gradient(90deg, #fbbf24 0 8px, #10b981 8px 16px, #b45309 16px 24px, #111827 24px 30px) 1',
            opacity: 0.9,
          }}
        />
      )}

      {effId === 'ridia_sun_ra_cosmos' && (
        <svg viewBox="0 0 64 64" className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
          <rect width="64" height="64" fill="rgba(17,12,34,0.28)" />
          <circle cx="14" cy="14" r="1.4" fill="#fde68a" />
          <circle cx="48" cy="12" r="1.8" fill="#fbbf24" />
          <circle cx="22" cy="48" r="1.3" fill="#fde68a" />
          <circle cx="52" cy="42" r="1.5" fill="#f59e0b" />
          <circle cx="34" cy="24" r="1" fill="#ffffff" />
        </svg>
      )}

      {/* Cinema VFX */}
      {effId === 'anamorphic_flare' && (
        <div
          className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-2 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(56,189,248,0.85) 35%, rgba(254,240,138,0.95) 50%, rgba(56,189,248,0.85) 65%, transparent 100%)',
            filter: 'blur(1px)',
          }}
        />
      )}

      {effId === 'halation_35mm' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            boxShadow: 'inset 0 0 14px rgba(239,68,68,0.65), inset 0 0 6px rgba(251,146,60,0.55)',
          }}
        />
      )}

      {effId === 'teal_orange_lut' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-soft-light"
          style={{
            background:
              'linear-gradient(135deg, rgba(245,158,11,0.42) 0%, rgba(13,148,136,0.48) 100%)',
          }}
        />
      )}

      {effId === 'biolum_prism' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            background:
              'linear-gradient(125deg, rgba(236,72,153,0.32) 0%, transparent 45%, rgba(34,211,238,0.38) 100%)',
          }}
        />
      )}

      {effId === 'rain_noir' && (
        <div
          className="absolute inset-0 pointer-events-none opacity-65"
          style={{
            backgroundImage:
              'repeating-linear-gradient(112deg, transparent 0px, transparent 6px, rgba(186,230,253,0.45) 6px, rgba(186,230,253,0.45) 7px)',
            animation: 'voxAnimRainFall 0.45s linear infinite',
          }}
        />
      )}

      {effId === 'cinema_lens_vignette' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at center, transparent 48%, rgba(0,0,0,0.72) 100%)',
            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.18)',
          }}
        />
      )}

      {/* Basique */}
      {effId === 'mirror_split' && (
        <div className="absolute inset-y-0 right-0 w-1/2 overflow-hidden pointer-events-none border-l border-white/25">
          <div className="w-[200%] h-full -translate-x-1/2 scale-x-[-1]" style={{ filter: cssFilter }}>
            <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="b" />
          </div>
        </div>
      )}

      {effId === 'quad_mirror' && (
        <div className="absolute inset-0 grid grid-cols-2 grid-rows-2 pointer-events-none">
          <div className="overflow-hidden border-r border-b border-white/20">
            <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="b" />
          </div>
          <div className="overflow-hidden border-b border-white/20 scale-x-[-1]">
            <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="b" />
          </div>
          <div className="overflow-hidden border-r border-white/20 scale-y-[-1]">
            <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="b" />
          </div>
          <div className="overflow-hidden scale-[-1]">
            <ThumbVisual thumbUrl={previewThumbUrl} fallbackVariant="b" />
          </div>
        </div>
      )}

      {effId === 'edge_glow' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 12px rgba(251,191,36,0.85), inset 0 0 4px rgba(254,240,138,0.9)',
          }}
        />
      )}

      {/* Glitch & Chromatic */}
      {(effId === 'rgb_shift' || effId === 'effect_impact_rgb' || effId === 'beat_rgb_pulse') && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            boxShadow: 'inset 3px 0 0 rgba(239,68,68,0.7), inset -3px 0 0 rgba(34,211,238,0.7)',
            animation: effId === 'beat_rgb_pulse' ? 'voxAnimFadePulse 1.1s ease-in-out infinite' : undefined,
          }}
        />
      )}

      {effId === 'glitch_wave' && (
        <div
          className="absolute inset-0 pointer-events-none opacity-65"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, transparent 0 4px, rgba(56,189,248,0.35) 4px 5px, transparent 5px 10px, rgba(236,72,153,0.3) 10px 11px)',
            animation: 'voxAnimVhsScan 0.8s linear infinite',
          }}
        />
      )}

      {effId === 'signal_noise' && (
        <div
          className="absolute inset-0 pointer-events-none opacity-55"
          style={{
            backgroundImage:
              'repeating-radial-gradient(circle at 20% 30%, rgba(255,255,255,0.42) 0 1px, rgba(0,0,0,0.45) 1px 2px)',
            backgroundSize: '4px 4px',
            animation: 'voxAnimVhsScan 0.35s steps(3) infinite',
          }}
        />
      )}

      {effId === 'cyber_slice' && (
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-x-0 top-[26%] h-[3px] bg-[#22d3ee]/70" />
          <div className="absolute inset-x-0 bottom-[28%] h-[3px] bg-[#ec4899]/70" />
        </div>
      )}

      {/* Disparaître */}
      {effId === 'vignette' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(0,0,0,0) 35%, rgba(0,0,0,0.85) 100%)',
          }}
        />
      )}

      {effId === 'spotlight_focus' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0.92) 76%)',
          }}
        />
      )}

      {effId === 'mist_veil' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, transparent 20%, rgba(226,232,240,0.48) 72%, rgba(248,250,252,0.78) 100%)',
          }}
        />
      )}

      {effId === 'fade_pulse' && (
        <div
          className="absolute inset-0 bg-black pointer-events-none"
          style={{ animation: 'voxAnimFadePulse 1.8s ease-in-out infinite' }}
        />
      )}

      {effId === 'soft_dream' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at center, rgba(255,248,235,0.28) 0%, rgba(15,15,26,0.18) 100%)',
          }}
        />
      )}

      {/* Film & Analogique */}
      {effId === 'cinema_bars' && (
        <>
          <div className="absolute inset-x-0 top-0 h-[15%] bg-black pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-[15%] bg-black pointer-events-none" />
        </>
      )}

      {effId === 'super8_frame' && (
        <>
          <div className="absolute inset-y-0 left-0 w-1.5 bg-black border-r border-dashed border-white/70 pointer-events-none" />
          <div className="absolute inset-y-0 right-0 w-1.5 bg-black border-l border-dashed border-white/70 pointer-events-none" />
        </>
      )}

      {(effId === 'vhs_retro' || effId === 'old_tv_crt') && (
        <div
          className="absolute inset-0 pointer-events-none opacity-65"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 1px, transparent 1px, transparent 3px)',
            boxShadow: effId === 'old_tv_crt' ? 'inset 0 0 10px rgba(0,0,0,0.9)' : undefined,
            animation: 'voxAnimVhsScan 1.1s linear infinite',
          }}
        />
      )}

      {effId === 'light_leak_amber' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            background:
              'radial-gradient(circle at 15% 20%, rgba(251,146,60,0.88), rgba(245,158,11,0.38) 45%, transparent 78%)',
          }}
        />
      )}

      {effId === 'sepia_dust' && (
        <svg viewBox="0 0 64 64" className="absolute inset-0 w-full h-full pointer-events-none opacity-75" aria-hidden="true">
          <line x1="18" y1="0" x2="17" y2="64" stroke="#fde68a" strokeWidth="0.6" opacity="0.55" />
          <circle cx="44" cy="18" r="1" fill="#fef3c7" />
          <circle cx="12" cy="46" r="0.9" fill="#fef3c7" />
          <circle cx="52" cy="40" r="0.8" fill="#fde68a" />
        </svg>
      )}

      {effId === 'camcorder_rec' && (
        <div className="absolute inset-0 pointer-events-none p-1 flex flex-col justify-between">
          <div className="flex items-center gap-0.5 text-[7px] font-black text-white drop-shadow">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 inline-block" />
            <span>REC</span>
          </div>
          <div className="w-full h-1.5 border-b border-x border-white/60" />
        </div>
      )}

      {effId === 'neon_night' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 20% 25%, rgba(56,189,248,0.35), transparent 55%), radial-gradient(circle at 80% 80%, rgba(192,132,252,0.35), transparent 55%)',
          }}
        />
      )}

      {/* Brouille */}
      {effId === 'pixel_mosaic' && (
        <div
          className="absolute inset-0 pointer-events-none opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(90deg, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(rgba(255,255,255,0.22) 1px, transparent 1px)',
            backgroundSize: '5px 5px',
          }}
        />
      )}

      {effId === 'radial_blur_fx' && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(circle at center, transparent 32%, rgba(255,255,255,0.22) 100%)',
          }}
        />
      )}

      {effId === 'frosted_prism' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.25) 0%, transparent 48%, rgba(103,232,249,0.28) 100%)',
          }}
        />
      )}

      {/* Beats & Secouer */}
      {(effId === 'flash_beat' || effId === 'effect_quake_blur') && (
        <div
          className="absolute inset-0 bg-white pointer-events-none"
          style={{ animation: 'voxAnimFlash 1.1s ease-out infinite' }}
        />
      )}

      {effId === 'beat_strobe_gold' && (
        <div
          className="absolute inset-0 bg-[#fbbf24] pointer-events-none mix-blend-screen"
          style={{ animation: 'voxAnimFlash 0.9s ease-out infinite' }}
        />
      )}

      {effId === 'beat_flash_color' && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen"
          style={{
            background: 'linear-gradient(135deg, rgba(236,72,153,0.75), rgba(56,189,248,0.75))',
            animation: 'voxAnimFlash 0.95s ease-out infinite',
          }}
        />
      )}

      {effId === 'beat_shockwave' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div
            className="w-8 h-8 rounded-full border-2 border-[#67e8f9] shadow-[0_0_8px_#67e8f9]"
            style={{ animation: 'voxAnimShockwave 1.1s ease-out infinite' }}
          />
        </div>
      )}

      {effId !== 'none' && effId !== 'flash_beat' && effId !== 'beat_strobe_gold' && (
        <div
          className="absolute inset-y-0 w-4 bg-white/25 blur-[2px] pointer-events-none"
          style={{ animation: 'voxAnimGleam 2.4s ease-in-out infinite' }}
        />
      )}
    </div>
  );
};
