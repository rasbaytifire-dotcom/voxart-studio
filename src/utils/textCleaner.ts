/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const STAGE_DIRECTION_PAREN_REGEX =
  /\((?=[^()]{1,90}\))[^()]*(?:\b(?:pause|silence|respir\w*|souffl\w*|soupir\w*|rir\w*|souri\w*|chuchot\w*|murmur\w*|voix|ton|style|rythm\w*|cadenc\w*|émot\w*|emot\w*|grave|doux|doucement|fort|lent|lentement|rapide|calme|intense|dramat\w*|solennel\w*|crescendo|decrescendo|ralent\w*|accélér\w*|acceler\w*|emphase|accent|musique|bruit|fond|sabar|kora|tama|balafon|xalam|riti|intro|outro|refrain|couplet|whisper\w*|laugh\w*|sigh\w*|breath\w*|beat|music|sfx|fx|tone|voice|slow\w*|fast|soft\w*|loud\w*)\b)[^()]*\)/gi;

/**
 * Returns true when text contains removable formatting or stage directions
 * (markdown markers, [brackets], {braces}, 【...】, or parenthetical vocal cues).
 */
export function hasCleanableDirections(text: string): boolean {
  if (!text || typeof text !== 'string') return false;
  if (/[*#`]|\[[^\]]*\]|\{[^}]*\}|【[^】]*】/.test(text)) return true;
  STAGE_DIRECTION_PAREN_REGEX.lastIndex = 0;
  return STAGE_DIRECTION_PAREN_REGEX.test(text);
}

/**
 * Cleans pasted scripts for display in the editor: removes [Ton: ...], [pause],
 * [respiration], [emphase]...[/emphase], other [bracketed] / {braced} / 【...】 notes,
 * parenthetical stage directions, and Markdown tokens, while preserving natural
 * punctuation and line breaks.
 */
export function cleanTextForEditorDisplay(text: string): string {
  if (!text || typeof text !== 'string') return '';

  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/【[^】]*】/g, ' ')
    .replace(STAGE_DIRECTION_PAREN_REGEX, ' ')
    .replace(/\*{3,}([^*]+)\*{3,}/g, '$1')
    .replace(/\*{2}([^*]+)\*{2}/g, '$1')
    .replace(/\*([^*\n\r]+)\*/g, '$1')
    .replace(/\*/g, '')
    .replace(/_{2}([^_]+)_{2}/g, '$1')
    .replace(/_([^_\n\r]+)_/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^[\s]*[-•+]\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[ \t]+([.,:;?!])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Strips Slam / Poetry prosody stage directions such as [respiration], [pause],
 * [silence 2s], [emphase]...[/emphase], [crescendo], [murmure], [ralentir]
 * into clean text suitable for subtitles or display.
 */
export function stripProsodyMarkersForSubtitles(text: string): string {
  if (!text || typeof text !== 'string') return '';

  return text
    .replace(/\[(?:respiration|souffle|pause(?:\s*\d+s?)?|silence(?:\s*\d+s?)?)\]/gi, ' ')
    .replace(/\[\/?(?:emphase|crescendo|murmure|ralentir|accelerando|fort|doux)\]/gi, '')
    .replace(/<breath\s*\/?>/gi, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .trim();
}

/**
 * Utility to sanitize text before sending to speech synthesis (Gemini TTS or Web Speech API).
 * Converts Slam/Poetry prosody markers into natural rhythmic pauses (never speaking the tag names),
 * strips [bracketed] / {braced} / parenthetical stage directions and Markdown formatting,
 * while preserving natural sentence punctuation for expressive prosody.
 */
export function cleanTextForSpeech(text: string): string {
  if (!text || typeof text !== 'string') return '';

  return text
    // 1. Remove code blocks
    .replace(/```[\s\S]*?```/g, ' ')
    // 2. Keep link label, drop URL
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    // 3. Convert slam/poetry breath & pause tags into natural silence pauses before stripping brackets
    .replace(/\[(?:respiration|souffle)\]/gi, '... ')
    .replace(/\[(?:pause|silence)(?:\s*\d+s?)?\]/gi, '... — ... ')
    // 4. Unwrap emphasis/dynamic tags cleanly without reading their names
    .replace(/\[\/?(?:emphase|crescendo|murmure|ralentir|accelerando|fort|doux)\]/gi, ' ')
    // 5. Remove any remaining bracketed, braced, or fullwidth stage directions (e.g. [Ton: Griot], [ton grave])
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/【[^】]*】/g, ' ')
    // 6. Remove parenthetical stage/vocal directions so words like "(voix grave)" or "(pause)" are never spoken
    .replace(STAGE_DIRECTION_PAREN_REGEX, ' ')
    // 7. Remove URLs
    .replace(/https?:\/\/\S+/g, ' ')
    // 8. Remove markdown formatting and stray bracket symbols
    .replace(/[*#`_~^\[\]<>|\\{}+]/g, ' ')
    // 9. Remove zero-width characters
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    // 10. Clean spacing around punctuation and normalize whitespace
    .replace(/\s+([.,:;?!])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
