/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  getAndroidBlobDownloader,
  readSourceUrlToArrayBuffer,
  triggerSafeDownload,
} from '../utils/audioExport';
import {
  extractQueryTokens,
  normalizeKnowledgeText,
  retrieveKnowledgeContext,
  type RetrievedKnowledgeContextItem,
} from './knowledgeRag';
import { type ProtocoleEtapeTag } from '../types/knowledge';

export interface OfflineDeviceFileResult {
  name: string;
  path: string;
  uri: string;
  relativePath: string;
  folder: string;
  ext: string;
  kind: 'text' | 'audio' | 'video' | 'image' | 'document';
  mimeType: string;
  size: number;
  lastModified: number;
  snippet: string;
  score: number;
  matchSource: 'filesystem' | 'mediastore' | 'saved_output';
}

export interface OfflineLibraryMatch {
  project: string;
  category: 'texts' | 'audios' | 'videos' | 'images';
  name: string;
  snippet: string;
  data: string;
  score: number;
}

export interface LocalDocumentPromptContext {
  title: string;
  path: string;
  source: 'phone_folder' | 'voxart_project';
  content: string;
}

export interface OfflineKemanTrace {
  isOfflineReply: true;
  allFilesGranted: boolean;
  isApkBridge: boolean;
  scannedDeviceFiles: number;
  deviceFiles: OfflineDeviceFileResult[];
  libraryMatches: OfflineLibraryMatch[];
  ragMatches: RetrievedKnowledgeContextItem[];
}

export interface OfflineKemanReply {
  reply: string;
  agentTrace: {
    ragSources?: Array<{
      title: string;
      category: string;
      instrument?: string;
      etape_protocole?: string;
      source?: string;
      score?: number;
    }>;
    toolsInvoked?: string[];
    protocolStep?: string;
  };
  offlineTrace: OfflineKemanTrace;
}

export function hasDeviceSearchSupport(): boolean {
  const bridge = getAndroidBlobDownloader();
  return Boolean(bridge && typeof bridge.searchDeviceFiles === 'function');
}

export function hasPhoneAllFilesAccess(): boolean {
  const bridge = getAndroidBlobDownloader();
  if (!bridge || typeof bridge.hasAllFilesAccess !== 'function') return false;
  try {
    return Boolean(bridge.hasAllFilesAccess());
  } catch {
    return false;
  }
}

export function requestPhoneAllFilesAccess(): boolean {
  const bridge = getAndroidBlobDownloader();
  if (!bridge || typeof bridge.requestAllFilesAccess !== 'function') return false;
  try {
    bridge.requestAllFilesAccess();
    return true;
  } catch {
    return false;
  }
}

export function readPhoneDocumentText(item: OfflineDeviceFileResult): string {
  const bridge = getAndroidBlobDownloader();
  if (!bridge || typeof bridge.readDeviceTextFile !== 'function') return '';
  const target = item.path || item.uri;
  if (!target) return '';
  try {
    return bridge.readDeviceTextFile(target) || '';
  } catch {
    return '';
  }
}

export function openPhoneFile(item: OfflineDeviceFileResult): boolean {
  const bridge = getAndroidBlobDownloader();
  if (!bridge || typeof bridge.openDeviceFile !== 'function') return false;
  const target = item.path || item.uri;
  if (!target) return false;
  try {
    return Boolean(bridge.openDeviceFile(target, item.mimeType || '*/*'));
  } catch {
    return false;
  }
}

function searchPhoneFoldersSync(queryText: string): {
  isApkBridge: boolean;
  allFilesGranted: boolean;
  scannedFiles: number;
  results: OfflineDeviceFileResult[];
} {
  const bridge = getAndroidBlobDownloader();
  if (!bridge || typeof bridge.searchDeviceFiles !== 'function') {
    return {
      isApkBridge: false,
      allFilesGranted: false,
      scannedFiles: 0,
      results: [],
    };
  }
  try {
    const raw = bridge.searchDeviceFiles(queryText);
    const parsed = JSON.parse(raw || '{}');
    const results: OfflineDeviceFileResult[] = Array.isArray(parsed?.results)
      ? parsed.results
      : [];
    return {
      isApkBridge: true,
      allFilesGranted: Boolean(parsed?.allFilesGranted),
      scannedFiles: typeof parsed?.scannedFiles === 'number' ? parsed.scannedFiles : 0,
      results,
    };
  } catch {
    return {
      isApkBridge: true,
      allFilesGranted: hasPhoneAllFilesAccess(),
      scannedFiles: 0,
      results: [],
    };
  }
}

function buildSnippetAroundTokens(raw: string, tokens: string[], maxLen = 220): string {
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const norm = normalizeKnowledgeText(clean);
  let hitPos = -1;
  for (const t of tokens) {
    const idx = norm.indexOf(t);
    if (idx >= 0) {
      hitPos = idx;
      break;
    }
  }
  if (hitPos < 0) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean;
  }
  const start = Math.max(0, hitPos - 65);
  const end = Math.min(clean.length, start + maxLen);
  const slice = clean.slice(start, end);
  return `${start > 0 ? '…' : ''}${slice}${end < clean.length ? '…' : ''}`;
}

export function searchLibraryOffline(
  library: Record<string, any> | undefined,
  queryText: string,
  limit = 6
): OfflineLibraryMatch[] {
  if (!library || typeof library !== 'object') return [];
  const { specificTokens, broadTokens } = extractQueryTokens(queryText);
  const tokens = specificTokens.length > 0 ? specificTokens : broadTokens;
  const fallbackWords = normalizeKnowledgeText(queryText)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
  const activeTokens = tokens.length > 0 ? tokens : fallbackWords;

  const matches: OfflineLibraryMatch[] = [];

  for (const [projectName, projData] of Object.entries(library)) {
    if (!projData || typeof projData !== 'object') continue;
    const normProj = normalizeKnowledgeText(projectName);

    const texts: Array<{ name?: string; content?: string; data?: string }> = Array.isArray(projData.texts)
      ? projData.texts
      : [];
    for (const item of texts) {
      const name = String(item?.name || 'Texte');
      const body = String(item?.content ?? item?.data ?? '');
      const normName = normalizeKnowledgeText(name);
      const normBody = normalizeKnowledgeText(body);
      let score = 0;
      if (activeTokens.length === 0) {
        score = 1;
      } else {
        for (const t of activeTokens) {
          if (normName.includes(t)) score += 3;
          else if (normProj.includes(t)) score += 1.5;
          if (normBody.includes(t)) score += 2.2;
        }
      }
      if (score > 0) {
        matches.push({
          project: projectName,
          category: 'texts',
          name,
          snippet: buildSnippetAroundTokens(body, activeTokens),
          data: body,
          score,
        });
      }
    }

    const categoryConfigs: Array<{
      key: 'audios' | 'videos' | 'images';
      label: string;
    }> = [
      { key: 'audios', label: 'Audio' },
      { key: 'videos', label: 'Vidéo' },
      { key: 'images', label: 'Image' },
    ];
    for (const cfg of categoryConfigs) {
      const arr: Array<{ name?: string; data?: string; prompt?: string }> = Array.isArray(
        projData[cfg.key]
      )
        ? projData[cfg.key]
        : [];
      for (const item of arr) {
        const name = String(item?.name || cfg.label);
        const promptText = typeof item?.prompt === 'string' ? item.prompt : '';
        const normName = normalizeKnowledgeText(name);
        const normPrompt = normalizeKnowledgeText(promptText);
        let score = 0;
        if (activeTokens.length === 0) {
          score = 0.8;
        } else {
          for (const t of activeTokens) {
            if (normName.includes(t)) score += 2.6;
            else if (normProj.includes(t)) score += 1.2;
            if (normPrompt && normPrompt.includes(t)) score += 1.8;
          }
        }
        if (score > 0) {
          matches.push({
            project: projectName,
            category: cfg.key,
            name,
            snippet: promptText ? buildSnippetAroundTokens(promptText, activeTokens) : `${cfg.label} dans « ${projectName} »`,
            data: typeof item?.data === 'string' ? item.data : '',
            score,
          });
        }
      }
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}

const REPORT_READ_STOP_WORDS = new Set([
  'cherche', 'recherche', 'trouve', 'retrouve', 'ouvre', 'ouvrir', 'lis', 'lire', 'lisez',
  'donne', 'fais', 'fait', 'faire', 'redige', 'rapport', 'resume', 'resumer', 'synthese',
  'analyse', 'analyser', 'document', 'documents', 'fichier', 'fichiers', 'dossier', 'dossiers',
  'telephone', 'stockage', 'memoire', 'contenu', 'texte', 'dans', 'mon', 'mes', 'ton', 'sur',
  'avec', 'pour', 'moi', 'svp', 'sil', 'plait', 'complete', 'complet', 'detaille', 'ce', 'cette',
  'qui', 'est', 'sont', 'parle', 'contient', 'intitule', 'nomme', 'appele',
]);

function extractSearchKeywordsFromNaturalQuery(queryText: string): string {
  const norm = normalizeKnowledgeText(queryText);
  const words = norm.split(/[^a-z0-9._-]+/).filter((w) => w.length >= 2 && !REPORT_READ_STOP_WORDS.has(w));
  return words.join(' ').trim() || queryText.trim();
}

export function isNaturalDocumentSearchOrReadQuery(queryText: string): boolean {
  const norm = normalizeKnowledgeText(queryText);
  const hasAction = /\b(cherche|recherche|trouve|retrouve|lis|lire|ouvre|analyse|resume|synthese|rapport|cite|parcours|scanne)\b/i.test(norm);
  const hasTarget = /\b(fichier|fichiers|document|documents|dossier|dossiers|telephone|note|notes|ecrit|ecrits|poeme|poemes|script|scripts|projet|projets|txt|srt|md|json|csv|pdf)\b/i.test(norm);
  const hasExtension = /\.[a-z0-9]{2,4}\b/i.test(norm);
  return (hasAction && hasTarget) || hasExtension || /\b(sur mon telephone|dans mes dossiers|dans le telephone)\b/i.test(norm);
}

export function isNaturalDocumentReportQuery(queryText: string): boolean {
  const norm = normalizeKnowledgeText(queryText);
  return /\b(rapport|resume|synthese|analyse|lis|lire|explique|principaux points|que dit|que contient)\b/i.test(norm);
}

function rankRelevantPassagesFromText(
  rawText: string,
  queryText: string,
  maxPassages = 4
): string[] {
  const cleaned = rawText.replace(/\r/g, '').trim();
  if (!cleaned) return [];

  const blocks = cleaned
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-ZÀ-ÖØ-Þ0-9])/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 12);

  if (blocks.length === 0) {
    return [cleaned.slice(0, 600)];
  }

  const searchTerms = extractSearchKeywordsFromNaturalQuery(queryText)
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  const scored = blocks.map((block, idx) => {
    const normBlock = normalizeKnowledgeText(block);
    let score = idx === 0 ? 0.5 : 0; // slight lead bias for intro/title context
    for (const term of searchTerms) {
      if (normBlock.includes(term)) {
        score += 2.2;
      }
    }
    if (block.length >= 40 && block.length <= 420) {
      score += 0.3;
    }
    return { block, idx, score };
  });

  const top = scored
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx))
    .slice(0, maxPassages)
    .sort((a, b) => a.idx - b.idx)
    .map((item) => (item.block.length > 420 ? `${item.block.slice(0, 420)}…` : item.block));

  return top;
}

function formatStructuredOfflineReport(
  title: string,
  location: string,
  rawBody: string,
  queryText: string
): string {
  const linesCount = rawBody ? rawBody.split(/\r?\n/).length : 0;
  const words = rawBody ? rawBody.trim().split(/\s+/).filter(Boolean) : [];
  const keyPassages = rankRelevantPassagesFromText(rawBody, queryText, 4);

  const reportLines: string[] = [];
  reportLines.push(`📄 **Rapport local RAG — ${title}**`);
  reportLines.push(`• **Emplacement :** \`${location}\``);
  reportLines.push(`• **Volume :** ${words.length} mots · ${linesCount} ligne${linesCount > 1 ? 's' : ''}`);
  if (keyPassages.length > 0) {
    reportLines.push('');
    reportLines.push('**Points & passages extraits :**');
    keyPassages.forEach((passage) => {
      reportLines.push(`- ${passage}`);
    });
  }
  return reportLines.join('\n');
}

export async function gatherLocalDocumentsForOnlineChat(
  queryText: string,
  library?: Record<string, any>,
  previousDeviceFiles?: OfflineDeviceFileResult[]
): Promise<{
  localDocuments: LocalDocumentPromptContext[];
  deviceFiles: OfflineDeviceFileResult[];
  libraryMatches: OfflineLibraryMatch[];
  allFilesGranted: boolean;
  isApkBridge: boolean;
}> {
  const effectiveSearch = extractSearchKeywordsFromNaturalQuery(queryText);
  const phoneSearch = searchPhoneFoldersSync(effectiveSearch);
  let deviceFiles = phoneSearch.results;

  // Fallback to recent previous document if user says "lis-le / fais un rapport dessus"
  if (
    deviceFiles.length === 0 &&
    Array.isArray(previousDeviceFiles) &&
    previousDeviceFiles.length > 0 &&
    /\b(le|la|ce|cet|cette|document|fichier|rapport|dessus)\b/i.test(normalizeKnowledgeText(queryText))
  ) {
    deviceFiles = previousDeviceFiles;
  }

  const libraryMatches = searchLibraryOffline(library, effectiveSearch, 4);
  const localDocuments: LocalDocumentPromptContext[] = [];

  for (const df of deviceFiles) {
    if (localDocuments.length >= 2) break;
    if (df.kind !== 'text') continue;
    const textContent = readPhoneDocumentText(df).trim();
    if (textContent) {
      localDocuments.push({
        title: df.name,
        path: df.relativePath || df.path || df.name,
        source: 'phone_folder',
        content: textContent.slice(0, 12000),
      });
    }
  }

  for (const lm of libraryMatches) {
    if (localDocuments.length >= 4) break;
    if (lm.category !== 'texts' || !lm.data.trim()) continue;
    localDocuments.push({
      title: lm.name,
      path: `Projet VoxArt/${lm.project}`,
      source: 'voxart_project',
      content: lm.data.trim().slice(0, 8000),
    });
  }

  return {
    localDocuments,
    deviceFiles,
    libraryMatches,
    allFilesGranted: phoneSearch.allFilesGranted,
    isApkBridge: phoneSearch.isApkBridge,
  };
}

export async function answerWithOfflineKeman(params: {
  query: string;
  library?: Record<string, any>;
  useKnowledgeBase?: boolean;
  protocolStep?: 'auto' | ProtocoleEtapeTag;
  reason?: 'offline' | 'network_fallback';
  previousDeviceFiles?: OfflineDeviceFileResult[];
}): Promise<OfflineKemanReply> {
  const cleanQuery = params.query.trim();
  const useKb = params.useKnowledgeBase !== false;
  const effectiveSearch = extractSearchKeywordsFromNaturalQuery(cleanQuery);
  const wantsReport = isNaturalDocumentReportQuery(cleanQuery);

  let ragMatches: RetrievedKnowledgeContextItem[] = [];
  if (useKb && cleanQuery) {
    try {
      ragMatches = await retrieveKnowledgeContext(
        cleanQuery,
        undefined,
        4,
        params.protocolStep && params.protocolStep !== 'auto'
          ? { etape_protocole: params.protocolStep }
          : undefined
      );
    } catch {
      ragMatches = [];
    }
  }

  const libraryMatches = searchLibraryOffline(params.library, effectiveSearch, 6);
  const phoneSearch = searchPhoneFoldersSync(effectiveSearch);
  let deviceFiles = phoneSearch.results;

  if (
    deviceFiles.length === 0 &&
    Array.isArray(params.previousDeviceFiles) &&
    params.previousDeviceFiles.length > 0 &&
    wantsReport
  ) {
    deviceFiles = params.previousDeviceFiles;
  }

  const toolsInvoked: string[] = ['KemanLocalRAG'];
  if (libraryMatches.length > 0) toolsInvoked.push('BibliothequeVoxArt');
  if (phoneSearch.isApkBridge) {
    toolsInvoked.push(
      phoneSearch.allFilesGranted ? 'DossiersTelephoneComplet' : 'MediaStoreTelephone'
    );
  }

  const lines: string[] = [];
  const headerPrefix =
    params.reason === 'network_fallback'
      ? '📡 **Chatbot RAG Local (hors-ligne automatique)**'
      : '📡 **Chatbot RAG Local — Mémoire Keman AI & Dossiers du Téléphone**';
  lines.push(headerPrefix);

  // If user asked to read / make a report on a document, synthesize top text document cleanly
  const readableDeviceDocs = deviceFiles.filter((f) => f.kind === 'text');
  const readableLibDocs = libraryMatches.filter((m) => m.category === 'texts' && m.data.trim());

  if (wantsReport && (readableDeviceDocs.length > 0 || readableLibDocs.length > 0)) {
    if (readableDeviceDocs.length > 0) {
      const topDoc = readableDeviceDocs[0];
      const fullBody = readPhoneDocumentText(topDoc) || topDoc.snippet || '';
      if (fullBody) {
        lines.push('');
        lines.push(
          formatStructuredOfflineReport(
            topDoc.name,
            topDoc.relativePath || topDoc.name,
            fullBody,
            cleanQuery
          )
        );
      }
    } else if (readableLibDocs.length > 0) {
      const topLib = readableLibDocs[0];
      lines.push('');
      lines.push(
        formatStructuredOfflineReport(
          topLib.name,
          `Projet VoxArt / ${topLib.project}`,
          topLib.data,
          cleanQuery
        )
      );
    }
  }

  if (ragMatches.length > 0) {
    lines.push('');
    lines.push(`📚 **Mémoire culturelle RidiaLArt (${ragMatches.length} fiche${ragMatches.length > 1 ? 's' : ''}) :**`);
    ragMatches.forEach((item, index) => {
      const bestPassages = rankRelevantPassagesFromText(item.content, cleanQuery, 2);
      const summaryText = bestPassages.join(' ') || item.content.slice(0, 380);
      lines.push(`\n${index + 1}. **${item.title}** *(${item.category})*\n${summaryText}`);
    });
  }

  if (libraryMatches.length > 0 && (!wantsReport || readableDeviceDocs.length > 0)) {
    lines.push('');
    lines.push(`🗂️ **Dans vos projets VoxArt (${libraryMatches.length}) :**`);
    libraryMatches.forEach((m) => {
      const catLabel =
        m.category === 'texts'
          ? 'Texte'
          : m.category === 'audios'
            ? 'Audio'
            : m.category === 'videos'
              ? 'Vidéo'
              : 'Image';
      lines.push(`• **${m.name}** (${catLabel} · projet *${m.project}*)${m.snippet ? ` — ${m.snippet}` : ''}`);
    });
  }

  if (deviceFiles.length > 0) {
    lines.push('');
    lines.push(
      `📱 **Fichiers trouvés sur le téléphone (${deviceFiles.length}) :**`
    );
    deviceFiles.slice(0, 6).forEach((f) => {
      const folderText = f.folder ? `${f.folder}/` : '';
      const snippetPart = f.snippet ? `\n   « ${f.snippet} »` : '';
      lines.push(`• **${f.name}** *(${folderText}${f.name})*${snippetPart}`);
    });
  }

  if (
    ragMatches.length === 0 &&
    libraryMatches.length === 0 &&
    deviceFiles.length === 0
  ) {
    lines.push('');
    lines.push(
      `Aucun résultat trouvé hors-ligne pour « ${cleanQuery || 'votre recherche'} » dans la mémoire locale ni dans les dossiers accessibles.`
    );
    if (phoneSearch.isApkBridge && !phoneSearch.allFilesGranted) {
      lines.push(
        '\n🔐 **Astuce :** touchez **Autoriser tous les dossiers** ci-dessous pour que Keman AI puisse lire vos écrits (`.txt`, `.md`, `.srt`, `.json`…) dans *Documents*, *Téléchargements* et tout votre stockage.'
      );
    } else {
      lines.push(
        '\n💡 **Conseil :** essayez des mots-clés plus courts ou synchronisez la mémoire Keman AI (Paramètres → Options natives Android) quand vous avez internet.'
      );
    }
  } else if (phoneSearch.isApkBridge && !phoneSearch.allFilesGranted) {
    lines.push('');
    lines.push(
      '🔓 **Astuce :** autorisez l’accès à **tous les dossiers** ci-dessous pour lire aussi vos écrits hors dossiers médias (*Documents*, *Téléchargements*…).'
    );
  }

  return {
    reply: lines.join('\n'),
    agentTrace: {
      ragSources: ragMatches.map((r) => ({
        title: r.title,
        category: r.category,
        instrument: r.instrument,
        etape_protocole: r.etape_protocole,
        source: r.source,
        score: r.score,
      })),
      toolsInvoked,
    },
    offlineTrace: {
      isOfflineReply: true,
      allFilesGranted: phoneSearch.allFilesGranted,
      isApkBridge: phoneSearch.isApkBridge,
      scannedDeviceFiles: phoneSearch.scannedFiles,
      deviceFiles,
      libraryMatches,
      ragMatches,
    },
  };
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function sanitizeSafeFileStem(raw: string, fallback: string): string {
  const clean = raw
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return clean || fallback;
}

function parseFolderAndNameFromSaveQuery(queryText: string): {
  wantsSave: boolean;
  targetKind: 'audio' | 'text';
  folderPath: string;
  fileNameStem: string;
} {
  const norm = normalizeKnowledgeText(queryText);
  const hasSaveVerb = /\b(sauvegarde|sauvegarder|enregistre|enregistrer|exporte|exporter|ecris|sauve)\b/i.test(norm);
  const hasLocationOrTarget = /\b(dossier|repertoire|documents|telechargements|telechargement|downloads|musique|music|fichier|audio|texte|poeme|script|reponse|projet)\b/i.test(norm);
  const wantsSave = hasSaveVerb && hasLocationOrTarget;

  const targetKind: 'audio' | 'text' = /\b(audio|voix|son|mp3|wav|m4a)\b/i.test(norm) ? 'audio' : 'text';

  let folderPath = '';
  const folderMatch = queryText.match(
    /\bdans\s+(?:le\s+dossier|le\s+r[ée]pertoire|mon\s+dossier)?\s*[«"']?([A-Za-zÀ-ÿ0-9_./ -]{2,80}?)[»"']?(?=\s+(?:sous\s+le\s+nom|en\s+tant\s+que|avec\s+le\s+nom|et\s+|$)|[,.!?]|$)/i
  );
  if (folderMatch && folderMatch[1]) {
    folderPath = folderMatch[1]
      .trim()
      .replace(/^le dossier\s+/i, '')
      .replace(/^mon dossier\s+/i, '')
      .replace(/\s*\/\s*/g, '/');
  }
  if (!folderPath) {
    if (/\bdocuments\b/i.test(norm)) folderPath = 'Documents/VoxArt';
    else if (/\btelechargements?\b|\bdownloads?\b/i.test(norm)) folderPath = 'Download/VoxArt';
    else if (/\bmusique\b|\bmusic\b/i.test(norm) || targetKind === 'audio') folderPath = 'Music/VoxArt';
    else folderPath = 'Documents/VoxArt';
  }

  let fileNameStem = '';
  const nameMatch = queryText.match(
    /\b(?:sous\s+le\s+nom|nomm[ée]|appel[ée])\s*[«"']?([A-Za-zÀ-ÿ0-9_.-]{2,50})[»"']?/i
  );
  if (nameMatch && nameMatch[1]) {
    fileNameStem = nameMatch[1].trim().replace(/\.[a-z0-9]{2,5}$/i, '');
  }

  return {
    wantsSave,
    targetKind,
    folderPath,
    fileNameStem,
  };
}

export async function tryExecuteChatSaveCommand(params: {
  query: string;
  messages: Array<{
    role: 'user' | 'model';
    content: string;
    offlineTrace?: OfflineKemanTrace;
  }>;
  currentText?: string;
  currentAudioUrl?: string | null;
  library?: Record<string, any>;
  onSaveToLibrary?: (
    project: string,
    category: 'audios' | 'texts' | 'videos',
    name: string,
    data: string
  ) => void;
}): Promise<{
  handled: boolean;
  reply?: string;
  offlineTrace?: OfflineKemanTrace;
}> {
  const parsed = parseFolderAndNameFromSaveQuery(params.query);
  if (!parsed.wantsSave) {
    return { handled: false };
  }

  const bridge = getAndroidBlobDownloader();
  const isApkBridge = Boolean(bridge);
  const allFilesGranted = hasPhoneAllFilesAccess();

  if (parsed.targetKind === 'audio') {
    let audioSourceUrl = params.currentAudioUrl || '';
    let defaultAudioTitle = 'Audio_VoxArt';
    if (!audioSourceUrl && params.library) {
      for (const [proj, data] of Object.entries(params.library)) {
        const audios = Array.isArray(data?.audios) ? data.audios : [];
        if (audios.length > 0) {
          const latest = audios[audios.length - 1];
          if (latest?.data) {
            audioSourceUrl = String(latest.data);
            defaultAudioTitle = String(latest.name || `Audio_${proj}`);
            break;
          }
        }
      }
    }

    if (!audioSourceUrl) {
      return {
        handled: true,
        reply:
          '🔊 Aucun audio actif n’est encore généré ou sélectionné pour être sauvegardé dans ce dossier.\n\nTransférez d’abord un texte vers le **Studio Vocal** pour générer la piste audio, puis demandez-moi de nouveau de la sauvegarder dans votre dossier.',
      };
    }

    try {
      const { buffer, mimeType } = await readSourceUrlToArrayBuffer(audioSourceUrl);
      const ext = mimeType.includes('mpeg') || mimeType.includes('mp3')
        ? '.mp3'
        : mimeType.includes('mp4') || mimeType.includes('aac')
          ? '.m4a'
          : mimeType.includes('ogg')
            ? '.ogg'
            : '.wav';
      const fileStem = sanitizeSafeFileStem(parsed.fileNameStem || defaultAudioTitle, 'Audio_VoxArt');
      const fileName = `${fileStem}${ext}`;

      if (bridge && typeof bridge.saveBase64ToCustomFolder === 'function') {
        const b64 = arrayBufferToBase64(buffer);
        const resRaw = bridge.saveBase64ToCustomFolder(b64, fileName, mimeType, parsed.folderPath);
        const resObj = JSON.parse(resRaw || '{}');
        if (resObj?.ok) {
          const savedFile: OfflineDeviceFileResult = {
            name: fileName,
            path: resObj.path || '',
            uri: resObj.uri || '',
            relativePath: resObj.relativePath || `${parsed.folderPath}/${fileName}`,
            folder: parsed.folderPath,
            ext: ext.replace('.', ''),
            kind: 'audio',
            mimeType,
            size: buffer.byteLength,
            lastModified: Date.now(),
            snippet: '',
            score: 10,
            matchSource: 'saved_output',
          };
          return {
            handled: true,
            reply: `✅ **Audio sauvegardé dans le dossier demandé !**\n• Fichier : **${fileName}**\n• Emplacement : \`${savedFile.relativePath}\``,
            offlineTrace: {
              isOfflineReply: true,
              allFilesGranted,
              isApkBridge,
              scannedDeviceFiles: 0,
              deviceFiles: [savedFile],
              libraryMatches: [],
              ragMatches: [],
            },
          };
        }
      }

      const blob = new Blob([buffer], { type: mimeType || 'audio/wav' });
      await triggerSafeDownload(blob, fileName);
      return {
        handled: true,
        reply: `✅ **Audio exporté !**\n• Fichier : **${fileName}**\n• Dossier : \`${parsed.folderPath}\``,
      };
    } catch {
      return {
        handled: true,
        reply: '❌ Impossible de lire ou d’écrire la piste audio dans ce dossier.',
      };
    }
  }

  // Target kind === 'text'
  let textToSave = '';
  let suggestedName = parsed.fileNameStem || '';

  const lastModelMsg = [...params.messages].reverse().find((m) => m.role === 'model');
  if (lastModelMsg) {
    const codeMatch = lastModelMsg.content.match(/```(?:[a-zA-Z0-9_-]*)\n([\s\S]*?)```/);
    if (codeMatch && codeMatch[1].trim()) {
      textToSave = codeMatch[1].trim();
    } else if (!lastModelMsg.content.startsWith('📡 **Chatbot RAG Local')) {
      textToSave = lastModelMsg.content.trim();
    } else if (lastModelMsg.offlineTrace?.deviceFiles?.length) {
      const df = lastModelMsg.offlineTrace.deviceFiles.find((f) => f.kind === 'text');
      if (df) {
        textToSave = readPhoneDocumentText(df).trim() || lastModelMsg.content.trim();
        if (!suggestedName) suggestedName = df.name.replace(/\.[^.]+$/, '');
      }
    } else {
      textToSave = lastModelMsg.content.trim();
    }
  }

  if (!textToSave && params.currentText?.trim()) {
    textToSave = params.currentText.trim();
  }

  if (!textToSave) {
    return {
      handled: true,
      reply:
        '📝 Il n’y a aucun texte ou réponse récente à sauvegarder pour le moment. Rédigez ou générez un texte d’abord, puis redemandez-moi de l’enregistrer dans le dossier souhaité.',
    };
  }

  const firstWords = textToSave.split(/\s+/).slice(0, 4).join('_');
  const fileStem = sanitizeSafeFileStem(suggestedName || firstWords, 'Keman_Note');
  const fileName = `${fileStem}.txt`;

  if (params.onSaveToLibrary) {
    const targetProject = (params.library && Object.keys(params.library)[0]) || 'Projet_Principal';
    params.onSaveToLibrary(targetProject, 'texts', fileStem, textToSave);
  }

  if (bridge && typeof bridge.saveTextToCustomFolder === 'function') {
    try {
      const resRaw = bridge.saveTextToCustomFolder(textToSave, fileName, parsed.folderPath);
      const resObj = JSON.parse(resRaw || '{}');
      if (resObj?.ok) {
        const savedFile: OfflineDeviceFileResult = {
          name: fileName,
          path: resObj.path || '',
          uri: resObj.uri || '',
          relativePath: resObj.relativePath || `${parsed.folderPath}/${fileName}`,
          folder: parsed.folderPath,
          ext: 'txt',
          kind: 'text',
          mimeType: 'text/plain',
          size: textToSave.length,
          lastModified: Date.now(),
          snippet: textToSave.slice(0, 180),
          score: 10,
          matchSource: 'saved_output',
        };
        return {
          handled: true,
          reply: `✅ **Texte sauvegardé dans le dossier demandé !**\n• Fichier : **${fileName}**\n• Emplacement : \`${savedFile.relativePath}\`\n• Copie ajoutée aussi dans votre Bibliothèque VoxArt.`,
          offlineTrace: {
            isOfflineReply: true,
            allFilesGranted,
            isApkBridge,
            scannedDeviceFiles: 0,
            deviceFiles: [savedFile],
            libraryMatches: [],
            ragMatches: [],
          },
        };
      }
    } catch {
      // fall through to browser download
    }
  }

  const blob = new Blob([textToSave], { type: 'text/plain; charset=utf-8' });
  await triggerSafeDownload(blob, fileName);

  return {
    handled: true,
    reply: `✅ **Texte sauvegardé !**\n• Fichier : **${fileName}**\n• Dossier visé : \`${parsed.folderPath}\`\n• Copie enregistrée également dans votre Bibliothèque VoxArt.`,
  };
}
