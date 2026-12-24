/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  getPublicDisplayName,
  handleFirestoreError,
  isAdminUser,
  isVerifiedContributor,
  OperationType,
} from '../firebase';
import { apiAuthStore, authFetch, safeJsonResponse } from './apiAuth';
import { invalidateKnowledgeCache, type KnowledgeContextChunk } from './knowledgeRag';
import { isValidReferenceImageUri } from '../utils/referenceImage';
import { isValidReferenceAudioUri, isValidReferenceVideoUri } from '../utils/referenceMedia';
import {
  inferKnowledgeMetadataHeuristic,
  normalizeEtapeProtocole,
  normalizeInstrumentTag,
  normalizeMediaType,
  normalizeSubmissionStatus,
  sanitizeSlug,
  type KemanInstrumentTag,
  type KnowledgeMediaType,
  type KnowledgeSourceTag,
  type ProtocoleEtapeTag,
  type SubmissionStatusTag,
} from '../types/knowledge';

export interface KnowledgeSubmissionItem {
  id: string;
  title: string;
  category: string;
  instrument: KemanInstrumentTag;
  etape_protocole: ProtocoleEtapeTag;
  source: KnowledgeSourceTag | string;
  mediaType: KnowledgeMediaType;
  content: string;
  originalContent?: string;
  sourceType: 'proposal' | 'correction';
  referenceImage?: string;
  referenceAudio?: string;
  referenceVideoUrl?: string;
  originalQuestion?: string;
  aiReply?: string;
  preliminaryAnalysis?: string;
  duplicateWarning?: string;
  judgeScore?: number;
  authorUid: string;
  authorName: string;
  status: SubmissionStatusTag;
  reviewNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface KemanFeedbackItem {
  id: string;
  rating: 'up' | 'down';
  userPrompt: string;
  modelReply: string;
  correctionNote?: string;
  reviewNote?: string;
  instrument?: KemanInstrumentTag;
  etape_protocole?: ProtocoleEtapeTag;
  authorUid: string;
  authorName: string;
  status: 'new' | 'reviewed' | 'promoted';
  createdAt: string;
  reviewedAt?: string;
}

export function formatFirestoreTimestamp(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') return value;
  if (typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function sanitizeCategory(cat: string): string {
  return sanitizeSlug(cat, 'general', 50);
}

export async function generateEmbeddingSafe(content: string, apiKey?: string): Promise<number[]> {
  const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
  const fallback = new Array(768).fill(0.1);
  if (!effectiveKey) return fallback;
  try {
    const res = await authFetch(
      '/api/embed',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: content.substring(0, 2000),
          apiKey: effectiveKey,
        }),
      },
      effectiveKey
    );
    if (res.ok) {
      const data = await safeJsonResponse<{ embedding?: number[] }>(res, 'embedding');
      if (Array.isArray(data.embedding) && data.embedding.length > 0) {
        return data.embedding;
      }
    }
  } catch {
    // fallback vector
  }
  return fallback;
}

export async function submitKnowledgeProposal(input: {
  title: string;
  category: string;
  instrument?: KemanInstrumentTag;
  etape_protocole?: ProtocoleEtapeTag;
  source?: KnowledgeSourceTag;
  mediaType?: KnowledgeMediaType;
  content: string;
  sourceType?: 'proposal' | 'correction';
  referenceImage?: string;
  referenceAudio?: string;
  referenceVideoUrl?: string;
  originalQuestion?: string;
  aiReply?: string;
  preliminaryAnalysis?: string;
  duplicateWarning?: string;
  judgeScore?: number;
}): Promise<string> {
  const user = auth.currentUser;
  if (!isVerifiedContributor(user)) {
    throw new Error('Connexion Google vérifiée requise pour proposer une fiche à Keman AI.');
  }

  const title = input.title.trim().slice(0, 200);
  const content = input.content.trim().slice(0, 12000);
  if (title.length < 2 || content.length < 10) {
    throw new Error('Veuillez fournir un titre (2+ caractères) et un contenu détaillé (10+ caractères).');
  }

  const validImg = input.referenceImage && isValidReferenceImageUri(input.referenceImage) ? input.referenceImage : undefined;
  const validAud = input.referenceAudio && isValidReferenceAudioUri(input.referenceAudio) ? input.referenceAudio : undefined;
  const validVid = input.referenceVideoUrl && isValidReferenceVideoUri(input.referenceVideoUrl) ? input.referenceVideoUrl.trim() : undefined;

  const inferred = inferKnowledgeMetadataHeuristic({
    title,
    content,
    category: input.category,
    hasImage: Boolean(validImg),
    hasAudio: Boolean(validAud),
    hasVideo: Boolean(validVid),
  });

  const payload: Record<string, unknown> = {
    title,
    category: sanitizeCategory(input.category || inferred.category),
    instrument: normalizeInstrumentTag(input.instrument || inferred.instrument),
    etape_protocole: normalizeEtapeProtocole(input.etape_protocole || inferred.etape_protocole),
    source: sanitizeSlug(input.source || 'contribution_communaute', 'contribution_communaute', 50),
    mediaType: normalizeMediaType(input.mediaType || inferred.mediaType),
    content,
    sourceType: input.sourceType || 'proposal',
    authorUid: user!.uid,
    authorName: getPublicDisplayName(user),
    status: 'en_attente',
    createdAt: serverTimestamp(),
  };

  if (validImg) payload.referenceImage = validImg;
  if (validAud) payload.referenceAudio = validAud;
  if (validVid) payload.referenceVideoUrl = validVid;
  if (input.originalQuestion?.trim()) payload.originalQuestion = input.originalQuestion.trim().slice(0, 1500);
  if (input.aiReply?.trim()) payload.aiReply = input.aiReply.trim().slice(0, 5000);
  if (input.preliminaryAnalysis?.trim()) payload.preliminaryAnalysis = input.preliminaryAnalysis.trim().slice(0, 3000);
  if (input.duplicateWarning?.trim()) payload.duplicateWarning = input.duplicateWarning.trim().slice(0, 500);
  if (typeof input.judgeScore === 'number' && Number.isFinite(input.judgeScore)) {
    payload.judgeScore = Math.max(0, Math.min(100, Math.round(input.judgeScore)));
  }

  const path = 'knowledge_submissions';
  try {
    const docRef = await addDoc(collection(db, path), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function submitKemanFeedback(input: {
  rating: 'up' | 'down';
  userPrompt: string;
  modelReply: string;
  correctionNote?: string;
  instrument?: KemanInstrumentTag;
  etape_protocole?: ProtocoleEtapeTag;
}): Promise<string> {
  const user = auth.currentUser;
  if (!isVerifiedContributor(user)) {
    throw new Error('Connexion Google vérifiée requise pour envoyer un retour.');
  }

  const payload: Record<string, unknown> = {
    rating: input.rating,
    userPrompt: (input.userPrompt || 'Message').trim().slice(0, 2000),
    modelReply: input.modelReply.trim().slice(0, 6000),
    authorUid: user!.uid,
    authorName: getPublicDisplayName(user),
    status: 'new',
    createdAt: serverTimestamp(),
  };

  if (input.correctionNote && input.correctionNote.trim()) {
    payload.correctionNote = input.correctionNote.trim().slice(0, 3000);
  }
  if (input.instrument && input.instrument !== 'aucun') {
    payload.instrument = normalizeInstrumentTag(input.instrument);
  }
  if (input.etape_protocole) {
    payload.etape_protocole = normalizeEtapeProtocole(input.etape_protocole);
  }

  const path = 'keman_feedback';
  try {
    const docRef = await addDoc(collection(db, path), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function fetchSubmissions(): Promise<KnowledgeSubmissionItem[]> {
  const user = auth.currentUser;
  if (!isVerifiedContributor(user)) return [];

  const path = 'knowledge_submissions';
  try {
    const q = isAdminUser(user)
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('authorUid', '==', user!.uid), limit(50));

    const snap = await getDocs(q);
    const items: KnowledgeSubmissionItem[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const title = d.title || 'Sans titre';
      const content = d.content || '';
      const inferred = inferKnowledgeMetadataHeuristic({
        title,
        content,
        category: d.category,
        hasImage: Boolean(d.referenceImage),
        hasAudio: Boolean(d.referenceAudio),
        hasVideo: Boolean(d.referenceVideoUrl),
      });
      items.push({
        id: docSnap.id,
        title,
        category: d.category || inferred.category,
        instrument: normalizeInstrumentTag(d.instrument || inferred.instrument),
        etape_protocole: normalizeEtapeProtocole(d.etape_protocole || inferred.etape_protocole),
        source: d.source || 'contribution_communaute',
        mediaType: normalizeMediaType(d.mediaType || inferred.mediaType),
        content,
        ...(typeof d.originalContent === 'string' ? { originalContent: d.originalContent } : {}),
        sourceType: d.sourceType === 'correction' ? 'correction' : 'proposal',
        referenceImage: typeof d.referenceImage === 'string' ? d.referenceImage : undefined,
        referenceAudio: typeof d.referenceAudio === 'string' ? d.referenceAudio : undefined,
        referenceVideoUrl: typeof d.referenceVideoUrl === 'string' ? d.referenceVideoUrl : undefined,
        originalQuestion: d.originalQuestion,
        aiReply: d.aiReply,
        preliminaryAnalysis: d.preliminaryAnalysis,
        duplicateWarning: d.duplicateWarning,
        judgeScore: typeof d.judgeScore === 'number' ? d.judgeScore : undefined,
        authorUid: d.authorUid || '',
        authorName: d.authorName || 'Contributeur',
        status: normalizeSubmissionStatus(d.status),
        reviewNote: d.reviewNote,
        createdAt: formatFirestoreTimestamp(d.createdAt),
        ...(d.reviewedAt ? { reviewedAt: formatFirestoreTimestamp(d.reviewedAt) } : {}),
      });
    });

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function setSubmissionAnalyzingAdmin(
  submissionId: string,
  updates?: {
    preliminaryAnalysis?: string;
    duplicateWarning?: string;
    judgeScore?: number;
    instrument?: KemanInstrumentTag;
    etape_protocole?: ProtocoleEtapeTag;
    category?: string;
  }
): Promise<void> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Action réservée à l’administrateur.');
  }
  const path = `knowledge_submissions/${submissionId}`;
  const payload: Record<string, unknown> = {
    status: 'en_analyse',
    reviewedAt: serverTimestamp(),
  };
  if (updates?.preliminaryAnalysis?.trim()) {
    payload.preliminaryAnalysis = updates.preliminaryAnalysis.trim().slice(0, 3000);
  }
  if (updates?.duplicateWarning?.trim()) {
    payload.duplicateWarning = updates.duplicateWarning.trim().slice(0, 500);
  }
  if (typeof updates?.judgeScore === 'number' && Number.isFinite(updates.judgeScore)) {
    payload.judgeScore = Math.max(0, Math.min(100, Math.round(updates.judgeScore)));
  }
  if (updates?.instrument) {
    payload.instrument = normalizeInstrumentTag(updates.instrument);
  }
  if (updates?.etape_protocole) {
    payload.etape_protocole = normalizeEtapeProtocole(updates.etape_protocole);
  }
  if (updates?.category) {
    payload.category = sanitizeCategory(updates.category);
  }

  try {
    await updateDoc(doc(db, 'knowledge_submissions', submissionId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function approveSubmissionAdmin(
  submission: KnowledgeSubmissionItem,
  apiKey?: string,
  overrides?: {
    title?: string;
    category?: string;
    instrument?: KemanInstrumentTag;
    etape_protocole?: ProtocoleEtapeTag;
    content?: string;
    reviewNote?: string;
  }
): Promise<string> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Action réservée à l’administrateur.');
  }

  const finalTitle = (overrides?.title ?? submission.title).trim().slice(0, 200);
  const finalCategory = sanitizeCategory(overrides?.category ?? submission.category);
  const finalInstrument = normalizeInstrumentTag(overrides?.instrument ?? submission.instrument);
  const finalEtape = normalizeEtapeProtocole(overrides?.etape_protocole ?? submission.etape_protocole);
  const finalContent = (overrides?.content ?? submission.content).trim().slice(0, 20000);
  const wasEdited =
    finalContent !== submission.content.trim() || finalTitle !== submission.title.trim();

  const finalReviewNote = (
    overrides?.reviewNote?.trim() ||
    (wasEdited
      ? 'Corrigé et validé par l’administrateur dans Keman AI'
      : 'Validé et intégré dans Keman AI')
  ).slice(0, 500);

  const embedding = await generateEmbeddingSafe(finalContent, apiKey);
  const chunkPayload: Record<string, unknown> = {
    title: finalTitle,
    category: finalCategory,
    instrument: finalInstrument,
    etape_protocole: finalEtape,
    statut_validation: 'valide',
    source: 'validation_admin',
    mediaType: submission.mediaType || 'text',
    content: finalContent,
    reviewNote: finalReviewNote,
    embedding,
    status: 'indexed',
    createdAt: serverTimestamp(),
  };

  if (wasEdited) {
    chunkPayload.originalContent = submission.content.trim().slice(0, 20000);
  }
  if (submission.referenceImage && isValidReferenceImageUri(submission.referenceImage)) {
    chunkPayload.referenceImage = submission.referenceImage;
  }
  if (submission.referenceAudio && isValidReferenceAudioUri(submission.referenceAudio)) {
    chunkPayload.referenceAudio = submission.referenceAudio;
  }
  if (submission.referenceVideoUrl && isValidReferenceVideoUri(submission.referenceVideoUrl)) {
    chunkPayload.referenceVideoUrl = submission.referenceVideoUrl.trim();
  }
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(submission.authorUid)) {
    chunkPayload.authorUid = submission.authorUid;
  }
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(submission.id)) {
    chunkPayload.sourceSubmissionId = submission.id;
  }

  let createdChunkId = '';
  try {
    const chunkRef = await addDoc(collection(db, 'knowledge_chunks'), chunkPayload);
    createdChunkId = chunkRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'knowledge_chunks');
    throw error;
  }

  const subUpdate: Record<string, unknown> = {
    status: 'valide',
    reviewedAt: serverTimestamp(),
    reviewNote: finalReviewNote,
    title: finalTitle,
    category: finalCategory,
    instrument: finalInstrument,
    etape_protocole: finalEtape,
    content: finalContent.slice(0, 12000),
  };
  if (wasEdited) {
    subUpdate.originalContent = submission.originalContent || submission.content.trim().slice(0, 12000);
  }

  const subPath = `knowledge_submissions/${submission.id}`;
  try {
    await updateDoc(doc(db, 'knowledge_submissions', submission.id), subUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, subPath);
    throw error;
  }

  invalidateKnowledgeCache();
  return createdChunkId;
}

export async function rejectSubmissionAdmin(submissionId: string, reviewNote: string): Promise<void> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Action réservée à l’administrateur.');
  }
  const cleanNote = (reviewNote || '').trim().slice(0, 500);
  if (cleanNote.length < 3) {
    throw new Error('Un motif court (3+ caractères) est obligatoire pour l’apprentissage.');
  }
  const path = `knowledge_submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'knowledge_submissions', submissionId), {
      status: 'rejete',
      reviewedAt: serverTimestamp(),
      reviewNote: cleanNote,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function deleteSubmissionItem(submissionId: string): Promise<void> {
  const path = `knowledge_submissions/${submissionId}`;
  try {
    await deleteDoc(doc(db, 'knowledge_submissions', submissionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function fetchFeedbackAdmin(): Promise<KemanFeedbackItem[]> {
  if (!isAdminUser(auth.currentUser)) return [];
  const path = 'keman_feedback';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    const items: KemanFeedbackItem[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      items.push({
        id: docSnap.id,
        rating: d.rating === 'down' ? 'down' : 'up',
        userPrompt: d.userPrompt || '',
        modelReply: d.modelReply || '',
        correctionNote: d.correctionNote,
        reviewNote: d.reviewNote,
        instrument: d.instrument ? normalizeInstrumentTag(d.instrument) : undefined,
        etape_protocole: d.etape_protocole ? normalizeEtapeProtocole(d.etape_protocole) : undefined,
        authorUid: d.authorUid || '',
        authorName: d.authorName || 'Contributeur',
        status: d.status || 'new',
        createdAt: formatFirestoreTimestamp(d.createdAt),
        ...(d.reviewedAt ? { reviewedAt: formatFirestoreTimestamp(d.reviewedAt) } : {}),
      });
    });
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function updateFeedbackStatusAdmin(
  feedbackId: string,
  status: 'reviewed' | 'promoted',
  reviewNote?: string
): Promise<void> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Action réservée à l’administrateur.');
  }
  const path = `keman_feedback/${feedbackId}`;
  const payload: Record<string, unknown> = {
    status,
    reviewedAt: serverTimestamp(),
  };
  if (reviewNote && reviewNote.trim()) {
    payload.reviewNote = reviewNote.trim().slice(0, 500);
  }
  try {
    await updateDoc(doc(db, 'keman_feedback', feedbackId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function promoteFeedbackToKnowledgeAdmin(
  feedback: KemanFeedbackItem,
  title: string,
  category: string,
  content: string,
  apiKey?: string
): Promise<string> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Action réservée à l’administrateur.');
  }
  const inferred = inferKnowledgeMetadataHeuristic({
    title,
    content,
    category,
  });
  const embedding = await generateEmbeddingSafe(content, apiKey);
  const chunkPayload: Record<string, unknown> = {
    title: title.trim().slice(0, 200),
    category: sanitizeCategory(category || inferred.category),
    instrument: feedback.instrument || inferred.instrument,
    etape_protocole: feedback.etape_protocole || inferred.etape_protocole,
    statut_validation: 'valide',
    source: 'validation_admin',
    mediaType: 'text',
    content: content.trim().slice(0, 20000),
    originalContent: feedback.modelReply.trim().slice(0, 20000),
    reviewNote: 'Promu depuis un retour utilisateur Keman AI',
    embedding,
    status: 'indexed',
    createdAt: serverTimestamp(),
  };
  if (/^[a-zA-Z0-9_-]{1,128}$/.test(feedback.authorUid)) {
    chunkPayload.authorUid = feedback.authorUid;
  }

  let chunkId = '';
  try {
    const chunkRef = await addDoc(collection(db, 'knowledge_chunks'), chunkPayload);
    chunkId = chunkRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'knowledge_chunks');
    throw error;
  }

  await updateFeedbackStatusAdmin(feedback.id, 'promoted', 'Promu en fiche officielle');
  invalidateKnowledgeCache();
  return chunkId;
}

export interface JsonlTrainingRecord {
  id: string;
  record_type: 'admin_submission_decision' | 'chat_feedback' | 'validated_corpus';
  input: {
    question_or_context?: string;
    proposed_title?: string;
    proposed_content?: string;
    ai_reply?: string;
  };
  metadata: {
    instrument: string;
    etape_protocole: string;
    category: string;
    source: string;
    mediaType: string;
    judgeScore?: number;
  };
  critique_and_correction: {
    preliminaryAnalysis?: string;
    duplicateWarning?: string;
    admin_motif_or_note?: string;
    corrected_content?: string;
  };
  validation: {
    status: string;
    statut_validation: 'valide' | 'rejete' | 'en_analyse' | 'en_attente' | 'reviewed' | 'promoted' | 'new';
    timestamp: string;
  };
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
}

/**
 * Exports clean JSONL dataset capturing (input / critique / correction / validation / motif)
 * ready for LoRA, fine-tuning, or cultural judge model evaluation (CdC Layer 5).
 */
export function buildAdminDatasetJsonl(
  submissions: KnowledgeSubmissionItem[],
  feedbackItems: KemanFeedbackItem[],
  validatedChunks: Array<{
    id: string;
    title: string;
    category: string;
    instrument?: string;
    etape_protocole?: string;
    source?: string;
    mediaType?: string;
    content: string;
    originalContent?: string;
    reviewNote?: string;
    createdAt?: string;
  }> = []
): { jsonl: string; stats: { submissions: number; feedback: number; corpus: number; total: number } } {
  const lines: string[] = [];

  for (const sub of submissions) {
    const rec: JsonlTrainingRecord = {
      id: `sub_${sub.id}`,
      record_type: 'admin_submission_decision',
      input: {
        question_or_context: sub.originalQuestion || sub.title,
        proposed_title: sub.title,
        proposed_content: sub.originalContent || sub.content,
        ...(sub.aiReply ? { ai_reply: sub.aiReply } : {}),
      },
      metadata: {
        instrument: sub.instrument || 'aucun',
        etape_protocole: sub.etape_protocole || 'transversal',
        category: sub.category || 'general',
        source: sub.source || 'contribution_communaute',
        mediaType: sub.mediaType || 'text',
        ...(typeof sub.judgeScore === 'number' ? { judgeScore: sub.judgeScore } : {}),
      },
      critique_and_correction: {
        ...(sub.preliminaryAnalysis ? { preliminaryAnalysis: sub.preliminaryAnalysis } : {}),
        ...(sub.duplicateWarning ? { duplicateWarning: sub.duplicateWarning } : {}),
        ...(sub.reviewNote ? { admin_motif_or_note: sub.reviewNote } : {}),
        ...(sub.originalContent && sub.originalContent !== sub.content ? { corrected_content: sub.content } : {}),
      },
      validation: {
        status: sub.status,
        statut_validation: sub.status,
        timestamp: sub.reviewedAt || sub.createdAt,
      },
      messages: [
        {
          role: 'system',
          content: `Keman AI — RidiaLArt Governance (${sub.instrument}, ${sub.etape_protocole}, ${sub.category})`,
        },
        {
          role: 'user',
          content: sub.originalQuestion || `Évaluer et structurer la fiche "${sub.title}" :\n${sub.originalContent || sub.content}`,
        },
        {
          role: 'assistant',
          content:
            sub.status === 'rejete'
              ? `[REJETÉ — Motif : ${sub.reviewNote || 'Non conforme'}]`
              : sub.content,
        },
      ],
    };
    lines.push(JSON.stringify(rec));
  }

  for (const fb of feedbackItems) {
    const rec: JsonlTrainingRecord = {
      id: `fb_${fb.id}`,
      record_type: 'chat_feedback',
      input: {
        question_or_context: fb.userPrompt,
        ai_reply: fb.modelReply,
      },
      metadata: {
        instrument: fb.instrument || 'aucun',
        etape_protocole: fb.etape_protocole || 'transversal',
        category: 'dialogue',
        source: 'contribution_communaute',
        mediaType: 'text',
      },
      critique_and_correction: {
        ...(fb.correctionNote ? { corrected_content: fb.correctionNote } : {}),
        ...(fb.reviewNote ? { admin_motif_or_note: fb.reviewNote } : {}),
      },
      validation: {
        status: fb.status,
        statut_validation: fb.status,
        timestamp: fb.reviewedAt || fb.createdAt,
      },
      messages: [
        { role: 'system', content: 'Keman AI — Alignement culturel & oralité sénégalaise' },
        { role: 'user', content: fb.userPrompt },
        {
          role: 'assistant',
          content: fb.correctionNote ? `${fb.correctionNote}\n\n(Réponse initiale corrigée)` : fb.modelReply,
        },
      ],
    };
    lines.push(JSON.stringify(rec));
  }

  for (const ch of validatedChunks) {
    const rec: JsonlTrainingRecord = {
      id: `chunk_${ch.id}`,
      record_type: 'validated_corpus',
      input: {
        proposed_title: ch.title,
        proposed_content: ch.originalContent || ch.content,
      },
      metadata: {
        instrument: ch.instrument || 'aucun',
        etape_protocole: ch.etape_protocole || 'transversal',
        category: ch.category || 'general',
        source: ch.source || 'doctrine_ridialart',
        mediaType: ch.mediaType || 'text',
      },
      critique_and_correction: {
        ...(ch.reviewNote ? { admin_motif_or_note: ch.reviewNote } : {}),
        ...(ch.originalContent && ch.originalContent !== ch.content ? { corrected_content: ch.content } : {}),
      },
      validation: {
        status: 'valide',
        statut_validation: 'valide',
        timestamp: ch.createdAt || new Date().toISOString(),
      },
      messages: [
        {
          role: 'system',
          content: `Keman AI — Corpus Validé (${ch.instrument || 'aucun'}, ${ch.etape_protocole || 'transversal'})`,
        },
        { role: 'user', content: `Référence RidiaLArt : ${ch.title}` },
        { role: 'assistant', content: ch.content },
      ],
    };
    lines.push(JSON.stringify(rec));
  }

  return {
    jsonl: lines.join('\n'),
    stats: {
      submissions: submissions.length,
      feedback: feedbackItems.length,
      corpus: validatedChunks.length,
      total: lines.length,
    },
  };
}
