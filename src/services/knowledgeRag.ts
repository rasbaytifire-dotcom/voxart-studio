/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  startAfter,
  where,
  type DocumentData,
  type Query,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db, ensureAuth, isCloudOnline } from '../firebase';
import { cosineSimilarity } from '../utils/vector';
import { authFetch, safeJsonResponse } from './apiAuth';
import {
  inferKnowledgeMetadataHeuristic,
  type KemanInstrumentTag,
  type KnowledgeMediaType,
  type KnowledgeSourceTag,
  type ProtocoleEtapeTag,
} from '../types/knowledge';

export interface KnowledgeContextChunk {
  id: string;
  title: string;
  category: string;
  instrument: KemanInstrumentTag;
  etape_protocole: ProtocoleEtapeTag;
  statut_validation: 'valide' | 'archive';
  source: KnowledgeSourceTag | string;
  mediaType: KnowledgeMediaType;
  content: string;
  originalContent?: string;
  reviewNote?: string;
  referenceImage?: string;
  referenceAudio?: string;
  referenceVideoUrl?: string;
  embedding?: number[];
}

export interface SearchableKnowledgeChunk {
  id: string;
  title: string;
  category: string;
  instrument?: string;
  etape_protocole?: string;
  source?: string;
  mediaType?: string;
  content: string;
  referenceImage?: string;
  referenceAudio?: string;
  referenceVideoUrl?: string;
  embedding?: number[];
}

export interface RankedKnowledgeMatch<T extends SearchableKnowledgeChunk = KnowledgeContextChunk> {
  chunk: T;
  semanticScore: number;
  keywordScore: number;
  combinedScore: number;
  matchedTerms: string[];
  specificHits: number;
}

export interface RetrievedKnowledgeContextItem {
  id: string;
  title: string;
  category: string;
  instrument: KemanInstrumentTag;
  etape_protocole: ProtocoleEtapeTag;
  source: string;
  mediaType: KnowledgeMediaType;
  content: string;
  score: number;
  referenceImage?: string;
  referenceAudio?: string;
  referenceVideoUrl?: string;
}

interface CachedKnowledgeState {
  chunks: KnowledgeContextChunk[];
  fetchedAt: number;
}

const CACHE_TTL_MS = 30_000;
const KEMAN_OFFLINE_DB_NAME = 'voxart_keman_offline_db';
const KEMAN_OFFLINE_STORE = 'knowledge_store';
const KEMAN_OFFLINE_KEY = 'indexed_chunks';
const KEMAN_OFFLINE_META_KEY = 'voxart_keman_offline_meta';

let knowledgeCache: CachedKnowledgeState | null = null;

function openKemanOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible'));
      return;
    }
    const req = indexedDB.open(KEMAN_OFFLINE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const dbRef = req.result;
      if (!dbRef.objectStoreNames.contains(KEMAN_OFFLINE_STORE)) {
        dbRef.createObjectStore(KEMAN_OFFLINE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erreur IndexedDB Keman AI'));
  });
}

async function saveKnowledgeChunksOffline(chunks: KnowledgeContextChunk[]): Promise<number> {
  const savedAt = Date.now();
  try {
    const dbRef = await openKemanOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = dbRef.transaction(KEMAN_OFFLINE_STORE, 'readwrite');
      const store = tx.objectStore(KEMAN_OFFLINE_STORE);
      store.put({ chunks, savedAt }, KEMAN_OFFLINE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    dbRef.close();
  } catch {
    // ignore storage errors
  }
  try {
    localStorage.setItem(
      KEMAN_OFFLINE_META_KEY,
      JSON.stringify({ count: chunks.length, savedAt })
    );
  } catch {
    // ignore quota
  }
  return savedAt;
}

async function loadKnowledgeChunksOffline(): Promise<{
  chunks: KnowledgeContextChunk[];
  savedAt: number | null;
}> {
  try {
    const dbRef = await openKemanOfflineDb();
    const record = await new Promise<{ chunks?: KnowledgeContextChunk[]; savedAt?: number } | null>(
      (resolve, reject) => {
        const tx = dbRef.transaction(KEMAN_OFFLINE_STORE, 'readonly');
        const store = tx.objectStore(KEMAN_OFFLINE_STORE);
        const req = store.get(KEMAN_OFFLINE_KEY);
        req.onsuccess = () => resolve((req.result as any) || null);
        req.onerror = () => reject(req.error);
      }
    );
    dbRef.close();
    if (record && Array.isArray(record.chunks)) {
      return {
        chunks: record.chunks,
        savedAt: typeof record.savedAt === 'number' ? record.savedAt : null,
      };
    }
  } catch {
    // ignore IndexedDB fallback errors
  }
  return { chunks: [], savedAt: null };
}

export function getKemanOfflineMetaQuick(): { count: number; savedAt: number | null } {
  try {
    const raw = localStorage.getItem(KEMAN_OFFLINE_META_KEY);
    if (!raw) return { count: 0, savedAt: null };
    const parsed = JSON.parse(raw);
    return {
      count: typeof parsed?.count === 'number' ? parsed.count : 0,
      savedAt: typeof parsed?.savedAt === 'number' ? parsed.savedAt : null,
    };
  } catch {
    return { count: 0, savedAt: null };
  }
}

export async function getKemanOfflineCacheStats(): Promise<{
  count: number;
  savedAt: number | null;
}> {
  if (knowledgeCache && knowledgeCache.chunks.length > 0) {
    const quick = getKemanOfflineMetaQuick();
    return {
      count: knowledgeCache.chunks.length,
      savedAt: quick.savedAt || knowledgeCache.fetchedAt,
    };
  }
  const offline = await loadKnowledgeChunksOffline();
  if (offline.chunks.length > 0) {
    return { count: offline.chunks.length, savedAt: offline.savedAt };
  }
  return getKemanOfflineMetaQuick();
}

export async function syncKemanOfflineMemory(): Promise<{
  count: number;
  savedAt: number;
}> {
  const chunks = await loadKnowledgeChunks(true);
  const savedAt = await saveKnowledgeChunksOffline(chunks);
  return { count: chunks.length, savedAt };
}

export function invalidateKnowledgeCache(): void {
  knowledgeCache = null;
}

export function normalizeKnowledgeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const FRENCH_STOP_WORDS = new Set([
  'les', 'des', 'une', 'uns', 'du', 'de', 'la', 'le', 'et', 'ou', 'en', 'dans', 'sur', 'sous',
  'par', 'pour', 'avec', 'sans', 'chez', 'vers', 'entre', 'aux', 'qui', 'que', 'quoi', 'dont',
  'quel', 'quels', 'quelle', 'quelles', 'comment', 'pourquoi', 'quand', 'est', 'sont', 'etre',
  'avoir', 'fait', 'faire', 'fais', 'font', 'partie', 'part', 'moi', 'toi', 'lui', 'elle',
  'nous', 'vous', 'eux', 'mon', 'ton', 'son', 'notre', 'votre', 'leur', 'leurs', 'mes', 'tes',
  'ses', 'nos', 'vos', 'cette', 'cet', 'ces', 'ceux', 'celui', 'celle', 'cite', 'citee', 'citer',
  'cites', 'donne', 'donner', 'parle', 'parler', 'explique', 'expliquer', 'liste', 'lister',
  'nomme', 'nommer', 'dis', 'dire', 'peux', 'peut', 'veut', 'veux', 'tout', 'tous', 'toute',
  'toutes', 'plus', 'tres', 'bien', 'aussi', 'comme', 'ici', 'mais', 'car', 'donc', 'alors',
]);

const BROAD_CONTEXT_WORDS = new Set([
  'senegal', 'senegalaise', 'senegalais', 'senegalaises', 'afrique', 'africain', 'africaine',
  'africains', 'africaines', 'reference', 'references', 'culture', 'culturel', 'culturelle',
  'culturels', 'culturelles', 'tradition', 'traditionnel', 'traditionnelle', 'traditionnels',
  'histoire', 'historique', 'historiques', 'art', 'artistique', 'artistiques', 'keman',
  'ridialart', 'exemple', 'exemples', 'info', 'infos', 'information', 'informations', 'fiche',
  'fiches', 'base', 'connaissance', 'grand', 'grands', 'grande', 'grandes', 'celebre', 'celebres',
]);

export function extractQueryTokens(queryText: string): {
  specificTokens: string[];
  broadTokens: string[];
} {
  const normalized = normalizeKnowledgeText(queryText);
  const rawTokens = normalized.split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
  const specificSet = new Set<string>();
  const broadSet = new Set<string>();

  for (const token of rawTokens) {
    if (FRENCH_STOP_WORDS.has(token)) continue;
    if (BROAD_CONTEXT_WORDS.has(token)) {
      broadSet.add(token);
    } else {
      specificSet.add(token);
    }
  }

  return {
    specificTokens: Array.from(specificSet),
    broadTokens: Array.from(broadSet),
  };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenMatchesText(textNorm: string, token: string): { exactWord: boolean; substring: boolean } {
  const base = token.endsWith('s') && token.length > 4 ? token.slice(0, -1) : token;
  const wordRegex = new RegExp(`\\b${escapeRegex(base)}(?:s|x|es)?\\b`, 'i');
  if (wordRegex.test(textNorm)) {
    return { exactWord: true, substring: true };
  }
  if (textNorm.includes(base)) {
    return { exactWord: false, substring: true };
  }
  return { exactWord: false, substring: false };
}

export function isFallbackUniformVector(vec: number[] | undefined): boolean {
  if (!Array.isArray(vec) || vec.length === 0) return true;
  const first = vec[0];
  return vec.every((v) => Math.abs(v - first) < 1e-6);
}

export function scoreKnowledgeChunk<T extends SearchableKnowledgeChunk>(
  chunk: T,
  queryText: string,
  queryEmbedding: number[] | null
): RankedKnowledgeMatch<T> {
  const { specificTokens, broadTokens } = extractQueryTokens(queryText);
  const targetTokens = specificTokens.length > 0 ? specificTokens : broadTokens;

  const titleNorm = normalizeKnowledgeText(chunk.title);
  const catNorm = normalizeKnowledgeText(`${chunk.category} ${chunk.instrument || ''} ${chunk.etape_protocole || ''}`);
  const contentNorm = normalizeKnowledgeText(chunk.content);

  let weightedHits = 0;
  let specificHits = 0;
  const matchedTerms: string[] = [];

  for (const token of specificTokens) {
    const inTitle = tokenMatchesText(titleNorm, token);
    const inCat = tokenMatchesText(catNorm, token);
    const inContent = tokenMatchesText(contentNorm, token);

    if (inTitle.substring || inCat.substring || inContent.substring) {
      specificHits += 1;
      matchedTerms.push(token);
      if (inTitle.exactWord) weightedHits += 3.0;
      else if (inTitle.substring) weightedHits += 2.2;
      if (inCat.exactWord || inCat.substring) weightedHits += 1.6;
      if (inContent.exactWord) weightedHits += 1.8;
      else if (inContent.substring) weightedHits += 1.1;
    }
  }

  for (const token of broadTokens) {
    const inTitle = tokenMatchesText(titleNorm, token);
    const inContent = tokenMatchesText(contentNorm, token);
    if (inTitle.substring || inContent.substring) {
      if (specificTokens.length === 0) {
        matchedTerms.push(token);
      }
      weightedHits += inTitle.substring ? 0.45 : 0.25;
    }
  }

  const maxPossibleSpecific = Math.max(1, targetTokens.length) * 3.0;
  const keywordScore = Math.min(1, weightedHits / maxPossibleSpecific);

  const rawSemantic =
    queryEmbedding && !isFallbackUniformVector(chunk.embedding)
      ? Math.max(0, cosineSimilarity(chunk.embedding!, queryEmbedding))
      : 0;

  let combinedScore = 0;
  if (specificTokens.length > 0) {
    if (specificHits > 0) {
      const coverageRatio = specificHits / specificTokens.length;
      const keywordBoost = 0.22 * coverageRatio + 0.16 * keywordScore;
      combinedScore = Math.min(
        1,
        Math.max(rawSemantic * 0.72 + keywordScore * 0.45, keywordScore * 0.85) + keywordBoost
      );
    } else {
      combinedScore = rawSemantic * 0.58;
    }
  } else {
    combinedScore = Math.max(rawSemantic, keywordScore * 0.85) + keywordScore * 0.1;
  }

  return {
    chunk,
    semanticScore: rawSemantic,
    keywordScore,
    combinedScore,
    matchedTerms,
    specificHits,
  };
}

export function rankKnowledgeChunks<T extends SearchableKnowledgeChunk>(
  chunks: T[],
  queryText: string,
  queryEmbedding: number[] | null,
  topK = 5
): RankedKnowledgeMatch<T>[] {
  const { specificTokens } = extractQueryTokens(queryText);

  const scored = chunks.map((chunk) => scoreKnowledgeChunk(chunk, queryText, queryEmbedding));

  return scored
    .filter((item) => {
      if (specificTokens.length > 0) {
        return item.specificHits > 0 || (item.semanticScore >= 0.76 && item.combinedScore >= 0.44);
      }
      return item.semanticScore >= 0.52 || item.keywordScore >= 0.2;
    })
    .sort((a, b) => {
      if (b.specificHits !== a.specificHits) {
        return b.specificHits - a.specificHits;
      }
      return b.combinedScore - a.combinedScore;
    })
    .slice(0, topK);
}

function hydrateChunkDoc(id: string, data: Record<string, any>): KnowledgeContextChunk | null {
  const content = typeof data.content === 'string' ? data.content.trim() : '';
  if (!content) return null;
  const title = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Sans titre';
  const category = typeof data.category === 'string' && data.category.trim() ? data.category.trim() : 'general';
  const refImg = typeof data.referenceImage === 'string' && data.referenceImage.trim() ? data.referenceImage.trim() : undefined;
  const refAud = typeof data.referenceAudio === 'string' && data.referenceAudio.trim() ? data.referenceAudio.trim() : undefined;
  const refVid = typeof data.referenceVideoUrl === 'string' && data.referenceVideoUrl.trim() ? data.referenceVideoUrl.trim() : undefined;

  const inferred = inferKnowledgeMetadataHeuristic({
    title,
    content,
    category,
    hasImage: Boolean(refImg),
    hasAudio: Boolean(refAud),
    hasVideo: Boolean(refVid),
  });

  return {
    id,
    title,
    category,
    instrument: (typeof data.instrument === 'string' && data.instrument.trim()
      ? data.instrument.trim()
      : inferred.instrument) as KemanInstrumentTag,
    etape_protocole: (typeof data.etape_protocole === 'string' && data.etape_protocole.trim()
      ? data.etape_protocole.trim()
      : inferred.etape_protocole) as ProtocoleEtapeTag,
    statut_validation: data.statut_validation === 'archive' ? 'archive' : 'valide',
    source: typeof data.source === 'string' && data.source.trim() ? data.source.trim() : 'doctrine_ridialart',
    mediaType: (typeof data.mediaType === 'string' && data.mediaType.trim()
      ? data.mediaType.trim()
      : inferred.mediaType) as KnowledgeMediaType,
    content,
    ...(typeof data.originalContent === 'string' && data.originalContent.trim()
      ? { originalContent: data.originalContent.trim() }
      : {}),
    ...(typeof data.reviewNote === 'string' && data.reviewNote.trim()
      ? { reviewNote: data.reviewNote.trim() }
      : {}),
    ...(refImg ? { referenceImage: refImg } : {}),
    ...(refAud ? { referenceAudio: refAud } : {}),
    ...(refVid ? { referenceVideoUrl: refVid } : {}),
    embedding: Array.isArray(data.embedding) ? data.embedding : [],
  };
}

export async function loadKnowledgeChunks(forceRefresh = false): Promise<KnowledgeContextChunk[]> {
  if (!forceRefresh && knowledgeCache && Date.now() - knowledgeCache.fetchedAt < CACHE_TTL_MS) {
    return knowledgeCache.chunks;
  }

  const networkOnline =
    isCloudOnline() && (typeof navigator === 'undefined' || navigator.onLine !== false);

  if (!networkOnline) {
    if (knowledgeCache && knowledgeCache.chunks.length > 0) {
      return knowledgeCache.chunks;
    }
    const offline = await loadKnowledgeChunksOffline();
    if (offline.chunks.length > 0) {
      knowledgeCache = { chunks: offline.chunks, fetchedAt: Date.now() };
      return offline.chunks;
    }
    return [];
  }

  try {
    await ensureAuth();
    const items: KnowledgeContextChunk[] = [];
    let lastDoc: QueryDocumentSnapshot<DocumentData> | null = null;
    const MAX_PAGES = 5;

    for (let page = 0; page < MAX_PAGES; page++) {
      const q: Query<DocumentData> = lastDoc
        ? query(
            collection(db, 'knowledge_chunks'),
            where('status', '==', 'indexed'),
            orderBy(documentId()),
            startAfter(lastDoc),
            limit(100)
          )
        : query(
            collection(db, 'knowledge_chunks'),
            where('status', '==', 'indexed'),
            orderBy(documentId()),
            limit(100)
          );

      const snapshot: QuerySnapshot<DocumentData> = await getDocs(q);
      if (snapshot.empty) break;

      snapshot.forEach((docSnap) => {
        const hydrated = hydrateChunkDoc(docSnap.id, docSnap.data());
        if (hydrated) items.push(hydrated);
      });

      if (snapshot.size < 100) break;
      lastDoc = snapshot.docs[snapshot.docs.length - 1];
    }

    knowledgeCache = {
      chunks: items,
      fetchedAt: Date.now(),
    };
    void saveKnowledgeChunksOffline(items);
    return items;
  } catch (err) {
    console.warn('Knowledge RAG fetch warning:', err);
    if (knowledgeCache && knowledgeCache.chunks.length > 0) {
      return knowledgeCache.chunks;
    }
    const offline = await loadKnowledgeChunksOffline();
    if (offline.chunks.length > 0) {
      knowledgeCache = { chunks: offline.chunks, fetchedAt: Date.now() };
      return offline.chunks;
    }
    return [];
  }
}

export async function findPotentialKnowledgeDuplicates(
  title: string,
  content: string,
  topN = 3
): Promise<Array<{ id: string; title: string; category: string; score: number }>> {
  const chunks = await loadKnowledgeChunks();
  if (chunks.length === 0) return [];
  const combinedQuery = `${title} ${content.slice(0, 600)}`.trim();
  const ranked = rankKnowledgeChunks(chunks, combinedQuery, null, topN);
  return ranked
    .filter((r) => r.combinedScore >= 0.42 || r.specificHits >= 3)
    .map((r) => ({
      id: r.chunk.id,
      title: r.chunk.title,
      category: r.chunk.category,
      score: Math.round(r.combinedScore * 100),
    }));
}

export async function retrieveKnowledgeContext(
  userQuery: string,
  apiKey?: string,
  topK = 3,
  filters?: {
    instrument?: KemanInstrumentTag;
    etape_protocole?: ProtocoleEtapeTag;
  }
): Promise<RetrievedKnowledgeContextItem[]> {
  const trimmed = userQuery.trim();
  if (!trimmed) return [];

  let chunks = await loadKnowledgeChunks();
  if (chunks.length === 0) return [];

  if (filters?.instrument && filters.instrument !== 'aucun') {
    const filtered = chunks.filter((c) => c.instrument === filters.instrument || c.instrument === 'multi');
    if (filtered.length > 0) chunks = filtered;
  }
  if (filters?.etape_protocole && filters.etape_protocole !== 'transversal') {
    const filtered = chunks.filter(
      (c) => c.etape_protocole === filters.etape_protocole || c.etape_protocole === 'transversal'
    );
    if (filtered.length > 0) chunks = filtered;
  }

  let queryEmbedding: number[] | null = null;
  const canCallEmbedApi =
    isCloudOnline() && (typeof navigator === 'undefined' || navigator.onLine !== false);
  const hasRealEmbeddings =
    canCallEmbedApi && chunks.some((c) => !isFallbackUniformVector(c.embedding));

  if (hasRealEmbeddings) {
    try {
      const embedRes = await authFetch(
        '/api/embed',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: trimmed.substring(0, 1500),
            apiKey: apiKey || '',
          }),
        },
        apiKey
      );
      if (embedRes.ok) {
        const embedData = await safeJsonResponse<{ embedding?: number[]; fallback?: boolean }>(
          embedRes,
          'RAG'
        );
        if (!embedData.fallback && Array.isArray(embedData.embedding) && !isFallbackUniformVector(embedData.embedding)) {
          queryEmbedding = embedData.embedding;
        }
      }
    } catch {
      // Fallback cleanly to keyword scoring below
    }
  }

  const relevant = rankKnowledgeChunks(chunks, trimmed, queryEmbedding, topK);

  return relevant.map(({ chunk, combinedScore }) => ({
    id: chunk.id,
    title: chunk.title,
    category: chunk.category,
    instrument: chunk.instrument,
    etape_protocole: chunk.etape_protocole,
    source: chunk.source,
    mediaType: chunk.mediaType,
    content: chunk.content.slice(0, 1800),
    score: Math.round(combinedScore * 100) / 100,
    ...(chunk.referenceImage ? { referenceImage: chunk.referenceImage } : {}),
    ...(chunk.referenceAudio ? { referenceAudio: chunk.referenceAudio } : {}),
    ...(chunk.referenceVideoUrl ? { referenceVideoUrl: chunk.referenceVideoUrl } : {}),
  }));
}
