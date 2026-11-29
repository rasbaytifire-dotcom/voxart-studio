/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SoundNotificationTone = 'chime' | 'kora' | 'bell';

const SOUND_ENABLED_KEY = 'voxart_sound_notifications_enabled';
const SOUND_TONE_KEY = 'voxart_sound_notification_tone';
const DEDUPE_WINDOW_MS = 700;

let sharedAudioCtx: AudioContext | null = null;
let lastPlayedAt = 0;

export function isSoundNotificationsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(SOUND_ENABLED_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setSoundNotificationsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export function getSoundNotificationTone(): SoundNotificationTone {
  if (typeof window === 'undefined') return 'chime';
  try {
    const raw = localStorage.getItem(SOUND_TONE_KEY);
    if (raw === 'chime' || raw === 'kora' || raw === 'bell') {
      return raw;
    }
    return 'chime';
  } catch {
    return 'chime';
  }
}

export function setSoundNotificationTone(tone: SoundNotificationTone): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOUND_TONE_KEY, tone);
  } catch {
    // ignore storage errors
  }
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

/**
 * Unlocks the shared Web Audio API AudioContext on the first user gesture
 * so asynchronous task completions can play chimes reliably on mobile & APK.
 */
export function initSoundNotifications(): () => void {
  if (typeof window === 'undefined') return () => {};

  const unlock = () => {
    try {
      const ctx = getOrCreateAudioContext();
      if (ctx && ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
    } catch {
      // ignore unlock errors
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });

  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('touchstart', unlock);
    window.removeEventListener('keydown', unlock);
  };
}

export function shouldPlaySoundForSuccessToast(message: string): boolean {
  const normalized = (message || '').toLowerCase();
  if (!normalized) return false;
  if (normalized.includes('copié') || normalized.includes('presse-papier')) {
    return false;
  }
  return true;
}

interface NoteSpec {
  freq: number;
  delay: number;
  duration: number;
  gain: number;
  type: OscillatorType;
  harmonicFreq?: number;
}

function getToneNotes(tone: SoundNotificationTone): NoteSpec[] {
  if (tone === 'kora') {
    return [
      { freq: 587.33, delay: 0.0, duration: 0.24, gain: 0.14, type: 'triangle', harmonicFreq: 1174.66 },
      { freq: 739.99, delay: 0.085, duration: 0.26, gain: 0.13, type: 'triangle', harmonicFreq: 1479.98 },
      { freq: 880.0, delay: 0.17, duration: 0.36, gain: 0.15, type: 'sine', harmonicFreq: 1760.0 },
    ];
  }
  if (tone === 'bell') {
    return [
      { freq: 783.99, delay: 0.0, duration: 0.2, gain: 0.13, type: 'sine', harmonicFreq: 1567.98 },
      { freq: 1046.5, delay: 0.11, duration: 0.34, gain: 0.15, type: 'sine', harmonicFreq: 2093.0 },
    ];
  }
  // 'chime' (Carillon Studio)
  return [
    { freq: 523.25, delay: 0.0, duration: 0.22, gain: 0.12, type: 'sine' },
    { freq: 659.25, delay: 0.075, duration: 0.24, gain: 0.13, type: 'sine' },
    { freq: 783.99, delay: 0.15, duration: 0.34, gain: 0.14, type: 'sine', harmonicFreq: 1567.98 },
  ];
}

/**
 * Plays a pleasant Web Audio completion chime when a studio task completes.
 */
export async function playTaskCompletedSound(options?: {
  force?: boolean;
  toneOverride?: SoundNotificationTone;
  skipDedupe?: boolean;
}): Promise<boolean> {
  if (!options?.force && !isSoundNotificationsEnabled()) {
    return false;
  }

  const nowMs = Date.now();
  if (!options?.skipDedupe && nowMs - lastPlayedAt < DEDUPE_WINDOW_MS) {
    return false;
  }
  lastPlayedAt = nowMs;

  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const tone = options?.toneOverride ?? getSoundNotificationTone();
    const notes = getToneNotes(tone);
    const startTime = ctx.currentTime + 0.015;

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.85, startTime);
    masterGain.connect(ctx.destination);

    notes.forEach((note) => {
      const t0 = startTime + note.delay;
      const tEnd = t0 + note.duration;

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, t0);

      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(note.gain, t0 + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, tEnd);

      osc.connect(env);
      env.connect(masterGain);
      osc.start(t0);
      osc.stop(tEnd + 0.02);

      if (note.harmonicFreq) {
        const overtone = ctx.createOscillator();
        const overtoneEnv = ctx.createGain();
        overtone.type = 'sine';
        overtone.frequency.setValueAtTime(note.harmonicFreq, t0);

        overtoneEnv.gain.setValueAtTime(0.0001, t0);
        overtoneEnv.gain.linearRampToValueAtTime(note.gain * 0.25, t0 + 0.012);
        overtoneEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + note.duration * 0.75);

        overtone.connect(overtoneEnv);
        overtoneEnv.connect(masterGain);
        overtone.start(t0);
        overtone.stop(tEnd + 0.02);
      }
    });

    return true;
  } catch {
    return false;
  }
}
