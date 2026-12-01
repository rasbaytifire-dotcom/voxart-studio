/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ARTIST_PROFILE } from '../data/ridialartPortfolio';

export const ID3_RICH_META_STORAGE_KEY = 'voxart_id3_include_rich_project_metadata';
export const ID3_CUSTOM_BIO_STORAGE_KEY = 'voxart_id3_author_bio';

export interface AudioMetadataOptions {
  title?: string;
  artist?: string;
  album?: string;
  genre?: string;
  tags?: string[] | string;
  comment?: string;
  year?: string;
  authorBio?: string;
  creationDate?: string;
  artworkCategory?: string;
  includeAuthorDetails?: boolean;
}

export interface NormalizedAudioMetadata {
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  lyricist: string;
  genre: string;
  artworkCategory: string;
  tagsList: string[];
  comment: string;
  year: string;
  creationDate: string;
  creationDateDayMonth: string;
  authorBio: string;
  includeRichDetails: boolean;
}

export function getDefaultAuthorBioForId3(): string {
  return `${ARTIST_PROFILE.fullName} (${ARTIST_PROFILE.alias}) — ${ARTIST_PROFILE.atelier} · ${ARTIST_PROFILE.bio}`;
}

export function getAuthorBioForId3(): string {
  if (typeof window === 'undefined') return getDefaultAuthorBioForId3();
  try {
    const saved = localStorage.getItem(ID3_CUSTOM_BIO_STORAGE_KEY);
    if (saved && saved.trim().length > 0) {
      let clean = saved.trim();
      const hasLegacyContent =
        /ridialness/i.test(clean) ||
        /arona\s*mbodj/i.test(clean) ||
        /\(Major de promotion\)/i.test(clean);
      if (hasLegacyContent) {
        clean = clean
          .replace(/\s*·\s*Ridialness/gi, '')
          .replace(/\bRidialness\b/gi, '')
          .replace(/Arona\s+Mbodji?/gi, ARTIST_PROFILE.fullName)
          .replace(/\(Major de promotion\)/gi, '(Major de promotion 2026)')
          .replace(/\s{2,}/g, ' ')
          .trim();
        try {
          localStorage.setItem(ID3_CUSTOM_BIO_STORAGE_KEY, clean);
        } catch {
          // ignore storage limits
        }
      }
      return clean || getDefaultAuthorBioForId3();
    }
  } catch {
    // ignore storage limits
  }
  return getDefaultAuthorBioForId3();
}

export function setAuthorBioForId3(bio: string): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = bio.trim();
    if (clean) {
      localStorage.setItem(ID3_CUSTOM_BIO_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(ID3_CUSTOM_BIO_STORAGE_KEY);
    }
  } catch {
    // ignore storage limits
  }
}

export function getIncludeRichProjectId3Preference(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = localStorage.getItem(ID3_RICH_META_STORAGE_KEY);
    if (raw === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setIncludeRichProjectId3Preference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(ID3_RICH_META_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage limits
  }
}

const AUDIO_EXT_REGEX = /\.(wav|mp3|ogg|webm|m4a|aac|bin|mp4)$/i;

export function deriveReadableTitleFromFilename(rawName: string): string {
  const cleaned = (rawName || '')
    .trim()
    .replace(AUDIO_EXT_REGEX, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'VoxArt Audio';
}

export function normalizeTagsList(tags?: string[] | string): string[] {
  const rawList = Array.isArray(tags)
    ? tags
    : typeof tags === 'string'
      ? tags.split(/[,;#]+/)
      : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawList) {
    const clean = (raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function inferGenreFromFilename(name: string): string {
  const lower = (name || '').toLowerCase();
  if (lower.includes('slam') || lower.includes('poeme') || lower.includes('poème')) {
    return 'Slam & Poésie';
  }
  if (
    lower.includes('rythme') ||
    lower.includes('djembe') ||
    lower.includes('kora') ||
    lower.includes('balafon') ||
    lower.includes('afro')
  ) {
    return 'Rythme Africain';
  }
  if (lower.includes('doublage') || lower.includes('dub')) {
    return 'Doublage Studio';
  }
  return 'Voix Off & Studio';
}

function resolveCreationDateParts(rawDate?: string, fallbackYear?: string): {
  isoDate: string;
  year: string;
  ddmm: string;
  displayFr: string;
} {
  let parsed: Date | null = null;
  if (rawDate && rawDate.trim()) {
    const attempt = new Date(rawDate.trim());
    if (!Number.isNaN(attempt.getTime())) {
      parsed = attempt;
    }
  }
  if (!parsed) {
    parsed = new Date();
  }
  const yyyy = (fallbackYear && /^\d{4}$/.test(fallbackYear.trim()))
    ? fallbackYear.trim()
    : String(parsed.getFullYear());
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  return {
    isoDate: `${yyyy}-${mm}-${dd}`,
    year: yyyy,
    ddmm: `${dd}${mm}`,
    displayFr: `${dd}/${mm}/${yyyy}`,
  };
}

export function resolveAudioMetadata(
  filenameOrTitle: string,
  overrides?: AudioMetadataOptions
): NormalizedAudioMetadata {
  const includeRichDetails =
    typeof overrides?.includeAuthorDetails === 'boolean'
      ? overrides.includeAuthorDetails
      : getIncludeRichProjectId3Preference();

  const title = (overrides?.title || '').trim() || deriveReadableTitleFromFilename(filenameOrTitle);
  const rawArtist = (overrides?.artist || '').trim();
  const artist = includeRichDetails
    ? !rawArtist || rawArtist === 'VoxArt Studio' || rawArtist === 'VoxArt Slam Studio'
      ? `${ARTIST_PROFILE.fullName} · ${ARTIST_PROFILE.atelier}`
      : rawArtist.includes(ARTIST_PROFILE.fullName)
        ? rawArtist
        : `${rawArtist} (${ARTIST_PROFILE.fullName})`
    : rawArtist || 'VoxArt Studio';

  const album = (overrides?.album || '').trim() || 'VoxArt Studio';
  const inferredGenre = (overrides?.genre || '').trim() || inferGenreFromFilename(filenameOrTitle || title);
  const artworkCategory = (overrides?.artworkCategory || '').trim() || inferredGenre;
  const genre = includeRichDetails ? artworkCategory : inferredGenre;
  const dateParts = resolveCreationDateParts(overrides?.creationDate, overrides?.year);
  const authorBio = includeRichDetails
    ? (overrides?.authorBio || '').trim() || getAuthorBioForId3()
    : '';

  const mergedTags = normalizeTagsList([
    'VoxArt',
    genre,
    ...(artworkCategory && artworkCategory !== genre ? [artworkCategory] : []),
    ...(overrides?.album ? [overrides.album] : []),
    ...normalizeTagsList(overrides?.tags),
  ]);

  const tagsSummary = mergedTags.map((t) => `#${t.replace(/\s+/g, '')}`).join(' ');
  const customComment = (overrides?.comment || '').trim();
  const baseComment = customComment
    ? `${customComment}${tagsSummary ? ` · ${tagsSummary}` : ''}`
    : tagsSummary || 'Créé avec VoxArt Studio';

  const comment = includeRichDetails
    ? [
        `Catégorie de l'œuvre : ${artworkCategory}`,
        `Date de création : ${dateParts.displayFr} (${dateParts.isoDate})`,
        `Auteur : ${ARTIST_PROFILE.fullName} (${ARTIST_PROFILE.alias})`,
        `Biographie : ${authorBio}`,
        baseComment,
      ]
        .filter(Boolean)
        .join(' | ')
    : baseComment;

  return {
    title,
    artist,
    album,
    albumArtist: includeRichDetails ? ARTIST_PROFILE.atelier : 'VoxArt Studio',
    lyricist: includeRichDetails ? ARTIST_PROFILE.fullName : 'VoxArt Studio',
    genre,
    artworkCategory,
    tagsList: mergedTags,
    comment,
    year: dateParts.year,
    creationDate: dateParts.isoDate,
    creationDateDayMonth: dateParts.ddmm,
    authorBio,
    includeRichDetails,
  };
}

function encodeUtf16LeWithBom(text: string): Uint8Array {
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xff;
  bytes[1] = 0xfe;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xff;
    bytes[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }
  return bytes;
}

function writeAscii(target: Uint8Array, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    target[offset + i] = str.charCodeAt(i) & 0x7f;
  }
}

function buildId3v23TextFrame(frameId: string, value: string): Uint8Array {
  const encoded = encodeUtf16LeWithBom(value);
  const payloadLen = 1 + encoded.length; // 0x01 UTF-16 BOM encoding flag + string
  const frame = new Uint8Array(10 + payloadLen);

  writeAscii(frame, 0, frameId.slice(0, 4).padEnd(4, ' '));
  frame[4] = (payloadLen >>> 24) & 0xff;
  frame[5] = (payloadLen >>> 16) & 0xff;
  frame[6] = (payloadLen >>> 8) & 0xff;
  frame[7] = payloadLen & 0xff;
  frame[8] = 0x00;
  frame[9] = 0x00;
  frame[10] = 0x01; // UTF-16 with BOM
  frame.set(encoded, 11);

  return frame;
}

function buildId3v23UserTextFrame(description: string, value: string): Uint8Array {
  const descEncoded = encodeUtf16LeWithBom(description);
  const valEncoded = encodeUtf16LeWithBom(value);
  // [encoding=1][desc UTF-16LE w/ BOM][0x00, 0x00 null terminator][value UTF-16LE w/ BOM]
  const payloadLen = 1 + descEncoded.length + 2 + valEncoded.length;
  const frame = new Uint8Array(10 + payloadLen);

  writeAscii(frame, 0, 'TXXX');
  frame[4] = (payloadLen >>> 24) & 0xff;
  frame[5] = (payloadLen >>> 16) & 0xff;
  frame[6] = (payloadLen >>> 8) & 0xff;
  frame[7] = payloadLen & 0xff;
  frame[8] = 0x00;
  frame[9] = 0x00;

  let pos = 10;
  frame[pos++] = 0x01;
  frame.set(descEncoded, pos);
  pos += descEncoded.length;
  frame[pos++] = 0x00;
  frame[pos++] = 0x00;
  frame.set(valEncoded, pos);

  return frame;
}

function buildId3v23CommentFrame(commentText: string): Uint8Array {
  const encodedText = encodeUtf16LeWithBom(commentText);
  // [encoding=1][lang='fra'][empty desc UTF-16LE BOM + null: FF FE 00 00][comment UTF-16LE w/ BOM]
  const payloadLen = 1 + 3 + 4 + encodedText.length;
  const frame = new Uint8Array(10 + payloadLen);

  writeAscii(frame, 0, 'COMM');
  frame[4] = (payloadLen >>> 24) & 0xff;
  frame[5] = (payloadLen >>> 16) & 0xff;
  frame[6] = (payloadLen >>> 8) & 0xff;
  frame[7] = payloadLen & 0xff;
  frame[8] = 0x00;
  frame[9] = 0x00;

  let pos = 10;
  frame[pos++] = 0x01; // UTF-16 with BOM
  writeAscii(frame, pos, 'fra');
  pos += 3;
  // Empty short description (UTF-16LE BOM + null terminator)
  frame[pos++] = 0xff;
  frame[pos++] = 0xfe;
  frame[pos++] = 0x00;
  frame[pos++] = 0x00;
  frame.set(encodedText, pos);

  return frame;
}

function stripLeadingId3v2Header(mp3Bytes: Uint8Array): Uint8Array {
  if (
    mp3Bytes.length >= 10 &&
    mp3Bytes[0] === 0x49 && // I
    mp3Bytes[1] === 0x44 && // D
    mp3Bytes[2] === 0x33 // 3
  ) {
    const flags = mp3Bytes[5];
    const tagBodySize =
      ((mp3Bytes[6] & 0x7f) << 21) |
      ((mp3Bytes[7] & 0x7f) << 14) |
      ((mp3Bytes[8] & 0x7f) << 7) |
      (mp3Bytes[9] & 0x7f);
    const footerSize = (flags & 0x10) !== 0 ? 10 : 0;
    const totalSkip = 10 + tagBodySize + footerSize;
    if (totalSkip > 10 && totalSkip < mp3Bytes.length) {
      return mp3Bytes.subarray(totalSkip);
    }
  }
  return mp3Bytes;
}

/**
 * Embeds standard ID3v2.3 UTF-16 tags (Title, Artist, Album, Genre/Category, Creation Date, Author Biography, Comment/Tags)
 * into raw MPEG audio bytes so Android MediaStore, iOS Files, VLC & CapCut index the track cleanly.
 */
export function embedId3v2TagsInMp3Bytes(
  mp3Bytes: Uint8Array,
  filenameOrTitle: string,
  overrides?: AudioMetadataOptions
): Uint8Array {
  const meta = resolveAudioMetadata(filenameOrTitle, overrides);
  const audioPayload = stripLeadingId3v2Header(mp3Bytes);

  const frames: Uint8Array[] = [
    buildId3v23TextFrame('TIT2', meta.title),
    buildId3v23TextFrame('TPE1', meta.artist),
    buildId3v23TextFrame('TALB', meta.album),
    buildId3v23TextFrame('TCON', meta.genre),
    buildId3v23TextFrame('TYER', meta.year),
  ];

  if (meta.includeRichDetails) {
    frames.push(
      buildId3v23TextFrame('TPE2', meta.albumArtist),
      buildId3v23TextFrame('TEXT', meta.lyricist),
      buildId3v23TextFrame('TIT1', meta.artworkCategory),
      buildId3v23TextFrame('TDAT', meta.creationDateDayMonth),
      buildId3v23UserTextFrame('ARTWORK_CATEGORY', meta.artworkCategory),
      buildId3v23UserTextFrame('CREATION_DATE', meta.creationDate),
      buildId3v23UserTextFrame('AUTHOR_BIO', meta.authorBio)
    );
  }

  frames.push(buildId3v23CommentFrame(meta.comment));

  const framesSize = frames.reduce((sum, f) => sum + f.length, 0);
  const header = new Uint8Array(10);
  writeAscii(header, 0, 'ID3');
  header[3] = 0x03; // ID3v2.3
  header[4] = 0x00;
  header[5] = 0x00;
  // Synchsafe 28-bit size
  header[6] = (framesSize >>> 21) & 0x7f;
  header[7] = (framesSize >>> 14) & 0x7f;
  header[8] = (framesSize >>> 7) & 0x7f;
  header[9] = framesSize & 0x7f;

  const out = new Uint8Array(10 + framesSize + audioPayload.length);
  out.set(header, 0);
  let offset = 10;
  for (const frame of frames) {
    out.set(frame, offset);
    offset += frame.length;
  }
  out.set(audioPayload, offset);
  return out;
}

function buildRiffInfoSubchunk(chunkId: string, value: string): Uint8Array {
  const textBytes = new TextEncoder().encode(value);
  const payloadLen = textBytes.length + 1; // null-terminated C string
  const pad = payloadLen % 2 === 1 ? 1 : 0;
  const out = new Uint8Array(8 + payloadLen + pad);

  writeAscii(out, 0, chunkId.slice(0, 4).padEnd(4, ' '));
  const view = new DataView(out.buffer);
  view.setUint32(4, payloadLen, true);
  out.set(textBytes, 8);
  out[8 + textBytes.length] = 0x00;
  return out;
}

function stripTrailingRiffInfoList(wavBytes: Uint8Array): Uint8Array {
  if (wavBytes.length < 12) return wavBytes;
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  let pos = 12;
  const keptSlices: Uint8Array[] = [wavBytes.subarray(0, 12)];

  while (pos + 8 <= wavBytes.length) {
    const id = String.fromCharCode(
      wavBytes[pos],
      wavBytes[pos + 1],
      wavBytes[pos + 2],
      wavBytes[pos + 3]
    );
    const size = view.getUint32(pos + 4, true);
    const padded = size + (size % 2);
    const nextPos = Math.min(wavBytes.length, pos + 8 + padded);

    const isInfoList =
      id === 'LIST' &&
      pos + 12 <= wavBytes.length &&
      wavBytes[pos + 8] === 0x49 &&
      wavBytes[pos + 9] === 0x4e &&
      wavBytes[pos + 10] === 0x46 &&
      wavBytes[pos + 11] === 0x4f;

    if (!isInfoList) {
      keptSlices.push(wavBytes.subarray(pos, nextPos));
    }
    if (nextPos <= pos) break;
    pos = nextPos;
  }

  if (keptSlices.length === 1 && pos === 12) return wavBytes;

  const totalLen = keptSlices.reduce((acc, s) => acc + s.length, 0);
  const rebuilt = new Uint8Array(totalLen);
  let writePos = 0;
  for (const slice of keptSlices) {
    rebuilt.set(slice, writePos);
    writePos += slice.length;
  }
  return rebuilt;
}

/**
 * Appends standard RIFF `LIST INFO` metadata (INAM, IART, IPRD, IGNR, ICMT, ICRD, ISFT)
 * to a RIFF/WAVE byte stream without touching audio PCM samples.
 */
export function embedRiffInfoInWavBytes(
  wavBytes: Uint8Array,
  filenameOrTitle: string,
  overrides?: AudioMetadataOptions
): Uint8Array {
  if (
    wavBytes.length < 12 ||
    wavBytes[0] !== 0x52 || // R
    wavBytes[1] !== 0x49 || // I
    wavBytes[2] !== 0x46 || // F
    wavBytes[3] !== 0x46 || // F
    wavBytes[8] !== 0x57 || // W
    wavBytes[9] !== 0x41 || // A
    wavBytes[10] !== 0x56 || // V
    wavBytes[11] !== 0x45 // E
  ) {
    return wavBytes;
  }

  const meta = resolveAudioMetadata(filenameOrTitle, overrides);
  const baseWav = stripTrailingRiffInfoList(wavBytes);

  const subchunks: Uint8Array[] = [
    buildRiffInfoSubchunk('INAM', meta.title),
    buildRiffInfoSubchunk('IART', meta.artist),
    buildRiffInfoSubchunk('IPRD', meta.album),
    buildRiffInfoSubchunk('IGNR', meta.genre),
    buildRiffInfoSubchunk('ICMT', meta.comment),
    buildRiffInfoSubchunk('ICRD', meta.includeRichDetails ? meta.creationDate : meta.year),
    buildRiffInfoSubchunk('ISFT', 'VoxArt Studio'),
  ];

  const subchunksSize = subchunks.reduce((sum, c) => sum + c.length, 0);
  const listBodySize = 4 + subchunksSize; // 'INFO' + subchunks
  const listChunk = new Uint8Array(8 + listBodySize);
  writeAscii(listChunk, 0, 'LIST');
  new DataView(listChunk.buffer).setUint32(4, listBodySize, true);
  writeAscii(listChunk, 8, 'INFO');

  let pos = 12;
  for (const sub of subchunks) {
    listChunk.set(sub, pos);
    pos += sub.length;
  }

  const out = new Uint8Array(baseWav.length + listChunk.length);
  out.set(baseWav, 0);
  out.set(listChunk, baseWav.length);
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}

export async function embedAudioMetadataInBlob(
  blob: Blob,
  filename: string,
  overrides?: AudioMetadataOptions
): Promise<Blob> {
  const lower = (filename || '').toLowerCase();
  const mime = (blob.type || '').toLowerCase();

  if (lower.endsWith('.mp3') || mime.includes('mpeg')) {
    try {
      const ab = await blob.arrayBuffer();
      const tagged = embedId3v2TagsInMp3Bytes(new Uint8Array(ab), filename, overrides);
      return new Blob([tagged as BlobPart], { type: 'audio/mpeg' });
    } catch {
      return blob;
    }
  }

  if (lower.endsWith('.wav') || mime.includes('wav')) {
    try {
      const ab = await blob.arrayBuffer();
      const tagged = embedRiffInfoInWavBytes(new Uint8Array(ab), filename, overrides);
      return new Blob([tagged as BlobPart], { type: 'audio/wav' });
    } catch {
      return blob;
    }
  }

  return blob;
}
