/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ReadingHighlightSettings {
  /** Affiche le mot en cours de lecture en surbrillance */
  highlightEnabled: boolean;
  /** Fait défiler automatiquement le texte pour suivre la voix en lecture */
  autoScrollEnabled: boolean;
}

export const READING_SETTINGS_KEY = 'voxart_reading_highlight_settings_v1';

export const DEFAULT_READING_SETTINGS: ReadingHighlightSettings = {
  highlightEnabled: true,
  autoScrollEnabled: false, // Désactivé par défaut pour permettre le scroll libre sans recentrage intempestif
};

export function loadReadingHighlightSettings(): ReadingHighlightSettings {
  if (typeof window === 'undefined') return DEFAULT_READING_SETTINGS;
  try {
    const raw = localStorage.getItem(READING_SETTINGS_KEY);
    if (!raw) return DEFAULT_READING_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      highlightEnabled: typeof parsed?.highlightEnabled === 'boolean' ? parsed.highlightEnabled : true,
      autoScrollEnabled: typeof parsed?.autoScrollEnabled === 'boolean' ? parsed.autoScrollEnabled : false,
    };
  } catch {
    return DEFAULT_READING_SETTINGS;
  }
}

export function saveReadingHighlightSettings(settings: Partial<ReadingHighlightSettings>): ReadingHighlightSettings {
  const current = loadReadingHighlightSettings();
  const next: ReadingHighlightSettings = {
    ...current,
    ...settings,
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(READING_SETTINGS_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('voxart_reading_settings_changed', { detail: next }));
    } catch {
      // ignore
    }
  }
  return next;
}
