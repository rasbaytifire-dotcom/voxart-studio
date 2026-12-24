/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db, ensureAuth, isCloudOnline } from '../firebase';
import { cosineSimilarity } from '../utils/vector';
import { authFetch, safeJsonResponse } from './apiAuth';

export interface KnowledgeContextChunk {
  id: string;
  title: string;
  category: string;
  content: string;
  referenceImage?: string;
  embedding?: number[];
}

export interface SearchableKnowledgeChunk {
  id: string;
  title: string;
  category: string;
  content: string;
  referenceImage?: string;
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

interface CachedKnowledgeState {
  chunks: KnowledgeContextChunk[];
  fetchedAt: number;
}

const CACHE_TTL_MS = 30_000;
let knowledgeCache: CachedKnowledgeState | null = null;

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
  const catNorm = normalizeKnowledgeText(chunk.category);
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
      // Strong hybrid boost when specific query terms match the document
      const coverageRatio = specificHits / specificTokens.length;
      const keywordBoost = 0.22 * coverageRatio + 0.16 * keywordScore;
      combinedScore = Math.min(
        1,
        Math.max(rawSemantic * 0.72 + keywordScore * 0.45, keywordScore * 0.85) + keywordBoost
      );
    } else {
      // Penalize documents that share none of the specific keywords (prevents broad "Sénégal" false positives)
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
        // Require either a real match on a specific focus term, or a very strong semantic score (>= 0.76 -> combined >= 0.44)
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

async function loadKnowledgeChunks(): Promise<KnowledgeContextChunk[]> {
  if (knowledgeCache && Date.now() - knowledgeCache.fetchedAt < CACHE_TTL_MS) {
    return knowledgeCache.chunks;
  }

  if (!isCloudOnline()) {
    return knowledgeCache?.chunks || [];
  }

  try {
    await ensureAuth();
    const q = query(
      collection(db, 'knowledge_chunks'),
      where('status', '==', 'indexed'),
      limit(100)
    );
    const snapshot = await getDocs(q);
    const items: KnowledgeContextChunk[] = [];

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const content = typeof data.content === 'string' ? data.content.trim() : '';
      if (!content) return;
      items.push({
        id: docSnap.id,
        title: typeof data.title === 'string' && data.title.trim() ? data.title.trim() : 'Sans titre',
        category: typeof data.category === 'string' && data.category.trim() ? data.category.trim() : 'general',
        content,
        ...(typeof data.referenceImage === 'string' && data.referenceImage.trim()
          ? { referenceImage: data.referenceImage.trim() }
          : {}),
        embedding: Array.isArray(data.embedding) ? data.embedding : [],
      });
    });

    knowledgeCache = {
      chunks: items,
      fetchedAt: Date.now(),
    };
    return items;
  } catch (err) {
    console.warn('Knowledge RAG fetch warning:', err);
    return knowledgeCache?.chunks || [];
  }
}

export async function retrieveKnowledgeContext(
  userQuery: string,
  apiKey?: string,
  topK = 3
): Promise<Array<{ title: string; category: string; content: string; referenceImage?: string }>> {
  const trimmed = userQuery.trim();
  if (!trimmed) return [];

  const chunks = await loadKnowledgeChunks();
  if (chunks.length === 0) return [];

  let queryEmbedding: number[] | null = null;
  const hasRealEmbeddings = chunks.some((c) => !isFallbackUniformVector(c.embedding));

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

  return relevant.map(({ chunk }) => ({
    title: chunk.title,
    category: chunk.category,
    content: chunk.content.slice(0, 1800),
    ...(chunk.referenceImage ? { referenceImage: chunk.referenceImage } : {}),
  }));
}
