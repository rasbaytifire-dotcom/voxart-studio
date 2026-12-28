/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  BookOpen, Upload, Download, Trash2, RefreshCw, Sparkles, FileText, 
  CheckCircle2, AlertCircle, Search, Database, Cpu, Layers,
  ShieldCheck, LogIn, LogOut, Check, X, ThumbsUp, ThumbsDown, Clock, Image as ImageIcon,
  Eye, Copy, Edit3, Save, Music, Film, Scale, FileJson
} from 'lucide-react';
import { db, ensureAuth, isCloudOnline, useFirebaseAuth } from '../firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, limit, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { apiAuthStore, authFetch, safeJsonResponse } from '../services/apiAuth';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  extractQueryTokens,
  findPotentialKnowledgeDuplicates,
  invalidateKnowledgeCache,
  isFallbackUniformVector,
  rankKnowledgeChunks,
} from '../services/knowledgeRag';
import { KEMAN_SEAL_ANIMATED_GIF_URL } from '../utils/kemanSeal';
import { KemanSealIntroModal } from './KemanSealIntroModal';
import { compressReferenceImageFile, isValidReferenceImageUri } from '../utils/referenceImage';
import {
  compressReferenceAudioFile,
  isValidReferenceAudioUri,
  isValidReferenceVideoUri,
} from '../utils/referenceMedia';
import {
  approveSubmissionAdmin,
  buildAdminDatasetJsonl,
  deleteSubmissionItem,
  fetchFeedbackAdmin,
  fetchSubmissions,
  formatFirestoreTimestamp,
  promoteFeedbackToKnowledgeAdmin,
  rejectSubmissionAdmin,
  setSubmissionAnalyzingAdmin,
  submitKnowledgeProposal,
  updateFeedbackStatusAdmin,
  type KemanFeedbackItem,
  type KnowledgeSubmissionItem,
} from '../services/kemanModeration';
import {
  getEtapeLabel,
  getInstrumentLabel,
  getSourceLabel,
  inferKnowledgeMetadataHeuristic,
  INSTRUMENT_OPTIONS,
  normalizeEtapeProtocole,
  normalizeInstrumentTag,
  normalizeMediaType,
  PROTOCOLE_ETAPE_OPTIONS,
  SUBMISSION_STATUS_LABELS,
  type KemanInstrumentTag,
  type KnowledgeMediaType,
  type ProtocoleEtapeTag,
  type SubmissionStatusTag,
} from '../types/knowledge';
import { KEMAN_STARTER_KNOWLEDGE_PACK } from '../data/kemanStarterPack.ts';
import { AXES_FONDATEURS_COMPREHENSIVE } from '../data/knowledge/axesFondateurs.ts';
import { ORGANOLOGIE_APPROFONDIE } from '../data/knowledge/organologieApprofondie.ts';
import { CORPUS_VESTIMENTAIRE_COMPREHENSIVE } from '../data/knowledge/corpusVestimentaire.ts';
import { MATRICE_BOGOLAN_COMPREHENSIVE } from '../data/knowledge/matriceBogolan.ts';
import { RITUEL_ATTAYA_COMPREHENSIVE } from '../data/knowledge/rituelAttaya.ts';
import { CONTES_AFROFUTURISTES_COMPREHENSIVE } from '../data/knowledge/contesAfrofuturistes.ts';

interface KnowledgeChunkItem {
  id: string;
  title: string;
  category: string;
  instrument: KemanInstrumentTag;
  etape_protocole: ProtocoleEtapeTag;
  statut_validation?: 'valide' | 'archive';
  source?: string;
  mediaType?: KnowledgeMediaType;
  content: string;
  originalContent?: string;
  reviewNote?: string;
  referenceImage?: string;
  referenceAudio?: string;
  referenceVideoUrl?: string;
  embedding: number[];
  createdAt?: string;
  status: 'indexed' | 'pending' | 'error';
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    if (!item?.id || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

interface KnowledgeBaseManagerProps {
  apiKey: string;
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const KnowledgeBaseManager: React.FC<KnowledgeBaseManagerProps> = ({ apiKey, addToast }) => {
  const [chunks, setChunks] = useState<KnowledgeChunkItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [docTitle, setDocTitle] = useState<string>('');
  const [docCategory, setDocCategory] = useState<string>('organologie');
  const [docInstrument, setDocInstrument] = useState<KemanInstrumentTag>('aucun');
  const [docEtape, setDocEtape] = useState<ProtocoleEtapeTag>('transversal');
  const [docContent, setDocContent] = useState<string>('');
  const [docReferenceImage, setDocReferenceImage] = useState<string | null>(null);
  const [docReferenceAudio, setDocReferenceAudio] = useState<string | null>(null);
  const [docReferenceVideoUrl, setDocReferenceVideoUrl] = useState<string>('');
  const [isAnalyzingImage, setIsAnalyzingImage] = useState<boolean>(false);
  const [isCompressingAudio, setIsCompressingAudio] = useState<boolean>(false);
  const [isPreAnalyzing, setIsPreAnalyzing] = useState<boolean>(false);
  const [preAnalysisResult, setPreAnalysisResult] = useState<{
    summary: string;
    conflictWarning: string;
    duplicateWarning: string;
    judgeScore?: number;
    judgeVerdict?: string;
    suggestions: string[];
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);
  const [readingChunk, setReadingChunk] = useState<KnowledgeChunkItem | null>(null);
  const [isEditingChunk, setIsEditingChunk] = useState<boolean>(false);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editCategory, setEditCategory] = useState<string>('organologie');
  const [editInstrument, setEditInstrument] = useState<KemanInstrumentTag>('aucun');
  const [editEtape, setEditEtape] = useState<ProtocoleEtapeTag>('transversal');
  const [editContent, setEditContent] = useState<string>('');
  const [isSavingChunkEdit, setIsSavingChunkEdit] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterInstrument, setFilterInstrument] = useState<string>('all');
  const [filterEtape, setFilterEtape] = useState<string>('all');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [isTestingRag, setIsTestingRag] = useState<boolean>(false);
  const { authReady, isVerified, isAdmin, displayName, signInWithGoogle, signOutUser } = useFirebaseAuth();
  const [includeDoctrineInExport, setIncludeDoctrineInExport] = useState<boolean>(true);
  const [isImportingJson, setIsImportingJson] = useState<boolean>(false);
  const [isInstallingPack, setIsInstallingPack] = useState<boolean>(false);
  const [submissions, setSubmissions] = useState<KnowledgeSubmissionItem[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<KemanFeedbackItem[]>([]);
  const [moderationTab, setModerationTab] = useState<'submissions' | 'feedback'>('submissions');
  const [submissionStatusFilter, setSubmissionStatusFilter] = useState<'all' | SubmissionStatusTag>('all');
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [subEditDraft, setSubEditDraft] = useState<{
    title: string;
    category: string;
    instrument: KemanInstrumentTag;
    etape_protocole: ProtocoleEtapeTag;
    content: string;
    reviewNote: string;
  } | null>(null);
  const [rejectingSubId, setRejectingSubId] = useState<string | null>(null);
  const [rejectMotif, setRejectMotif] = useState<string>('');
  const [isLoadingModeration, setIsLoadingModeration] = useState<boolean>(false);
  const [busyModerationId, setBusyModerationId] = useState<string | null>(null);
  const fetchChunksSeqRef = useRef<number>(0);
  const fetchModSeqRef = useRef<number>(0);
  const isSubmittingDocRef = useRef<boolean>(false);
  const autoFilledTitleRef = useRef<string>('');

  // Fetch knowledge chunks from Firestore
  const fetchKnowledgeChunks = async () => {
    const seq = ++fetchChunksSeqRef.current;
    setIsLoading(true);
    try {
      if (!isCloudOnline()) {
        throw new Error('offline');
      }
      await ensureAuth();
      const q = isAdmin
        ? query(collection(db, 'knowledge_chunks'), limit(200))
        : query(collection(db, 'knowledge_chunks'), where('status', '==', 'indexed'), limit(200));
      const snapshot = await getDocs(q);
      if (seq !== fetchChunksSeqRef.current) return;
      const items: KnowledgeChunkItem[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        const title = data.title || 'Sans titre';
        const content = data.content || '';
        const category = data.category || 'general';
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
        items.push({
          id: docSnap.id,
          title,
          category,
          instrument: normalizeInstrumentTag(data.instrument || inferred.instrument),
          etape_protocole: normalizeEtapeProtocole(data.etape_protocole || inferred.etape_protocole),
          statut_validation: data.statut_validation === 'archive' ? 'archive' : 'valide',
          source: typeof data.source === 'string' ? data.source : 'doctrine_ridialart',
          mediaType: normalizeMediaType(data.mediaType || inferred.mediaType),
          content,
          ...(typeof data.originalContent === 'string' ? { originalContent: data.originalContent } : {}),
          ...(typeof data.reviewNote === 'string' ? { reviewNote: data.reviewNote } : {}),
          ...(refImg ? { referenceImage: refImg } : {}),
          ...(refAud ? { referenceAudio: refAud } : {}),
          ...(refVid ? { referenceVideoUrl: refVid } : {}),
          embedding: data.embedding || [],
          createdAt: formatFirestoreTimestamp(data.createdAt),
          status: data.status || 'indexed'
        });
      });
      setChunks(dedupeById(items));
    } catch (e: any) {
      if (seq !== fetchChunksSeqRef.current) return;
      console.warn("Error fetching knowledge chunks from Firestore:", e);
      setChunks([
        {
          id: 'chunk-default-1',
          title: 'Kora Holographique - Organologie',
          category: 'organologie',
          instrument: 'kora',
          etape_protocole: '1_observation',
          statut_validation: 'valide',
          source: 'doctrine_ridialart',
          mediaType: 'text',
          content: 'Calebasse évidée, peau de vache, clous bronze (tanka), manche ébène (falos), 21 cordes holographiques. Traitement : circuits intégrés cyan lumineux gravés.',
          embedding: [],
          createdAt: new Date().toISOString(),
          status: 'indexed'
        },
        {
          id: 'chunk-default-2',
          title: 'Polyrythmie Plastique - Axes Fondateurs',
          category: 'axes',
          instrument: 'multi',
          etape_protocole: '3_synesthesie',
          statut_validation: 'valide',
          source: 'doctrine_ridialart',
          mediaType: 'text',
          content: 'Transposition plastique des musiques sénégalaises (Sabar, Kora, Tama, Riti). Juxtaposition de motifs (Rabal, Bogolan) et de circuits imprimés.',
          embedding: [],
          createdAt: new Date().toISOString(),
          status: 'indexed'
        }
      ]);
    } finally {
      if (seq === fetchChunksSeqRef.current) {
        setIsLoading(false);
      }
    }
  };

  const refreshModerationData = async () => {
    const seq = ++fetchModSeqRef.current;
    if (!isVerified || !isCloudOnline()) {
      setSubmissions([]);
      setFeedbackItems([]);
      return;
    }
    setIsLoadingModeration(true);
    try {
      const subs = await fetchSubmissions();
      if (seq !== fetchModSeqRef.current) return;
      setSubmissions(dedupeById(subs));
      if (isAdmin) {
        const fb = await fetchFeedbackAdmin();
        if (seq !== fetchModSeqRef.current) return;
        setFeedbackItems(dedupeById(fb));
      } else {
        setFeedbackItems([]);
      }
    } catch {
      // ignore moderation fetch errors when offline
    } finally {
      if (seq === fetchModSeqRef.current) {
        setIsLoadingModeration(false);
      }
    }
  };

  useEffect(() => {
    if (!authReady) return;
    fetchKnowledgeChunks();
    refreshModerationData();
  }, [authReady, isVerified, isAdmin]);

  // Handle file upload (TXT, Markdown)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
        setDocContent(text);
        if (cleanTitle) {
          setDocTitle((prev) => (!prev.trim() || prev.trim() === autoFilledTitleRef.current ? cleanTitle : prev));
          autoFilledTitleRef.current = cleanTitle;
        }
        addToast(`Fichier "${file.name}" chargé dans l'éditeur de téléversement.`, "success");
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const analyzeReferenceDataUrl = async (dataUrl: string, fallbackFileTitle?: string) => {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return;
    const header = dataUrl.slice(0, commaIdx);
    const base64 = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64$/i);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    if (!effectiveKey) {
      if (fallbackFileTitle) {
        setDocTitle((prev) => (!prev.trim() ? fallbackFileTitle : prev));
        autoFilledTitleRef.current = fallbackFileTitle;
      }
      addToast("Image ajoutée ! Configurez une clé Gemini si vous souhaitez la décrire automatiquement.", "info");
      return;
    }

    setIsAnalyzingImage(true);
    try {
      const res = await authFetch(
        '/api/analyze-reference-image',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType,
            hintTitle: docTitle.trim() || fallbackFileTitle || '',
            hintCategory: docCategory,
            apiKey: effectiveKey,
          }),
        },
        effectiveKey
      );
      const data = await safeJsonResponse<any>(res, "d'analyse d'image");
      if (!res.ok) {
        throw new Error(data?.error || "Impossible d'analyser cette image.");
      }
      if (data.title) {
        const aiTitle = String(data.title).trim().slice(0, 140);
        if (aiTitle) {
          setDocTitle((prev) =>
            !prev.trim() || prev.trim() === autoFilledTitleRef.current ? aiTitle : prev
          );
          autoFilledTitleRef.current = aiTitle;
        }
      } else if (fallbackFileTitle) {
        setDocTitle((prev) => (!prev.trim() ? fallbackFileTitle : prev));
        autoFilledTitleRef.current = fallbackFileTitle;
      }
      if (data.category) {
        setDocCategory(String(data.category));
      }
      if (data.description) {
        setDocContent((prev) =>
          prev.trim()
            ? `${prev.trim()}\n\n${String(data.description).trim()}`
            : String(data.description).trim()
        );
      }
      addToast("Titre et fiche technique générés depuis l'image ! Corrigez si besoin et publiez.", "success");
    } catch (err: any) {
      if (fallbackFileTitle) {
        setDocTitle((prev) => (!prev.trim() ? fallbackFileTitle : prev));
        autoFilledTitleRef.current = fallbackFileTitle;
      }
      addToast(err?.message || "L'image est attachée, vous pouvez saisir la description manuellement.", "info");
    } finally {
      setIsAnalyzingImage(false);
    }
  };

  const handleReferenceImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressReferenceImageFile(file);
      setDocReferenceImage(compressed.dataUrl);
      const rawCleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      const usableFileTitle =
        rawCleanTitle && !/^(image|img|photo)[_ ]?[a-f0-9_-]+$/i.test(rawCleanTitle)
          ? rawCleanTitle.slice(0, 120)
          : undefined;
      await analyzeReferenceDataUrl(compressed.dataUrl, usableFileTitle);
    } catch (err: any) {
      addToast(err?.message || "Impossible de traiter cette image de référence.", "error");
    }
  };

  const handleReferenceAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsCompressingAudio(true);
    try {
      const compressed = await compressReferenceAudioFile(file);
      setDocReferenceAudio(compressed.dataUrl);
      const rawTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      if (rawTitle && !docTitle.trim()) {
        setDocTitle(rawTitle.slice(0, 120));
        autoFilledTitleRef.current = rawTitle.slice(0, 120);
      }
      addToast(
        compressed.clipped
          ? `Extrait audio compressé (${compressed.durationSec}s sur 18s max pour Firestore) !`
          : `Audio de référence prêt (${compressed.durationSec}s).`,
        'success'
      );
    } catch (err: any) {
      addToast(err?.message || "Impossible de traiter cet extrait audio.", "error");
    } finally {
      setIsCompressingAudio(false);
    }
  };

  const handleRunPreliminaryAnalysis = async () => {
    if (!docTitle.trim() || !docContent.trim()) {
      addToast("Renseignez d'abord un titre et un contenu pour lancer l'analyse.", "info");
      return;
    }
    setIsPreAnalyzing(true);
    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    try {
      const dups = await findPotentialKnowledgeDuplicates(docTitle.trim(), docContent.trim(), 3);
      const duplicateWarning = dups.length > 0
        ? `Proximité détectée avec : ${dups.map((d) => `« ${d.title} » (${d.score}%)`).join(', ')}`
        : '';

      const [analyzeRes, judgeRes] = await Promise.all([
        authFetch('/api/analyze-submission', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: docTitle.trim(),
            content: docContent.trim(),
            category: docCategory,
            instrument: docInstrument,
            etape_protocole: docEtape,
            existingSummaries: dups.map((d) => `${d.title} (${d.category})`),
            apiKey: effectiveKey,
          }),
        }, effectiveKey),
        authFetch('/api/judge-knowledge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: docTitle.trim(),
            content: docContent.trim(),
            category: docCategory,
            instrument: docInstrument,
            etape_protocole: docEtape,
            apiKey: effectiveKey,
          }),
        }, effectiveKey),
      ]);

      const analysisData = analyzeRes.ok ? await safeJsonResponse<any>(analyzeRes, 'pré-analyse') : null;
      const judgeData = judgeRes.ok ? await safeJsonResponse<any>(judgeRes, 'modèle-juge') : null;

      if (analysisData?.instrument) setDocInstrument(normalizeInstrumentTag(analysisData.instrument));
      if (analysisData?.etape_protocole) setDocEtape(normalizeEtapeProtocole(analysisData.etape_protocole));
      if (analysisData?.category) setDocCategory(String(analysisData.category));

      const suggestions = [
        ...(Array.isArray(analysisData?.improvementSuggestions) ? analysisData.improvementSuggestions : []),
        ...(judgeData?.suggestedFix ? [String(judgeData.suggestedFix)] : []),
      ].slice(0, 3);

      setPreAnalysisResult({
        summary: analysisData?.summary || judgeData?.summary || 'Métadonnées extraites.',
        conflictWarning: analysisData?.conflictWarning || '',
        duplicateWarning,
        judgeScore: typeof judgeData?.score === 'number' ? judgeData.score : undefined,
        judgeVerdict: judgeData?.verdict,
        suggestions,
      });
      addToast('Pré-analyse, détection de doublons et score culturel terminés !', 'success');
    } catch (err: any) {
      addToast(err?.message || "Impossible de lancer la pré-analyse.", "error");
    } finally {
      setIsPreAnalyzing(false);
    }
  };

  // Submit and Index new document chunk (Admin) OR submit proposal (Contributor)
  const handleIndexDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading || isSubmittingDocRef.current) return;
    if (!docTitle.trim() || !docContent.trim()) {
      addToast("Veuillez saisir un titre et un contenu pour le document.", "error");
      return;
    }

    if (!isVerified) {
      try {
        await signInWithGoogle();
        addToast("Connecté ! Clique à nouveau pour envoyer ta fiche.", "info");
      } catch {
        addToast("Connexion Google requise pour ajouter ou proposer une fiche.", "info");
      }
      return;
    }

    isSubmittingDocRef.current = true;
    setIsUploading(true);
    const validRefImg =
      docReferenceImage && isValidReferenceImageUri(docReferenceImage) ? docReferenceImage : undefined;
    const validRefAud =
      docReferenceAudio && isValidReferenceAudioUri(docReferenceAudio) ? docReferenceAudio : undefined;
    const validRefVid =
      docReferenceVideoUrl.trim() && isValidReferenceVideoUri(docReferenceVideoUrl.trim())
        ? docReferenceVideoUrl.trim()
        : undefined;

    const inferred = inferKnowledgeMetadataHeuristic({
      title: docTitle.trim(),
      content: docContent.trim(),
      category: docCategory,
      hasImage: Boolean(validRefImg),
      hasAudio: Boolean(validRefAud),
      hasVideo: Boolean(validRefVid),
    });
    const finalInstrument = docInstrument !== 'aucun' ? docInstrument : inferred.instrument;
    const finalEtape = docEtape !== 'transversal' ? docEtape : inferred.etape_protocole;
    const finalMediaType = inferred.mediaType;

    try {
      if (!isAdmin) {
        await submitKnowledgeProposal({
          title: docTitle.trim(),
          category: docCategory,
          instrument: finalInstrument,
          etape_protocole: finalEtape,
          source: 'contribution_communaute',
          mediaType: finalMediaType,
          content: docContent.trim(),
          sourceType: 'proposal',
          referenceImage: validRefImg,
          referenceAudio: validRefAud,
          referenceVideoUrl: validRefVid,
          preliminaryAnalysis: preAnalysisResult?.summary,
          duplicateWarning: preAnalysisResult?.duplicateWarning || preAnalysisResult?.conflictWarning || undefined,
          judgeScore: preAnalysisResult?.judgeScore,
        });
        setDocTitle('');
        autoFilledTitleRef.current = '';
        setDocContent('');
        setDocReferenceImage(null);
        setDocReferenceAudio(null);
        setDocReferenceVideoUrl('');
        setPreAnalysisResult(null);
        await refreshModerationData();
        addToast("Proposition envoyée dans le sas ! Elle intégrera Keman AI après validation admin.", "success");
        return;
      }

      // Admin direct indexing into knowledge_chunks
      let embedding: number[] = new Array(768).fill(0.1);
      const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
      try {
        const embedRes = await authFetch('/api/embed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: docContent.substring(0, 2000),
            apiKey: effectiveKey
          })
        }, effectiveKey);
        if (embedRes.ok) {
          const embedData = await safeJsonResponse<any>(embedRes, "d'indexation");
          if (Array.isArray(embedData.embedding)) {
            embedding = embedData.embedding;
          }
        }
      } catch (embedErr) {
        console.warn("Embedding generation warning, using fallback vector:", embedErr);
      }

      const nowIso = new Date().toISOString();
      const docPayload: Record<string, unknown> = {
        title: docTitle.trim().slice(0, 200),
        category: docCategory,
        instrument: finalInstrument,
        etape_protocole: finalEtape,
        statut_validation: 'valide',
        source: 'validation_admin',
        mediaType: finalMediaType,
        content: docContent.trim().slice(0, 20000),
        embedding,
        createdAt: serverTimestamp(),
        status: 'indexed',
      };
      if (validRefImg) docPayload.referenceImage = validRefImg;
      if (validRefAud) docPayload.referenceAudio = validRefAud;
      if (validRefVid) docPayload.referenceVideoUrl = validRefVid;

      const docRef = await addDoc(collection(db, 'knowledge_chunks'), docPayload);
      
      setChunks(prev => dedupeById([{
        id: docRef.id,
        title: docTitle.trim(),
        category: docCategory,
        instrument: finalInstrument,
        etape_protocole: finalEtape,
        statut_validation: 'valide',
        source: 'validation_admin',
        mediaType: finalMediaType,
        content: docContent.trim(),
        ...(validRefImg ? { referenceImage: validRefImg } : {}),
        ...(validRefAud ? { referenceAudio: validRefAud } : {}),
        ...(validRefVid ? { referenceVideoUrl: validRefVid } : {}),
        embedding,
        createdAt: nowIso,
        status: 'indexed'
      }, ...prev]));

      setDocTitle('');
      autoFilledTitleRef.current = '';
      setDocContent('');
      setDocReferenceImage(null);
      setDocReferenceAudio(null);
      setDocReferenceVideoUrl('');
      setPreAnalysisResult(null);
      invalidateKnowledgeCache();
      addToast("Fiche multimodale et métadonnées publiées dans Keman AI !", "success");
    } catch (e: any) {
      console.error("Firestore index error:", e);
      addToast("Erreur : " + (e.message || "Permissions insuffisantes"), "error");
    } finally {
      isSubmittingDocRef.current = false;
      setIsUploading(false);
    }
  };

  // Delete chunk
  const handleDeleteChunk = async (id: string) => {
    try {
      await ensureAuth();
      if (!id.startsWith('chunk-default')) {
        await deleteDoc(doc(db, 'knowledge_chunks', id));
      }
      setChunks(prev => prev.filter(c => c.id !== id));
      invalidateKnowledgeCache();
      addToast("Extrait supprimé de la base de connaissances.", "info");
    } catch (e: any) {
      console.error("Delete error:", e);
      setChunks(prev => prev.filter(c => c.id !== id));
      addToast("Extrait retiré de la vue locale.", "success");
    }
  };

  const openChunkReader = (chunk: KnowledgeChunkItem, startInEdit = false) => {
    setReadingChunk(chunk);
    setEditTitle(chunk.title);
    setEditCategory(chunk.category);
    setEditInstrument(chunk.instrument || 'aucun');
    setEditEtape(chunk.etape_protocole || 'transversal');
    setEditContent(chunk.content);
    setIsEditingChunk(startInEdit && isAdmin);
  };

  const handleSaveChunkEdit = async () => {
    if (!readingChunk || !isAdmin) return;
    const nextTitle = editTitle.trim().slice(0, 200);
    const nextContent = editContent.trim().slice(0, 20000);
    const nextCategory = editCategory.trim().slice(0, 50) || 'general';
    if (!nextTitle || !nextContent) {
      addToast("Le titre et le contenu ne peuvent pas être vides.", "error");
      return;
    }

    setIsSavingChunkEdit(true);
    try {
      let nextEmbedding = readingChunk.embedding;
      const contentChanged = nextContent !== readingChunk.content;
      const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();

      if (contentChanged && effectiveKey) {
        try {
          const embedRes = await authFetch('/api/embed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: nextContent.substring(0, 2000),
              apiKey: effectiveKey
            })
          }, effectiveKey);
          if (embedRes.ok) {
            const embedData = await safeJsonResponse<any>(embedRes, "de mise à jour");
            if (Array.isArray(embedData.embedding)) {
              nextEmbedding = embedData.embedding;
            }
          }
        } catch {
          // keep previous embedding if embed fails
        }
      }

      if (!readingChunk.id.startsWith('chunk-default') && isCloudOnline()) {
        await ensureAuth();
        await updateDoc(doc(db, 'knowledge_chunks', readingChunk.id), {
          title: nextTitle,
          category: nextCategory,
          instrument: editInstrument,
          etape_protocole: editEtape,
          statut_validation: 'valide',
          content: nextContent,
          embedding: nextEmbedding,
          status: 'indexed',
        });
      }

      const updated: KnowledgeChunkItem = {
        ...readingChunk,
        title: nextTitle,
        category: nextCategory,
        instrument: editInstrument,
        etape_protocole: editEtape,
        content: nextContent,
        embedding: nextEmbedding,
      };
      setChunks(prev => prev.map(c => (c.id === readingChunk.id ? updated : c)));
      setReadingChunk(updated);
      setIsEditingChunk(false);
      invalidateKnowledgeCache();
      addToast("Fiche mise à jour dans Keman AI !", "success");
    } catch (e: any) {
      addToast("Erreur lors de la mise à jour : " + (e?.message || "Permissions insuffisantes"), "error");
    } finally {
      setIsSavingChunkEdit(false);
    }
  };

  // Test RAG Retrieval Search (Hybrid Semantic + Focus-Keyword Search)
  const handleTestRagQuery = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      addToast("Veuillez saisir une question ou un mot-clé pour tester la recherche.", "info");
      return;
    }

    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    setIsTestingRag(true);
    setTestResult(null);

    try {
      let queryEmbedding: number[] | null = null;
      const hasRealEmbeddings = chunks.some((c) => !isFallbackUniformVector(c.embedding));

      if (effectiveKey && hasRealEmbeddings) {
        try {
          const embedRes = await authFetch('/api/embed', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: trimmed,
              apiKey: effectiveKey
            })
          }, effectiveKey);

          if (embedRes.ok) {
            const embedData = await safeJsonResponse<any>(embedRes, 'de recherche sémantique');
            if (
              !embedData?.fallback &&
              Array.isArray(embedData?.embedding) &&
              !isFallbackUniformVector(embedData.embedding)
            ) {
              queryEmbedding = embedData.embedding;
            }
          }
        } catch {
          // Proceed cleanly with keyword-focused hybrid search
        }
      }

      const ranked = rankKnowledgeChunks(chunks, trimmed, queryEmbedding, 3);
      const { specificTokens } = extractQueryTokens(trimmed);

      if (ranked.length > 0) {
        const lines = ranked.map((item, idx) => {
          const matchBadge = item.matchedTerms.length > 0
            ? `Mots-clés : ${item.matchedTerms.join(', ')}`
            : 'Proximité conceptuelle forte';
          return `${idx + 1}. [Pertinence: ${item.combinedScore.toFixed(3)} · ${matchBadge}] ${item.chunk.title} (${item.chunk.category}) :\n"${item.chunk.content.substring(0, 220)}..."`;
        });
        setTestResult(`🎯 Résultats hybrides (${ranked.length} fiche(s) pertinente(s)) :\n\n${lines.join('\n\n')}`);
      } else {
        const focusHint = specificTokens.length > 0 ? ` (${specificTokens.join(', ')})` : '';
        setTestResult(
          `⚠️ Aucune fiche de la base ne couvre précisément ce sujet${focusHint}.\n` +
          `Astuce : vérifiez si de nouvelles fiches sont disponibles dans « Pack Keman AI » ci-dessus, ou ajoutez une fiche dédiée.`
        );
      }
    } catch (err: any) {
      setTestResult("Erreur lors de la recherche hybride : " + err.message);
    } finally {
      setIsTestingRag(false);
    }
  };

  const getBuiltInDoctrineModules = () => [
    { title: 'Axes Fondateurs (RidiaLArt)', category: 'axes', content: AXES_FONDATEURS_COMPREHENSIVE.trim() },
    { title: 'Organologie Approfondie (Instruments)', category: 'organologie', content: ORGANOLOGIE_APPROFONDIE.trim() },
    { title: 'Corpus Vestimentaire', category: 'vestimentaire', content: CORPUS_VESTIMENTAIRE_COMPREHENSIVE.trim() },
    { title: 'Matrice Bogolan', category: 'bogolan', content: MATRICE_BOGOLAN_COMPREHENSIVE.trim() },
    { title: "Rituel de l'Attaya", category: 'attaya', content: RITUEL_ATTAYA_COMPREHENSIVE.trim() },
    { title: 'Contes Afrofuturistes', category: 'contes', content: CONTES_AFROFUTURISTES_COMPREHENSIVE.trim() },
  ];

  const triggerDownload = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportJson = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const customChunks = chunks.map(({ title, category, content, referenceImage, embedding, createdAt, status }) => ({
      title,
      category,
      content,
      ...(referenceImage ? { referenceImage } : {}),
      embedding: Array.isArray(embedding) ? embedding : [],
      createdAt: createdAt || new Date().toISOString(),
      status: status || 'indexed',
    }));

    if (customChunks.length === 0 && !includeDoctrineInExport) {
      addToast("Aucun document à exporter pour le moment.", "info");
      return;
    }

    const payload: Record<string, unknown> = {
      app: 'VoxArt Studio',
      type: 'knowledge_base',
      version: 1,
      exportedAt: new Date().toISOString(),
      chunks: customChunks,
    };

    if (includeDoctrineInExport) {
      payload.builtInDoctrine = getBuiltInDoctrineModules();
    }

    triggerDownload(
      JSON.stringify(payload, null, 2),
      `voxart-base-connaissance-${dateStamp}.json`,
      'application/json;charset=utf-8'
    );
    addToast(
      `Export JSON prêt (${customChunks.length} extrait(s)${includeDoctrineInExport ? ' + doctrine intégrée' : ''}).`,
      'success'
    );
  };

  const handleExportMarkdown = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    const sections: string[] = [
      `# Base de Connaissance VoxArt Studio`,
      `_Exporté le ${new Date().toLocaleDateString('fr-FR')} — Compatible ChatGPT, Claude, Gemini, NotebookLM et toute autre application._`,
      '',
    ];

    if (chunks.length > 0) {
      sections.push(`## Documents Indexés (${chunks.length})`, '');
      chunks.forEach((chunk, index) => {
        sections.push(
          `### ${index + 1}. ${chunk.title}`,
          `- **Catégorie** : \`${chunk.category}\``,
          '',
          chunk.content,
          '',
          '---',
          ''
        );
      });
    }

    if (includeDoctrineInExport) {
      const modules = getBuiltInDoctrineModules();
      sections.push(`## Doctrine Intégrée RidiaLArt (${modules.length} modules)`, '');
      modules.forEach((mod, index) => {
        sections.push(
          `### ${index + 1}. ${mod.title}`,
          `- **Catégorie** : \`${mod.category}\``,
          '',
          mod.content,
          '',
          '---',
          ''
        );
      });
    }

    if (chunks.length === 0 && !includeDoctrineInExport) {
      addToast("Aucun document à exporter pour le moment.", "info");
      return;
    }

    triggerDownload(
      sections.join('\n'),
      `voxart-base-connaissance-${dateStamp}.md`,
      'text/markdown;charset=utf-8'
    );
    addToast("Base de connaissance exportée en Markdown (.md) !", "success");
  };

  const normalizeImportedCategory = (rawCategory: unknown): string => {
    const raw = typeof rawCategory === 'string' ? rawCategory.trim().toLowerCase() : '';
    if (!raw) return 'general';
    if (raw.includes('vestiment') || raw.includes('textile') || raw.includes('tiaya') || raw.includes('yëre') || raw.includes('yere')) return 'vestimentaire';
    if (raw.includes('organo') || raw.includes('music') || raw.includes('kora') || raw.includes('instrument')) return 'organologie';
    if (raw.includes('bogolan')) return 'bogolan';
    if (raw.includes('attaya')) return 'attaya';
    if (raw.includes('conte') || raw.includes('oral')) return 'contes';
    if (raw.includes('maroquin') || raw.includes('artisanat') || raw.includes('accessoire')) return 'artisanat';
    if (raw.includes('direction') || raw.includes('axe') || raw.includes('ridialart')) return 'axes';
    if (raw.includes('template') || raw.includes('plan') || raw.includes('prompt')) return 'prompt_templates';
    const slug = raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50);
    return slug || 'general';
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsImportingJson(true);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const rawItems: Array<{
        title: string;
        category: string;
        content: string;
        instrument?: string;
        etape_protocole?: string;
        mediaType?: string;
        referenceImage?: string;
        embedding?: number[];
        createdAt?: string;
      }> = [];

      const pushNormalizedItem = (item: any) => {
        const title = typeof item?.title === 'string' ? item.title.trim() : '';
        const baseContent = typeof item?.content === 'string' ? item.content.trim() : '';
        if (!title || !baseContent) return;
        const keywords = Array.isArray(item?.keywords)
          ? item.keywords.filter((k: unknown) => typeof k === 'string' && k.trim()).map((k: string) => k.trim())
          : [];
        const content = keywords.length > 0 && !baseContent.toLowerCase().includes('mots-clés')
          ? `${baseContent}\n\nMots-clés : ${keywords.join(', ')}`
          : baseContent;
        const referenceImage = isValidReferenceImageUri(item?.referenceImage)
          ? item.referenceImage
          : undefined;
        rawItems.push({
          title,
          category: normalizeImportedCategory(item?.category),
          content,
          ...(typeof item?.instrument === 'string' ? { instrument: item.instrument } : {}),
          ...(typeof item?.etape_protocole === 'string' ? { etape_protocole: item.etape_protocole } : {}),
          ...(typeof item?.mediaType === 'string' ? { mediaType: item.mediaType } : {}),
          ...(referenceImage ? { referenceImage } : {}),
          embedding: Array.isArray(item?.embedding) ? item.embedding : undefined,
          createdAt: typeof item?.createdAt === 'string' ? item.createdAt : undefined,
        });
      };

      if (Array.isArray(parsed)) {
        parsed.forEach(pushNormalizedItem);
      } else {
        if (Array.isArray(parsed?.chunks)) {
          parsed.chunks.forEach(pushNormalizedItem);
        }
        if (Array.isArray(parsed?.knowledge_chunks)) {
          parsed.knowledge_chunks.forEach(pushNormalizedItem);
        }
        if (Array.isArray(parsed?.prompt_templates?.image_generation)) {
          parsed.prompt_templates.image_generation.forEach((tpl: any, idx: number) => {
            if (typeof tpl?.prompt !== 'string' || !tpl.prompt.trim()) return;
            const title = `Template Image — ${tpl.shot_type || tpl.template_id || `Plan ${idx + 1}`}`;
            const contentParts = [
              tpl.shot_type ? `Plan : ${tpl.shot_type}` : '',
              tpl.aspect_ratio ? `Format : ${tpl.aspect_ratio}` : '',
              `Prompt validé (EN) :\n${tpl.prompt.trim()}`,
              tpl.negative_prompt ? `À éviter (Negative) : ${String(tpl.negative_prompt).trim()}` : '',
            ].filter(Boolean);
            rawItems.push({
              title,
              category: 'prompt_templates',
              content: contentParts.join('\n\n'),
            });
          });
        }
        if (Array.isArray(parsed?.prompt_templates?.video_animation)) {
          parsed.prompt_templates.video_animation.forEach((tpl: any, idx: number) => {
            const videoPrompt = typeof tpl?.prompt === 'string' && tpl.prompt.trim()
              ? tpl.prompt.trim()
              : typeof tpl?.motion_prompt === 'string' && tpl.motion_prompt.trim()
                ? tpl.motion_prompt.trim()
                : '';
            if (!videoPrompt) return;
            const title = `Template Vidéo — ${tpl.shot_type || tpl.template_id || `Animation ${idx + 1}`}`;
            const cameraSummary = tpl.camera_control && typeof tpl.camera_control === 'object'
              ? `Caméra : ${[tpl.camera_control.movement, tpl.camera_control.speed, tpl.camera_control.stabilization].filter(Boolean).join(' · ')}`
              : '';
            const contentParts = [
              tpl.shot_type ? `Plan : ${tpl.shot_type}` : '',
              tpl.aspect_ratio ? `Format : ${tpl.aspect_ratio}` : '',
              typeof tpl.duration_seconds === 'number' ? `Durée : ${tpl.duration_seconds}s` : '',
              cameraSummary,
              `Prompt animation (EN) :\n${videoPrompt}`,
              tpl.negative_prompt ? `À éviter (Negative) : ${String(tpl.negative_prompt).trim()}` : '',
            ].filter(Boolean);
            rawItems.push({
              title,
              category: 'prompt_templates',
              content: contentParts.join('\n\n'),
            });
          });
        }
      }

      if (rawItems.length === 0) {
        addToast("Aucun document valide trouvé dans ce fichier JSON.", "error");
        return;
      }

      const existingKeys = new Set(
        chunks.map(c => `${c.title.trim().toLowerCase()}::${c.content.trim()}`)
      );

      const candidates = rawItems.filter(item => {
        const title = item.title.trim();
        const content = item.content.trim();
        if (!title || !content) return false;
        const key = `${title.toLowerCase()}::${content}`;
        if (existingKeys.has(key)) return false;
        existingKeys.add(key);
        return true;
      });

      if (candidates.length === 0) {
        addToast("Tous les documents de ce fichier sont déjà présents dans la base.", "info");
        return;
      }

      const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
      const cloudReady = isCloudOnline();
      if (cloudReady) {
        await ensureAuth();
      }

      const importedItems: KnowledgeChunkItem[] = [];
      let cloudSavedCount = 0;

      for (const item of candidates) {
        const title = String(item.title).trim();
        const category = normalizeImportedCategory(item.category);
        const content = String(item.content).trim();
        let embedding: number[] = Array.isArray(item.embedding) && item.embedding.length > 0
          ? item.embedding
          : new Array(768).fill(0.1);

        if ((!Array.isArray(item.embedding) || item.embedding.length === 0) && effectiveKey) {
          try {
            const embedRes = await authFetch('/api/embed', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: content.substring(0, 2000),
                apiKey: effectiveKey
              })
            }, effectiveKey);
            if (embedRes.ok) {
              const embedData = await safeJsonResponse<any>(embedRes, "d'import");
              if (Array.isArray(embedData.embedding)) {
                embedding = embedData.embedding;
              }
            }
          } catch {
            // Keep fallback vector if embedding fails
          }
        }

        const createdAt = typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString();
        const validRefImg = isValidReferenceImageUri(item.referenceImage) ? item.referenceImage : undefined;
        const inferredMeta = inferKnowledgeMetadataHeuristic({
          title,
          content,
          category,
          hasImage: Boolean(validRefImg),
        });
        const instTag = item.instrument ? normalizeInstrumentTag(item.instrument) : inferredMeta.instrument;
        const etapeTag = item.etape_protocole ? normalizeEtapeProtocole(item.etape_protocole) : inferredMeta.etape_protocole;
        const mediaTag = item.mediaType ? normalizeMediaType(item.mediaType) : inferredMeta.mediaType;

        let docId = `imported-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        if (cloudReady && isAdmin) {
          try {
            const chunkPayload: Record<string, unknown> = {
              title: title.slice(0, 200),
              category,
              instrument: instTag,
              etape_protocole: etapeTag,
              statut_validation: 'valide',
              source: 'doctrine_ridialart',
              mediaType: mediaTag,
              content: content.slice(0, 20000),
              embedding,
              createdAt: serverTimestamp(),
              status: 'indexed',
            };
            if (validRefImg) {
              chunkPayload.referenceImage = validRefImg;
            }
            const docRef = await addDoc(collection(db, 'knowledge_chunks'), chunkPayload);
            docId = docRef.id;
            cloudSavedCount += 1;
          } catch {
            // Fallback to local state if Firestore write fails
          }
        }

        importedItems.push({
          id: docId,
          title,
          category,
          instrument: instTag,
          etape_protocole: etapeTag,
          statut_validation: 'valide',
          source: 'doctrine_ridialart',
          mediaType: mediaTag,
          content,
          ...(validRefImg ? { referenceImage: validRefImg } : {}),
          embedding,
          createdAt,
          status: 'indexed',
        });
      }

      setChunks(prev => dedupeById([...importedItems, ...prev]));
      invalidateKnowledgeCache();
      const skipped = rawItems.length - candidates.length;
      addToast(
        `${importedItems.length} document(s) importé(s)${cloudSavedCount > 0 ? ' et synchronisé(s) dans Firestore' : ''}${skipped > 0 ? ` (${skipped} doublon(s) ignoré(s))` : ''}.`,
        'success'
      );
    } catch (err: any) {
      addToast("Impossible de lire ce fichier JSON : " + (err?.message || "format invalide"), "error");
    } finally {
      setIsImportingJson(false);
    }
  };

  const handleInstallKemanStarterPack = async () => {
    setIsInstallingPack(true);
    try {
      const existingByTitle = new Map(
        chunks.map(c => [c.title.trim().toLowerCase(), c])
      );
      const toInstall = KEMAN_STARTER_KNOWLEDGE_PACK.filter(
        docItem => !existingByTitle.has(docItem.title.trim().toLowerCase())
      );
      const toUpdate = KEMAN_STARTER_KNOWLEDGE_PACK.filter(docItem => {
        const existing = existingByTitle.get(docItem.title.trim().toLowerCase());
        return (
          existing &&
          existing.source === 'starter_pack' &&
          existing.content.trim() !== docItem.content.trim()
        );
      });

      if (toInstall.length === 0 && toUpdate.length === 0) {
        addToast(`Le Pack de démarrage Keman AI (${KEMAN_STARTER_KNOWLEDGE_PACK.length} fiches) est déjà à jour dans ta base.`, "info");
        return;
      }

      const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
      const cloudReady = isCloudOnline();
      if (cloudReady) {
        await ensureAuth();
      }

      const installedItems: KnowledgeChunkItem[] = [];
      const updatedMap = new Map<string, KnowledgeChunkItem>();
      let cloudSavedCount = 0;

      const embedText = async (content: string) => {
        let embedding: number[] = new Array(768).fill(0.1);
        if (effectiveKey) {
          try {
            const embedRes = await authFetch('/api/embed', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: content.substring(0, 2000),
                apiKey: effectiveKey
              })
            }, effectiveKey);
            if (embedRes.ok) {
              const embedData = await safeJsonResponse<any>(embedRes, "d'indexation pack Keman");
              if (Array.isArray(embedData.embedding)) {
                embedding = embedData.embedding;
              }
            }
          } catch {
            // Keep fallback vector when offline or rate-limited
          }
        }
        return embedding;
      };

      for (const item of toInstall) {
        const embedding = await embedText(item.content);
        const nowIso = new Date().toISOString();
        const inferredMeta = inferKnowledgeMetadataHeuristic({
          title: item.title,
          content: item.content,
          category: item.category,
        });
        let docId = `keman-pack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        if (cloudReady && isAdmin) {
          try {
            const docRef = await addDoc(collection(db, 'knowledge_chunks'), {
              title: item.title,
              category: item.category,
              instrument: inferredMeta.instrument,
              etape_protocole: inferredMeta.etape_protocole,
              statut_validation: 'valide',
              source: 'starter_pack',
              mediaType: 'text',
              content: item.content,
              embedding,
              createdAt: serverTimestamp(),
              status: 'indexed',
            });
            docId = docRef.id;
            cloudSavedCount += 1;
          } catch {
            // Keep local state if Firestore fails
          }
        }

        installedItems.push({
          id: docId,
          title: item.title,
          category: item.category,
          instrument: inferredMeta.instrument,
          etape_protocole: inferredMeta.etape_protocole,
          statut_validation: 'valide',
          source: 'starter_pack',
          mediaType: 'text',
          content: item.content,
          embedding,
          createdAt: nowIso,
          status: 'indexed',
        });
      }

      for (const item of toUpdate) {
        const existing = existingByTitle.get(item.title.trim().toLowerCase());
        if (!existing) continue;
        const embedding = await embedText(item.content);
        const inferredMeta = inferKnowledgeMetadataHeuristic({
          title: item.title,
          content: item.content,
          category: item.category,
        });
        if (cloudReady && isAdmin && !existing.id.startsWith('keman-pack-')) {
          try {
            await updateDoc(doc(db, 'knowledge_chunks', existing.id), {
              category: item.category,
              instrument: inferredMeta.instrument,
              etape_protocole: inferredMeta.etape_protocole,
              content: item.content,
              embedding,
              status: 'indexed',
            });
            cloudSavedCount += 1;
          } catch {
            // Keep local update if Firestore fails
          }
        }
        updatedMap.set(existing.id, {
          ...existing,
          category: item.category,
          instrument: inferredMeta.instrument,
          etape_protocole: inferredMeta.etape_protocole,
          content: item.content,
          embedding,
          status: 'indexed',
        });
      }

      setChunks(prev =>
        dedupeById([
          ...installedItems,
          ...prev.map(c => updatedMap.get(c.id) || c),
        ])
      );
      invalidateKnowledgeCache();
      const parts: string[] = [];
      if (installedItems.length > 0) parts.push(`${installedItems.length} ajoutée(s)`);
      if (updatedMap.size > 0) parts.push(`${updatedMap.size} mise(s) à jour`);
      addToast(
        `Pack Keman AI : ${parts.join(', ')}${cloudSavedCount > 0 ? ' et synchronisée(s)' : ''} !`,
        'success'
      );
    } catch (err: any) {
      addToast("Erreur lors de l'installation du pack Keman AI : " + (err?.message || "inconnue"), "error");
    } finally {
      setIsInstallingPack(false);
    }
  };

  const handleStartSubmissionAnalysis = async (sub: KnowledgeSubmissionItem) => {
    setBusyModerationId(sub.id);
    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();
    try {
      const dups = await findPotentialKnowledgeDuplicates(sub.title, sub.content, 3);
      const duplicateWarning = dups.length > 0
        ? `Similitude détectée : ${dups.map((d) => `« ${d.title} » (${d.score}%)`).join(', ')}`
        : '';

      const [anRes, judgeRes] = await Promise.all([
        authFetch('/api/analyze-submission', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: sub.title,
            content: sub.content,
            category: sub.category,
            instrument: sub.instrument,
            etape_protocole: sub.etape_protocole,
            existingSummaries: dups.map((d) => `${d.title} (${d.category})`),
            apiKey: effectiveKey,
          }),
        }, effectiveKey),
        authFetch('/api/judge-knowledge', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: sub.title,
            content: sub.content,
            category: sub.category,
            instrument: sub.instrument,
            etape_protocole: sub.etape_protocole,
            apiKey: effectiveKey,
          }),
        }, effectiveKey),
      ]);

      const anData = anRes.ok ? await safeJsonResponse<any>(anRes, 'analyse soumission') : null;
      const judgeData = judgeRes.ok ? await safeJsonResponse<any>(judgeRes, 'modèle-juge') : null;

      const summaryParts = [
        anData?.summary,
        judgeData?.summary,
        anData?.conflictWarning ? `Conflit potentiel : ${anData.conflictWarning}` : '',
        judgeData?.suggestedFix ? `Conseil : ${judgeData.suggestedFix}` : '',
      ].filter(Boolean);

      await setSubmissionAnalyzingAdmin(sub.id, {
        preliminaryAnalysis: summaryParts.join(' | ').slice(0, 3000),
        duplicateWarning: (duplicateWarning || anData?.conflictWarning || '').slice(0, 500),
        judgeScore: typeof judgeData?.score === 'number' ? judgeData.score : undefined,
        instrument: anData?.instrument ? normalizeInstrumentTag(anData.instrument) : sub.instrument,
        etape_protocole: anData?.etape_protocole ? normalizeEtapeProtocole(anData.etape_protocole) : sub.etape_protocole,
        category: anData?.category || sub.category,
      });

      addToast(`"${sub.title}" placé en analyse (Score Juge : ${judgeData?.score ?? 'N/A'}/100).`, 'info');
      await refreshModerationData();
    } catch (err: any) {
      addToast(err?.message || "Erreur pendant l'analyse.", 'error');
    } finally {
      setBusyModerationId(null);
    }
  };

  const handleOpenSubEdit = (sub: KnowledgeSubmissionItem) => {
    if (editingSubId === sub.id) {
      setEditingSubId(null);
      setSubEditDraft(null);
      return;
    }
    setRejectingSubId(null);
    setEditingSubId(sub.id);
    setSubEditDraft({
      title: sub.title,
      category: sub.category,
      instrument: sub.instrument,
      etape_protocole: sub.etape_protocole,
      content: sub.content,
      reviewNote: sub.reviewNote || 'Corrigé et validé par l’administrateur',
    });
  };

  const handleApproveSubmission = async (sub: KnowledgeSubmissionItem, useDraft = false) => {
    setBusyModerationId(sub.id);
    try {
      await approveSubmissionAdmin(
        sub,
        apiKey,
        useDraft && subEditDraft
          ? {
              title: subEditDraft.title,
              category: subEditDraft.category,
              instrument: subEditDraft.instrument,
              etape_protocole: subEditDraft.etape_protocole,
              content: subEditDraft.content,
              reviewNote: subEditDraft.reviewNote,
            }
          : undefined
      );
      setEditingSubId(null);
      setSubEditDraft(null);
      addToast(`"${useDraft && subEditDraft ? subEditDraft.title : sub.title}" validé et indexé dans Keman AI !`, 'success');
      await Promise.all([fetchKnowledgeChunks(), refreshModerationData()]);
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors de la validation.', 'error');
    } finally {
      setBusyModerationId(null);
    }
  };

  const handleConfirmRejectSubmission = async (sub: KnowledgeSubmissionItem) => {
    if (rejectMotif.trim().length < 3) {
      addToast('Saisissez un motif court (3+ caractères) pour nourrir les données d’apprentissage.', 'info');
      return;
    }
    setBusyModerationId(sub.id);
    try {
      await rejectSubmissionAdmin(sub.id, rejectMotif.trim());
      setRejectingSubId(null);
      setRejectMotif('');
      addToast('Proposition rejetée avec motif enregistré pour le dataset JSONL.', 'info');
      await refreshModerationData();
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors du rejet.', 'error');
    } finally {
      setBusyModerationId(null);
    }
  };

  const handleWithdrawSubmission = async (subId: string) => {
    setBusyModerationId(subId);
    try {
      await deleteSubmissionItem(subId);
      setSubmissions(prev => prev.filter(s => s.id !== subId));
      addToast('Proposition retirée.', 'info');
    } catch (err: any) {
      addToast(err?.message || 'Impossible de retirer cette proposition.', 'error');
    } finally {
      setBusyModerationId(null);
    }
  };

  const handlePromoteFeedback = async (fb: KemanFeedbackItem) => {
    setBusyModerationId(fb.id);
    try {
      const title = `Précision : ${fb.userPrompt.slice(0, 60)}`;
      const content = fb.correctionNote?.trim() || fb.modelReply;
      await promoteFeedbackToKnowledgeAdmin(fb, title, 'axes', content, apiKey);
      addToast('Retour promu en fiche officielle Keman AI !', 'success');
      await Promise.all([fetchKnowledgeChunks(), refreshModerationData()]);
    } catch (err: any) {
      addToast(err?.message || 'Erreur lors de la promotion.', 'error');
    } finally {
      setBusyModerationId(null);
    }
  };

  const handleMarkFeedbackReviewed = async (fbId: string) => {
    setBusyModerationId(fbId);
    try {
      await updateFeedbackStatusAdmin(fbId, 'reviewed');
      setFeedbackItems(prev => prev.map(item => (item.id === fbId ? { ...item, status: 'reviewed' } : item)));
      addToast('Retour marqué comme traité.', 'info');
    } catch (err: any) {
      addToast(err?.message || 'Erreur.', 'error');
    } finally {
      setBusyModerationId(null);
    }
  };

  const handleExportAdminJsonl = () => {
    const { jsonl, stats } = buildAdminDatasetJsonl(
      uniqueSubmissions,
      uniqueFeedbackItems,
      chunks
    );
    if (!jsonl.trim()) {
      addToast('Aucune donnée validée ou décision modération à exporter en JSONL.', 'info');
      return;
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    triggerDownload(
      jsonl,
      `keman-ai-dataset-rd-${dateStamp}.jsonl`,
      'application/x-ndjson;charset=utf-8'
    );
    addToast(
      `Dataset JSONL R&D prêt (${stats.total} lignes : ${stats.submissions} décisions, ${stats.feedback} retours, ${stats.corpus} fiches).`,
      'success'
    );
  };

  const uniqueSubmissions = useMemo(() => dedupeById(submissions), [submissions]);
  const uniqueFeedbackItems = useMemo(() => dedupeById(feedbackItems), [feedbackItems]);
  const filteredSubmissions = useMemo(() => {
    if (submissionStatusFilter === 'all') return uniqueSubmissions;
    return uniqueSubmissions.filter((s) => s.status === submissionStatusFilter);
  }, [uniqueSubmissions, submissionStatusFilter]);

  const missingStarterCount = useMemo(() => {
    const existingByTitle = new Map(chunks.map(c => [c.title.trim().toLowerCase(), c]));
    return KEMAN_STARTER_KNOWLEDGE_PACK.filter(docItem => {
      const existing = existingByTitle.get(docItem.title.trim().toLowerCase());
      if (!existing) return true;
      return existing.source === 'starter_pack' && existing.content.trim() !== docItem.content.trim();
    }).length;
  }, [chunks]);

  const filteredChunks = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return dedupeById(chunks).filter(c => {
      const matchesText =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.content.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.instrument || '').toLowerCase().includes(q);
      const matchesInstr = filterInstrument === 'all' || c.instrument === filterInstrument;
      const matchesEtape = filterEtape === 'all' || c.etape_protocole === filterEtape;
      return matchesText && matchesInstr && matchesEtape;
    });
  }, [chunks, searchQuery, filterInstrument, filterEtape]);

  const [showSealIntro, setShowSealIntro] = useState(false);

  return (
    <div className="bg-[#1e1e2e] border border-[#313244] rounded-2xl p-6 shadow-xl space-y-6 text-[#cdd6f4]">
      {/* Header */}
      <div className="flex flex-col items-center text-center space-y-2">
        <button
          type="button"
          onClick={() => setShowSealIntro(true)}
          title="Voir l'animation d'apparition du sceau Keman AI"
          className="w-16 h-16 rounded-full overflow-hidden ring-2 ring-amber-400/50 shadow-lg bg-black cursor-pointer hover:scale-105 transition-transform"
        >
          <img src={KEMAN_SEAL_ANIMATED_GIF_URL} alt="Sceau Keman AI by RidiaLArt" className="w-full h-full object-cover object-center scale-[1.09]" />
        </button>
        <h1 className="text-xl font-bold text-[#89b4fa]">Base de Connaissance & RAG</h1>
        <p className="text-xs text-[#a6adc8] max-w-md leading-relaxed">
          Gérez la mémoire endogène (TXT, Markdown, JSON) et les fiches culturelles utilisées en direct par <strong className="text-[#cdd6f4]">Keman AI · par RidiaLArt</strong>.
        </p>
      </div>

      {/* Google Auth & Role Status Bar */}
      <div className="bg-[#181825] p-4 rounded-xl border border-[#313244] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className={`p-2 rounded-lg shrink-0 ${isAdmin ? 'bg-amber-500/20 text-amber-300' : isVerified ? 'bg-emerald-500/20 text-emerald-300' : 'bg-[#313244] text-[#89b4fa]'}`}>
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#cdd6f4]">
              {isAdmin
                ? `Administrateur Keman AI · ${displayName}`
                : isVerified
                  ? `Contributeur vérifié · ${displayName}`
                  : 'Mode lecture publique'}
            </div>
            <p className="text-[11px] text-[#a6adc8]">
              {isAdmin
                ? 'Tu peux publier directement dans la base, valider les propositions des utilisateurs et gérer les retours.'
                : isVerified
                  ? 'Tes propositions sont envoyées à l’administrateur pour validation avant d’intégrer Keman AI.'
                  : 'Connecte-toi avec Google pour proposer des savoirs ou accéder à l’espace administrateur.'}
            </p>
          </div>
        </div>

        {isVerified ? (
          <button
            type="button"
            onClick={() => signOutUser().then(() => addToast('Déconnecté.', 'info'))}
            className="px-3.5 py-2 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Déconnexion</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => signInWithGoogle().catch(() => addToast('Connexion Google annulée.', 'info'))}
            className="px-4 py-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold flex items-center justify-center gap-1.5 shrink-0 shadow-md"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Se connecter avec Google</span>
          </button>
        )}
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#313244]/60 p-3.5 rounded-xl border border-[#45475a]/50 flex items-center gap-3">
          <div className="p-2 bg-blue-500/20 text-blue-400 rounded-lg">
            <Database className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] text-[#a6adc8] uppercase font-bold">Documents Indexés</div>
            <div className="text-lg font-bold text-[#cdd6f4]">{chunks.length} extraits</div>
          </div>
        </div>

        <div className="bg-[#313244]/60 p-3.5 rounded-xl border border-[#45475a]/50 flex items-center gap-3">
          <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-lg">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] text-[#a6adc8] uppercase font-bold">Sas Human-in-the-Loop</div>
            <div className="text-sm font-bold text-emerald-400">
              {uniqueSubmissions.filter(s => s.status === 'en_attente' || s.status === 'en_analyse').length} à modérer
            </div>
          </div>
        </div>

        <div className="bg-[#313244]/60 p-3.5 rounded-xl border border-[#45475a]/50 flex items-center gap-3">
          <div className="p-2 bg-amber-500/20 text-amber-400 rounded-lg">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[10px] text-[#a6adc8] uppercase font-bold">Dataset & Gouvernance</div>
            <div className="text-xs font-bold text-[#89b4fa]">4 états + Export JSONL ✓</div>
          </div>
        </div>
      </div>

      {/* Admin Moderation Queue OR Contributor Submissions */}
      {isAdmin && (
        <div className="bg-[#181825] p-5 rounded-xl border border-amber-500/30 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="text-sm font-bold text-amber-300 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" />
              <span>Sas de Modération Administrateur (4 états)</span>
            </h2>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setModerationTab('submissions')}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${moderationTab === 'submissions' ? 'bg-amber-500 text-[#11111b]' : 'bg-[#313244] text-[#cdd6f4]'}`}
              >
                Propositions ({uniqueSubmissions.filter(s => s.status === 'en_attente' || s.status === 'en_analyse').length})
              </button>
              <button
                type="button"
                onClick={() => setModerationTab('feedback')}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${moderationTab === 'feedback' ? 'bg-amber-500 text-[#11111b]' : 'bg-[#313244] text-[#cdd6f4]'}`}
              >
                Retours Chat ({feedbackItems.filter(f => f.status === 'new').length})
              </button>
              <button
                type="button"
                onClick={handleExportAdminJsonl}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1"
                title="Exporter le dataset R&D JSONL (entrée / critique / correction / validation / motif)"
              >
                <FileJson className="w-3.5 h-3.5" />
                <span>JSONL R&D</span>
              </button>
              <button
                type="button"
                onClick={refreshModerationData}
                disabled={isLoadingModeration}
                className="p-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#89b4fa]"
                title="Actualiser"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingModeration ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {moderationTab === 'submissions' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {(['all', 'en_attente', 'en_analyse', 'valide', 'rejete'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSubmissionStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-colors ${
                    submissionStatusFilter === st
                      ? 'bg-[#89b4fa] text-[#11111b]'
                      : 'bg-[#1e1e2e] text-[#a6adc8] hover:text-[#cdd6f4] border border-[#313244]'
                  }`}
                >
                  {st === 'all'
                    ? `Tous (${uniqueSubmissions.length})`
                    : `${SUBMISSION_STATUS_LABELS[st]} (${uniqueSubmissions.filter(s => s.status === st).length})`}
                </button>
              ))}
            </div>
          )}

          {moderationTab === 'submissions' ? (
            filteredSubmissions.length === 0 ? (
              <p className="text-xs text-[#a6adc8] italic">Aucune proposition dans cet état pour le moment.</p>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {filteredSubmissions.map((sub) => {
                  const canModerate = sub.status === 'en_attente' || sub.status === 'en_analyse';
                  const isEditingThis = editingSubId === sub.id && subEditDraft;
                  const isRejectingThis = rejectingSubId === sub.id;

                  return (
                    <div key={sub.id} className="p-3.5 rounded-xl bg-[#1e1e2e] border border-[#313244] space-y-2.5">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              sub.status === 'en_attente' ? 'bg-amber-500/20 text-amber-300'
                                : sub.status === 'en_analyse' ? 'bg-sky-500/20 text-sky-300'
                                : sub.status === 'valide' ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-red-500/20 text-red-300'
                            }`}>
                              {SUBMISSION_STATUS_LABELS[sub.status]}
                            </span>
                            <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/15 text-[#89b4fa] font-mono">{sub.category}</span>
                            {sub.instrument && sub.instrument !== 'aucun' && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/15 text-purple-300 font-semibold">
                                {getInstrumentLabel(sub.instrument)}
                              </span>
                            )}
                            {sub.etape_protocole && sub.etape_protocole !== 'transversal' && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-200 font-semibold">
                                {getEtapeLabel(sub.etape_protocole)}
                              </span>
                            )}
                            {typeof sub.judgeScore === 'number' && (
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                sub.judgeScore >= 78 ? 'bg-emerald-500/15 text-emerald-300' : sub.judgeScore >= 50 ? 'bg-amber-500/15 text-amber-300' : 'bg-red-500/15 text-red-300'
                              }`}>
                                Juge : {sub.judgeScore}/100
                              </span>
                            )}
                            <span className="text-[10px] text-[#a6adc8]">par {sub.authorName}</span>
                          </div>
                          <div className="text-xs font-bold text-[#cdd6f4] mt-1">{sub.title}</div>
                        </div>

                        {canModerate && (
                          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartSubmissionAnalysis(sub)}
                              disabled={busyModerationId === sub.id}
                              className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-[11px] font-bold flex items-center gap-1"
                              title="Analyser métadonnées, doublons et score Modèle-Juge"
                            >
                              <Scale className="w-3 h-3" />
                              <span>Analyser</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenSubEdit(sub)}
                              disabled={busyModerationId === sub.id}
                              className="px-2 py-1 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-[11px] font-bold flex items-center gap-1"
                              title="Corriger puis approuver (archive l'entrée originale pour l'apprentissage)"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Corriger</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApproveSubmission(sub, false)}
                              disabled={busyModerationId === sub.id}
                              className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Valider</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSubId(null);
                                setRejectingSubId(isRejectingThis ? null : sub.id);
                                setRejectMotif('');
                              }}
                              disabled={busyModerationId === sub.id}
                              className="px-2 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 text-[11px] font-bold flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Rejeter</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {sub.duplicateWarning && (
                        <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200">
                          <strong>Doublon / Conflit :</strong> {sub.duplicateWarning}
                        </div>
                      )}
                      {sub.preliminaryAnalysis && (
                        <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/25 text-[11px] text-sky-200">
                          <strong>Pré-analyse IA :</strong> {sub.preliminaryAnalysis}
                        </div>
                      )}

                      <p className="text-[11px] text-[#a6adc8] whitespace-pre-wrap">{sub.content}</p>

                      {sub.reviewNote && (
                        <div className="p-2 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#cdd6f4]">
                          <strong>Note / Motif admin :</strong> {sub.reviewNote}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        {sub.referenceImage && (
                          <button
                            type="button"
                            onClick={() => setLightboxImage({ src: sub.referenceImage!, title: sub.title })}
                            className="inline-flex items-center gap-2 p-1.5 rounded-lg bg-[#11111b] border border-[#313244] hover:border-amber-400/50 transition-colors cursor-pointer"
                          >
                            <img src={sub.referenceImage} alt={sub.title} className="w-12 h-12 rounded object-cover" />
                            <span className="text-[10px] text-amber-300 font-semibold pr-1">Image réf.</span>
                          </button>
                        )}
                        {sub.referenceAudio && (
                          <div className="p-1.5 rounded-lg bg-[#11111b] border border-[#313244] flex items-center gap-2">
                            <Music className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            <audio controls src={sub.referenceAudio} className="h-7 max-w-[220px]" />
                          </div>
                        )}
                        {sub.referenceVideoUrl && (
                          <a
                            href={sub.referenceVideoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#11111b] border border-[#313244] text-[11px] text-[#89b4fa] hover:underline"
                          >
                            <Film className="w-3.5 h-3.5" />
                            <span>Vidéo de référence</span>
                          </a>
                        )}
                      </div>

                      {isEditingThis && subEditDraft && (
                        <div className="p-3 rounded-xl bg-[#11111b] border border-[#89b4fa]/40 space-y-2.5">
                          <div className="text-[11px] font-bold text-[#89b4fa]">
                            Corriger puis Approuver (l’original sera conservé dans le dataset JSONL)
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={subEditDraft.title}
                              onChange={(e) => setSubEditDraft({ ...subEditDraft, title: e.target.value })}
                              className="p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4]"
                              placeholder="Titre corrigé"
                            />
                            <select
                              value={subEditDraft.instrument}
                              onChange={(e) => setSubEditDraft({ ...subEditDraft, instrument: e.target.value as KemanInstrumentTag })}
                              className="p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4]"
                            >
                              {INSTRUMENT_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>{opt.label}</option>
                              ))}
                            </select>
                            <select
                              value={subEditDraft.etape_protocole}
                              onChange={(e) => setSubEditDraft({ ...subEditDraft, etape_protocole: e.target.value as ProtocoleEtapeTag })}
                              className="p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4]"
                            >
                              {PROTOCOLE_ETAPE_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>{opt.label}</option>
                              ))}
                            </select>
                          </div>
                          <textarea
                            rows={4}
                            value={subEditDraft.content}
                            onChange={(e) => setSubEditDraft({ ...subEditDraft, content: e.target.value })}
                            className="w-full p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-xs font-mono text-[#cdd6f4]"
                          />
                          <input
                            type="text"
                            value={subEditDraft.reviewNote}
                            onChange={(e) => setSubEditDraft({ ...subEditDraft, reviewNote: e.target.value })}
                            className="w-full p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4]"
                            placeholder="Note de correction admin..."
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => { setEditingSubId(null); setSubEditDraft(null); }}
                              className="px-2.5 py-1 rounded-lg bg-[#313244] text-[#cdd6f4] text-[11px]"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApproveSubmission(sub, true)}
                              disabled={busyModerationId === sub.id}
                              className="px-3 py-1 rounded-lg bg-emerald-500 text-[#11111b] text-[11px] font-bold"
                            >
                              Corriger & Valider
                            </button>
                          </div>
                        </div>
                      )}

                      {isRejectingThis && (
                        <div className="p-3 rounded-xl bg-[#11111b] border border-red-500/40 space-y-2">
                          <label className="block text-[11px] font-bold text-red-300">
                            Motif court de rejet (obligatoire — conservé pour l’apprentissage IA) :
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={rejectMotif}
                              onChange={(e) => setRejectMotif(e.target.value)}
                              placeholder="Ex: Confusion kora/xalam, posture inexacte, doublon existant..."
                              className="flex-1 p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4]"
                            />
                            <button
                              type="button"
                              onClick={() => handleConfirmRejectSubmission(sub)}
                              disabled={busyModerationId === sub.id}
                              className="px-3 py-1.5 rounded-lg bg-red-500 text-white text-[11px] font-bold"
                            >
                              Confirmer rejet
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : uniqueFeedbackItems.length === 0 ? (
            <p className="text-xs text-[#a6adc8] italic">Aucun retour chat enregistré pour le moment.</p>
          ) : (
            <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
              {uniqueFeedbackItems.map((fb) => (
                <div key={fb.id} className="p-3.5 rounded-xl bg-[#1e1e2e] border border-[#313244] space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      {fb.rating === 'up' ? (
                        <ThumbsUp className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <ThumbsDown className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span className="text-xs font-bold text-[#cdd6f4]">{fb.authorName}</span>
                      <span className="text-[10px] text-[#a6adc8] font-mono">{fb.status}</span>
                    </div>
                    {fb.status === 'new' && (
                      <div className="flex items-center gap-1.5">
                        {fb.correctionNote && (
                          <button
                            type="button"
                            onClick={() => handlePromoteFeedback(fb)}
                            disabled={busyModerationId === fb.id}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold"
                          >
                            Promouvoir en fiche
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleMarkFeedbackReviewed(fb.id)}
                          disabled={busyModerationId === fb.id}
                          className="px-2.5 py-1 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-[11px]"
                        >
                          Marquer lu
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="text-[11px] text-[#a6adc8]"><strong className="text-[#cdd6f4]">Question :</strong> {fb.userPrompt}</div>
                  {fb.correctionNote && (
                    <div className="text-[11px] text-amber-200 bg-amber-500/10 p-2 rounded-lg border border-amber-500/20">
                      <strong>Correction proposée :</strong> {fb.correctionNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isVerified && !isAdmin && uniqueSubmissions.length > 0 && (
        <div className="bg-[#181825] p-4 rounded-xl border border-[#313244] space-y-2.5">
          <h2 className="text-xs font-bold text-[#89b4fa] flex items-center gap-2">
            <Clock className="w-4 h-4" />
            <span>Mes Propositions Envoyées ({uniqueSubmissions.length})</span>
          </h2>
          <div className="space-y-2 max-h-[220px] overflow-y-auto">
            {uniqueSubmissions.map(sub => (
              <div key={sub.id} className="p-2.5 rounded-xl bg-[#1e1e2e] border border-[#313244] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#cdd6f4] truncate">{sub.title}</div>
                  <div className="text-[10px] text-[#a6adc8]">
                    {sub.status === 'en_attente'
                      ? '⏳ En attente de validation admin'
                      : sub.status === 'en_analyse'
                        ? '🔎 En cours d’analyse par l’administrateur'
                        : sub.status === 'valide'
                          ? '✓ Validé dans Keman AI'
                          : `✕ Rejeté${sub.reviewNote ? ` : ${sub.reviewNote}` : ''}`}
                  </div>
                </div>
                {sub.status === 'en_attente' && (
                  <button
                    type="button"
                    onClick={() => handleWithdrawSubmission(sub.id)}
                    disabled={busyModerationId === sub.id}
                    className="px-2 py-1 rounded-lg bg-red-500/20 text-red-300 text-[10px] font-bold shrink-0"
                  >
                    Retirer
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Export & Import Transfer Bar */}
      <div className="bg-[#181825] p-4 rounded-xl border border-[#313244] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#89b4fa] flex items-center gap-2">
              <Download className="w-4 h-4 text-[#89b4fa]" />
              <span>Exporter ou Importer la Base</span>
            </h2>
            <p className="text-[11px] text-[#a6adc8]">
              Transférez vos connaissances vers VoxArt Pro X ou toute autre application (JSON complet ou Markdown universel).
            </p>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-[#cdd6f4] cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={includeDoctrineInExport}
              onChange={(e) => setIncludeDoctrineInExport(e.target.checked)}
              className="rounded border-[#45475a] bg-[#313244] text-[#89b4fa] focus:ring-0"
            />
            <span>Inclure la doctrine intégrée (6 modules)</span>
          </label>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 ${isAdmin ? 'lg:grid-cols-4' : ''} gap-2.5`}>
          {isAdmin && (
            <button
              type="button"
              onClick={handleInstallKemanStarterPack}
              disabled={isInstallingPack}
              className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600/80 to-purple-600/80 hover:opacity-90 border border-indigo-400/40 text-white text-xs font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isInstallingPack ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {isInstallingPack
                  ? 'Installation...'
                  : missingStarterCount > 0 && missingStarterCount < KEMAN_STARTER_KNOWLEDGE_PACK.length
                    ? `Mettre à jour le Pack (+${missingStarterCount} fiche(s))`
                    : `Pack Keman AI (${KEMAN_STARTER_KNOWLEDGE_PACK.length} fiches)`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-2.5 rounded-xl bg-[#313244] hover:bg-[#45475a] border border-[#89b4fa]/30 text-[#89b4fa] text-xs font-bold transition-all flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>Exporter JSON (App)</span>
          </button>

          <button
            type="button"
            onClick={handleExportMarkdown}
            className="px-3.5 py-2.5 rounded-xl bg-[#313244] hover:bg-[#45475a] border border-emerald-500/30 text-emerald-300 text-xs font-bold transition-all flex items-center justify-center gap-2"
          >
            <FileText className="w-4 h-4" />
            <span>Exporter Markdown (.md)</span>
          </button>

          {isAdmin && (
            <label className={`cursor-pointer px-3.5 py-2.5 rounded-xl bg-[#313244] hover:bg-[#45475a] border border-amber-500/30 text-amber-300 text-xs font-bold transition-all flex items-center justify-center gap-2 ${isImportingJson ? 'opacity-60 pointer-events-none' : ''}`}>
              {isImportingJson ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>{isImportingJson ? 'Importation...' : 'Importer JSON'}</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                disabled={isImportingJson}
                className="hidden"
              />
            </label>
          )}
        </div>
      </div>

      {/* Upload & Index / Propose Form */}
      <form onSubmit={handleIndexDocument} className="bg-[#181825] p-5 rounded-xl border border-[#313244] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#89b4fa] flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#89b4fa]" />
            <span>{isAdmin ? 'Ajouter & Indexer une Fiche Officielle' : 'Proposer un Savoir pour Keman AI'}</span>
          </h2>
          <div className="flex items-center gap-2 flex-wrap">
            <label className="cursor-pointer px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border border-amber-400/40">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>🖼️ Image réf.</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={handleReferenceImageUpload}
                className="hidden"
              />
            </label>
            <label className={`cursor-pointer px-3 py-1.5 bg-purple-500/15 hover:bg-purple-500/25 text-purple-300 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border border-purple-400/40 ${isCompressingAudio ? 'opacity-60 pointer-events-none' : ''}`}>
              <Music className="w-3.5 h-3.5" />
              <span>{isCompressingAudio ? 'Compression...' : '🎵 Audio réf.'}</span>
              <input
                type="file"
                accept="audio/*"
                onChange={handleReferenceAudioUpload}
                disabled={isCompressingAudio}
                className="hidden"
              />
            </label>
            <label className="cursor-pointer px-3 py-1.5 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 border border-[#89b4fa]/30">
              <FileText className="w-3.5 h-3.5" />
              <span>📂 Fichier texte</span>
              <input
                type="file"
                accept=".txt,.md"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {docReferenceImage && (
          <div className="p-3 rounded-xl bg-[#11111b] border border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setLightboxImage({ src: docReferenceImage, title: docTitle || 'Image de référence' })}
                className="w-16 h-16 rounded-lg overflow-hidden border border-[#45475a] shrink-0 bg-black cursor-pointer hover:opacity-90"
                title="Agrandir l'image"
              >
                <img src={docReferenceImage} alt="Référence sélectionnée" className="w-full h-full object-cover" />
              </button>
              <div className="min-w-0 space-y-0.5">
                <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  <span>Image de référence prête pour Keman AI</span>
                </div>
                <p className="text-[11px] text-[#a6adc8]">
                  {isAnalyzingImage
                    ? 'Analyse visuelle en cours via Gemini Vision...'
                    : 'Compressée (< 155 Ko) et visible par Keman AI lors des discussions.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isAnalyzingImage}
                onClick={() => void analyzeReferenceDataUrl(docReferenceImage)}
                className="px-2.5 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${isAnalyzingImage ? 'animate-spin' : ''}`} />
                <span>{isAnalyzingImage ? 'Analyse...' : 'Analyser'}</span>
              </button>
              <button
                type="button"
                onClick={() => setDocReferenceImage(null)}
                className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300 cursor-pointer"
                title="Retirer l'image"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {docReferenceAudio && (
          <div className="p-3 rounded-xl bg-[#11111b] border border-purple-400/35 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <Music className="w-4 h-4 text-purple-300 shrink-0" />
              <audio controls src={docReferenceAudio} className="h-8 flex-1 max-w-md" />
            </div>
            <button
              type="button"
              onClick={() => setDocReferenceAudio(null)}
              className="p-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/30 text-red-300"
              title="Retirer l'audio"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Titre du Document :</label>
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Ex: Facture instrumentale du Sabar Nder"
              className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Catégorie Doctrinale :</label>
            <select
              value={docCategory}
              onChange={(e) => setDocCategory(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
            >
              <option value="axes">⚡ Axes Fondateurs</option>
              <option value="organologie">🎸 Organologie (Instruments)</option>
              <option value="vestimentaire">👘 Corpus Vestimentaire</option>
              <option value="bogolan">⬛ Matrice Bogolan</option>
              <option value="attaya">☕ Rituel de l'Attaya</option>
              <option value="contes">📖 Contes & Scénarios</option>
              <option value="prompt_templates">📐 Templates Prompts</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Instrument Cible :</label>
            <select
              value={docInstrument}
              onChange={(e) => setDocInstrument(e.target.value as KemanInstrumentTag)}
              className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
            >
              {INSTRUMENT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Étape du Protocole (4 étapes) :</label>
            <select
              value={docEtape}
              onChange={(e) => setDocEtape(e.target.value as ProtocoleEtapeTag)}
              className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
            >
              {PROTOCOLE_ETAPE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Courte Vidéo de Référence (URL HTTPS optionnelle) :</label>
            <input
              type="url"
              value={docReferenceVideoUrl}
              onChange={(e) => setDocReferenceVideoUrl(e.target.value)}
              placeholder="https://... (courte démo geste, posture ou jeu)"
              className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#a6adc8] mb-1">Contenu texte ou Markdown :</label>
          <textarea
            rows={4}
            value={docContent}
            onChange={(e) => setDocContent(e.target.value)}
            placeholder="Collez le texte culturel ou importez une image/un audio de référence ci-dessus..."
            className="w-full p-3 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs font-mono focus:outline-none focus:border-[#89b4fa]"
          />
        </div>

        {preAnalysisResult && (
          <div className="p-3 rounded-xl bg-[#11111b] border border-sky-500/35 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-bold text-sky-300 flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5" />
                <span>Pré-analyse & Modèle-Juge Culturel</span>
              </span>
              {typeof preAnalysisResult.judgeScore === 'number' && (
                <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                  preAnalysisResult.judgeScore >= 78
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : preAnalysisResult.judgeScore >= 50
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-red-500/20 text-red-300'
                }`}>
                  Conformité : {preAnalysisResult.judgeScore}/100 ({preAnalysisResult.judgeVerdict || 'évalué'})
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#cdd6f4]">{preAnalysisResult.summary}</p>
            {preAnalysisResult.duplicateWarning && (
              <div className="text-[11px] text-amber-300">⚠️ {preAnalysisResult.duplicateWarning}</div>
            )}
            {preAnalysisResult.conflictWarning && (
              <div className="text-[11px] text-red-300">⚡ Conflit doctrinal : {preAnalysisResult.conflictWarning}</div>
            )}
            {preAnalysisResult.suggestions.length > 0 && (
              <ul className="list-disc pl-4 text-[11px] text-[#a6adc8] space-y-0.5">
                {preAnalysisResult.suggestions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={handleRunPreliminaryAnalysis}
            disabled={isPreAnalyzing || !docTitle.trim() || !docContent.trim()}
            className="sm:w-auto px-4 py-3 rounded-xl bg-[#313244] hover:bg-[#45475a] border border-sky-400/35 text-sky-300 font-bold text-xs transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isPreAnalyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scale className="w-4 h-4" />}
            <span>{isPreAnalyzing ? 'Audit IA...' : 'Pré-analyser & Juge IA'}</span>
          </button>
          <button
            type="submit"
            disabled={isUploading}
            className="flex-1 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:opacity-90 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2"
          >
            {isUploading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>
              {isUploading
                ? 'Envoi en cours...'
                : !isVerified
                  ? '🔐 Se connecter avec Google pour proposer'
                  : isAdmin
                    ? '🚀 Publier dans Keman AI (Admin)'
                    : '📩 Proposer cette fiche (Validation Admin)'}
            </span>
          </button>
        </div>
      </form>

      {/* RAG Test Sandbox */}
      <div className="bg-[#181825] p-5 rounded-xl border border-[#313244] space-y-3">
        <h2 className="text-sm font-bold text-[#89b4fa] flex items-center gap-2">
          <Search className="w-4 h-4 text-[#89b4fa]" />
          <span>Testeur de Requête Sémantique RAG</span>
        </h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleTestRagQuery()}
            placeholder="Posez une question sur la doctrine (ex: kora, sabar, tama, attaya...)"
            className="flex-1 p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
          />
          <button
            type="button"
            onClick={handleTestRagQuery}
            disabled={isTestingRag}
            className="px-4 py-2.5 bg-[#89b4fa] text-[#11111b] font-bold text-xs rounded-xl hover:bg-[#b4befe] transition-all flex items-center gap-1.5"
          >
            {isTestingRag ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Tester</span>
          </button>
        </div>

        {testResult && (
          <div className="p-3 bg-[#1e1e2e] rounded-xl border border-[#45475a] text-xs font-mono text-[#a6e3a1] whitespace-pre-wrap">
            {testResult}
          </div>
        )}
      </div>

      {/* Existing Chunks List */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#89b4fa] flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#89b4fa]" />
            <span>Base Documentaire Validée ({filteredChunks.length})</span>
          </h2>
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={filterInstrument}
              onChange={(e) => setFilterInstrument(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-[#313244] border border-[#45475a] text-[11px] text-[#cdd6f4]"
            >
              <option value="all">Tous instruments</option>
              {INSTRUMENT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.shortLabel}</option>
              ))}
            </select>
            <select
              value={filterEtape}
              onChange={(e) => setFilterEtape(e.target.value)}
              className="px-2.5 py-1 rounded-lg bg-[#313244] border border-[#45475a] text-[11px] text-[#cdd6f4]"
            >
              <option value="all">Toutes étapes</option>
              {PROTOCOLE_ETAPE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.shortLabel}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={fetchKnowledgeChunks}
              disabled={isLoading}
              className="px-3 py-1 bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-8 text-xs text-[#a6adc8]">Chargement de la base Firestore...</div>
        ) : filteredChunks.length === 0 ? (
          <div className="text-center py-8 text-xs text-[#a6adc8] italic">Aucun document trouvé dans la base de connaissance.</div>
        ) : (
          <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
            {filteredChunks.map(chunk => (
              <div key={chunk.id} className="p-3 bg-[#181825] rounded-xl border border-[#313244] hover:border-[#45475a] transition-colors flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 overflow-hidden min-w-0 flex-1">
                  {chunk.referenceImage && (
                    <button
                      type="button"
                      onClick={() => setLightboxImage({ src: chunk.referenceImage!, title: chunk.title })}
                      className="w-12 h-12 rounded-lg overflow-hidden border border-amber-400/35 bg-black shrink-0 cursor-pointer hover:scale-105 transition-transform"
                      title="Voir l'image de référence"
                    >
                      <img src={chunk.referenceImage} alt={chunk.title} className="w-full h-full object-cover" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openChunkReader(chunk)}
                    className="space-y-1 overflow-hidden min-w-0 text-left flex-1 cursor-pointer group"
                    title="Cliquer pour lire toute la fiche"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded text-[10px] bg-blue-500/20 text-blue-300 font-bold uppercase">{chunk.category}</span>
                      {chunk.instrument && chunk.instrument !== 'aucun' && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/15 text-purple-300 font-semibold">
                          {getInstrumentLabel(chunk.instrument)}
                        </span>
                      )}
                      {chunk.etape_protocole && chunk.etape_protocole !== 'transversal' && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-300 font-semibold">
                          {getEtapeLabel(chunk.etape_protocole)}
                        </span>
                      )}
                      {chunk.referenceImage && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/15 text-amber-300 font-semibold">🖼️</span>
                      )}
                      {chunk.referenceAudio && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/15 text-purple-300 font-semibold">🎵</span>
                      )}
                      {chunk.referenceVideoUrl && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-sky-500/15 text-sky-300 font-semibold">🎬</span>
                      )}
                      <span className="text-xs font-bold text-[#cdd6f4] group-hover:text-[#89b4fa] truncate transition-colors" title={chunk.title}>{chunk.title}</span>
                    </div>
                    <p className="text-[11px] text-[#a6adc8] line-clamp-2 font-mono">{chunk.content}</p>
                  </button>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openChunkReader(chunk)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#89b4fa] text-[11px] font-semibold flex items-center gap-1 transition-all cursor-pointer"
                    title="Lire le texte complet"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Lire</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => handleDeleteChunk(chunk.id)}
                      className="p-1.5 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-all cursor-pointer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <KemanSealIntroModal isOpen={showSealIntro} onClose={() => setShowSealIntro(false)} />

      {readingChunk && (
        <div
          className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setReadingChunk(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-[#181825] border border-[#45475a] rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[#313244] bg-[#1e1e2e]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2 py-0.5 rounded text-[10px] bg-blue-500/20 text-blue-300 font-bold uppercase shrink-0">
                  {readingChunk.category}
                </span>
                <h3 className="text-sm font-bold text-[#cdd6f4] truncate" title={readingChunk.title}>
                  {readingChunk.title}
                </h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(`${readingChunk.title}\n\n${readingChunk.content}`);
                    addToast(ok ? "Contenu de la fiche copié !" : "Impossible de copier.", ok ? "success" : "error");
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copier</span>
                </button>
                {isAdmin && !isEditingChunk && (
                  <button
                    type="button"
                    onClick={() => setIsEditingChunk(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Modifier</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReadingChunk(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-[#a6adc8] hover:text-white cursor-pointer"
                  title="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                {readingChunk.instrument && readingChunk.instrument !== 'aucun' && (
                  <span className="px-2 py-0.5 rounded text-[10px] bg-purple-500/15 text-purple-300 font-bold">
                    {getInstrumentLabel(readingChunk.instrument, false)}
                  </span>
                )}
                {readingChunk.etape_protocole && (
                  <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/15 text-emerald-300 font-bold">
                    {getEtapeLabel(readingChunk.etape_protocole, false)}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded text-[10px] bg-[#313244] text-[#a6adc8] font-mono">
                  Source : {getSourceLabel(readingChunk.source)}
                </span>
              </div>

              {readingChunk.referenceImage && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#11111b] border border-amber-400/30">
                  <button
                    type="button"
                    onClick={() => setLightboxImage({ src: readingChunk.referenceImage!, title: readingChunk.title })}
                    className="w-20 h-20 rounded-lg overflow-hidden border border-amber-400/40 bg-black shrink-0 cursor-pointer hover:scale-105 transition-transform"
                  >
                    <img src={readingChunk.referenceImage} alt={readingChunk.title} className="w-full h-full object-cover" />
                  </button>
                  <div className="text-[11px] text-[#a6adc8]">
                    <div className="font-bold text-amber-300">Image de référence associée</div>
                    <div>Cliquez sur la miniature pour l'agrandir en plein format.</div>
                  </div>
                </div>
              )}

              {readingChunk.referenceAudio && (
                <div className="p-2.5 rounded-xl bg-[#11111b] border border-purple-400/30 flex items-center gap-3">
                  <Music className="w-4 h-4 text-purple-300 shrink-0" />
                  <audio controls src={readingChunk.referenceAudio} className="h-8 flex-1" />
                </div>
              )}

              {readingChunk.referenceVideoUrl && (
                <a
                  href={readingChunk.referenceVideoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#11111b] border border-sky-400/30 text-xs text-sky-300 hover:underline"
                >
                  <Film className="w-4 h-4" />
                  <span>Ouvrir la vidéo de référence</span>
                </a>
              )}

              {isEditingChunk && isAdmin ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">Titre</label>
                      <input
                        type="text"
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">Catégorie</label>
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
                      >
                        <option value="axes">⚡ Axes Fondateurs</option>
                        <option value="organologie">🎸 Organologie (Instruments)</option>
                        <option value="vestimentaire">👘 Corpus Vestimentaire</option>
                        <option value="bogolan">⬛ Matrice Bogolan</option>
                        <option value="attaya">☕ Rituel de l'Attaya</option>
                        <option value="contes">📖 Contes & Scénarios</option>
                        <option value="prompt_templates">📐 Templates Prompts</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">Instrument</label>
                      <select
                        value={editInstrument}
                        onChange={(e) => setEditInstrument(e.target.value as KemanInstrumentTag)}
                        className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
                      >
                        {INSTRUMENT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">Étape du Protocole</label>
                      <select
                        value={editEtape}
                        onChange={(e) => setEditEtape(e.target.value as ProtocoleEtapeTag)}
                        className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa]"
                      >
                        {PROTOCOLE_ETAPE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#a6adc8] mb-1">Contenu complet</label>
                    <textarea
                      rows={12}
                      value={editContent}
                      onChange={(e) => setEditContent(e.target.value)}
                      className="w-full p-3 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] text-xs font-mono leading-relaxed focus:outline-none focus:border-[#89b4fa]"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditTitle(readingChunk.title);
                        setEditCategory(readingChunk.category);
                        setEditInstrument(readingChunk.instrument || 'aucun');
                        setEditEtape(readingChunk.etape_protocole || 'transversal');
                        setEditContent(readingChunk.content);
                        setIsEditingChunk(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-xs font-semibold cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveChunkEdit}
                      disabled={isSavingChunkEdit}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#11111b] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {isSavingChunkEdit ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      <span>{isSavingChunkEdit ? 'Enregistrement...' : 'Enregistrer'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] whitespace-pre-wrap leading-relaxed font-sans select-text">
                  {readingChunk.content}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {lightboxImage && (
        <div
          className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-lg w-full bg-[#181825] border border-amber-400/40 rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-[#313244]">
              <span className="text-xs font-bold text-amber-300 truncate">{lightboxImage.title}</span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-[#a6adc8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 bg-black flex items-center justify-center max-h-[75vh]">
              <img src={lightboxImage.src} alt={lightboxImage.title} className="max-h-[70vh] max-w-full object-contain rounded-lg" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
