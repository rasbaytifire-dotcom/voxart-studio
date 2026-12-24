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
import { invalidateKnowledgeCache } from './knowledgeRag';
import { isValidReferenceImageUri } from '../utils/referenceImage';

export interface KnowledgeSubmissionItem {
  id: string;
  title: string;
  category: string;
  content: string;
  sourceType: 'proposal' | 'correction';
  referenceImage?: string;
  originalQuestion?: string;
  aiReply?: string;
  authorUid: string;
  authorName: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote?: string;
  createdAt: string;
}

export interface KemanFeedbackItem {
  id: string;
  rating: 'up' | 'down';
  userPrompt: string;
  modelReply: string;
  correctionNote?: string;
  authorUid: string;
  authorName: string;
  status: 'new' | 'reviewed' | 'promoted';
  createdAt: string;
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
  const clean = cat.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return clean.slice(0, 50) || 'general';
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
  content: string;
  sourceType?: 'proposal' | 'correction';
  referenceImage?: string;
  originalQuestion?: string;
  aiReply?: string;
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

  const payload: Record<string, unknown> = {
    title,
    category: sanitizeCategory(input.category),
    content,
    sourceType: input.sourceType || 'proposal',
    authorUid: user!.uid,
    authorName: getPublicDisplayName(user),
    status: 'pending',
    createdAt: serverTimestamp(),
  };

  if (input.referenceImage && isValidReferenceImageUri(input.referenceImage)) {
    payload.referenceImage = input.referenceImage;
  }
  if (input.originalQuestion && input.originalQuestion.trim()) {
    payload.originalQuestion = input.originalQuestion.trim().slice(0, 1500);
  }
  if (input.aiReply && input.aiReply.trim()) {
    payload.aiReply = input.aiReply.trim().slice(0, 5000);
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
      items.push({
        id: docSnap.id,
        title: d.title || 'Sans titre',
        category: d.category || 'general',
        content: d.content || '',
        sourceType: d.sourceType === 'correction' ? 'correction' : 'proposal',
        referenceImage: typeof d.referenceImage === 'string' ? d.referenceImage : undefined,
        originalQuestion: d.originalQuestion,
        aiReply: d.aiReply,
        authorUid: d.authorUid || '',
        authorName: d.authorName || 'Contributeur',
        status: d.status || 'pending',
        reviewNote: d.reviewNote,
        createdAt: formatFirestoreTimestamp(d.createdAt),
      });
    });

    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function approveSubmissionAdmin(
  submission: KnowledgeSubmissionItem,
  apiKey?: string
): Promise<string> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Action réservée à l’administrateur.');
  }

  const embedding = await generateEmbeddingSafe(submission.content, apiKey);
  const chunkPayload: Record<string, unknown> = {
    title: submission.title.trim().slice(0, 200),
    category: sanitizeCategory(submission.category),
    content: submission.content.trim().slice(0, 20000),
    embedding,
    status: 'indexed',
    createdAt: serverTimestamp(),
  };

  if (submission.referenceImage && isValidReferenceImageUri(submission.referenceImage)) {
    chunkPayload.referenceImage = submission.referenceImage;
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

  const subPath = `knowledge_submissions/${submission.id}`;
  try {
    await updateDoc(doc(db, 'knowledge_submissions', submission.id), {
      status: 'approved',
      reviewedAt: serverTimestamp(),
      reviewNote: 'Validé et intégré dans Keman AI',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, subPath);
    throw error;
  }

  invalidateKnowledgeCache();
  return createdChunkId;
}

export async function rejectSubmissionAdmin(submissionId: string, reviewNote?: string): Promise<void> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Action réservée à l’administrateur.');
  }
  const path = `knowledge_submissions/${submissionId}`;
  try {
    await updateDoc(doc(db, 'knowledge_submissions', submissionId), {
      status: 'rejected',
      reviewedAt: serverTimestamp(),
      reviewNote: (reviewNote || 'Non retenu pour la base officielle').slice(0, 500),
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
        authorUid: d.authorUid || '',
        authorName: d.authorName || 'Contributeur',
        status: d.status || 'new',
        createdAt: formatFirestoreTimestamp(d.createdAt),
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
  status: 'reviewed' | 'promoted'
): Promise<void> {
  if (!isAdminUser(auth.currentUser)) {
    throw new Error('Action réservée à l’administrateur.');
  }
  const path = `keman_feedback/${feedbackId}`;
  try {
    await updateDoc(doc(db, 'keman_feedback', feedbackId), {
      status,
      reviewedAt: serverTimestamp(),
    });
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
  const embedding = await generateEmbeddingSafe(content, apiKey);
  const chunkPayload: Record<string, unknown> = {
    title: title.trim().slice(0, 200),
    category: sanitizeCategory(category),
    content: content.trim().slice(0, 20000),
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

  await updateFeedbackStatusAdmin(feedback.id, 'promoted');
  invalidateKnowledgeCache();
  return chunkId;
}
