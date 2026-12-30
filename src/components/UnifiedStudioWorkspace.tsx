/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { 
  Bot, Send, Sparkles, Image as ImageIcon, Film, Music, Volume2, 
  Save, Copy, Check, RefreshCw, Paperclip, X, Mic, RotateCcw,
  Square, Settings, FolderPlus, BookOpen, ThumbsUp, ThumbsDown, MessageSquarePlus, LogIn, LogOut,
  Globe, ExternalLink, FolderSearch, WifiOff, FileText, Unlock
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';
import { authFetch, apiAuthStore, safeJsonResponse } from '../services/apiAuth';
import { loadKnowledgeChunks, retrieveKnowledgeContext } from '../services/knowledgeRag';
import {
  answerWithOfflineKeman,
  gatherLocalDocumentsForOnlineChat,
  hasDeviceSearchSupport,
  hasPhoneAllFilesAccess,
  isNaturalDocumentSearchOrReadQuery,
  openPhoneFile,
  readPhoneDocumentText,
  requestPhoneAllFilesAccess,
  tryExecuteChatSaveCommand,
  type LocalDocumentPromptContext,
  type OfflineDeviceFileResult,
  type OfflineKemanTrace,
} from '../services/offlineKemanEngine';
import { useFirebaseAuth } from '../firebase';
import { submitKemanFeedback, submitKnowledgeProposal } from '../services/kemanModeration';
import { KEMAN_SEAL_IMAGE_URL, KEMAN_SEAL_ANIMATED_GIF_URL } from '../utils/kemanSeal';
import { KemanSealIntroModal } from './KemanSealIntroModal';
import { compressReferenceImageFile } from '../utils/referenceImage';
import {
  getEtapeLabel,
  getInstrumentLabel,
  PROTOCOLE_ETAPE_OPTIONS,
  type ProtocoleEtapeTag,
} from '../types/knowledge';
import {
  getDefaultAttachmentPrompt,
  inferSuggestedTitleFromAnalysis,
  readChatMediaAttachment,
  type KemanMediaAttachment,
} from '../utils/mediaAttachment';

export interface AgentTraceInfo {
  ragSources?: Array<{
    title: string;
    category: string;
    instrument?: string;
    etape_protocole?: string;
    source?: string;
    score?: number;
  }>;
  webSources?: Array<{ url: string; title?: string }>;
  toolsInvoked?: string[];
  protocolStep?: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  content: string;
  attachment?: KemanMediaAttachment;
  agentTrace?: AgentTraceInfo;
  offlineTrace?: OfflineKemanTrace;
}

interface UnifiedStudioWorkspaceProps {
  currentText: string;
  setCurrentText: (text: string) => void;
  apiKey?: string;
  onOpenSettings?: () => void;
  addToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
  library: Record<string, any>;
  onSaveToLibrary: (project: string, category: 'audios' | 'texts' | 'videos', name: string, data: string) => void;
  onPreviewTTS: () => void;
  onPreviewMix: () => void;
  isGenerating: boolean;
  currentAudioUrl: string | null;
  onSpeakText?: (text: string) => void;
  onTransferToVocalStudio?: (text: string) => void;
  onSwitchToStudio?: () => void;
}

export const UnifiedStudioWorkspace: React.FC<UnifiedStudioWorkspaceProps> = ({
  currentText,
  setCurrentText,
  apiKey,
  onOpenSettings,
  addToast,
  library,
  onSaveToLibrary,
  isGenerating,
  currentAudioUrl,
  onSpeakText,
  onTransferToVocalStudio,
  onSwitchToStudio
}) => {
  // Start with clean discussion space (no verbose agent presentation wall)
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [showSealIntro, setShowSealIntro] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [attachment, setAttachment] = useState<KemanMediaAttachment | null>(null);
  
  // Discrete state for message actions
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [useKnowledgeBase, setUseKnowledgeBase] = useState<boolean>(() => {
    try {
      return localStorage.getItem('voxart_use_knowledge_base') !== 'false';
    } catch {
      return true;
    }
  });
  const [enableWebSearch, setEnableWebSearch] = useState<boolean>(() => {
    try {
      return localStorage.getItem('voxart_enable_web_search') !== 'false';
    } catch {
      return true;
    }
  });
  const [protocolStep, setProtocolStep] = useState<'auto' | ProtocoleEtapeTag>('auto');

  const { isVerified, isAdmin, displayName, signInWithGoogle, signOutUser } = useFirebaseAuth();
  const [feedbackRatings, setFeedbackRatings] = useState<Record<number, 'up' | 'down'>>({});
  const [correctionIdx, setCorrectionIdx] = useState<number | null>(null);
  const [correctionTitle, setCorrectionTitle] = useState('');
  const [correctionCategory, setCorrectionCategory] = useState('axes');
  const [correctionNote, setCorrectionNote] = useState('');
  const [alsoProposeCard, setAlsoProposeCard] = useState(true);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );
  const [allFilesGranted, setAllFilesGranted] = useState<boolean>(() =>
    hasPhoneAllFilesAccess()
  );
  const hasApkSearch = hasDeviceSearchSupport();

  useEffect(() => {
    const syncNetworkAndPerms = () => {
      setIsOffline(typeof navigator !== 'undefined' ? navigator.onLine === false : false);
      setAllFilesGranted(hasPhoneAllFilesAccess());
    };
    syncNetworkAndPerms();
    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      void loadKnowledgeChunks().catch(() => {});
    }
    window.addEventListener('online', syncNetworkAndPerms);
    window.addEventListener('offline', syncNetworkAndPerms);
    window.addEventListener('focus', syncNetworkAndPerms);
    window.addEventListener('voxart-android-resume', syncNetworkAndPerms);
    return () => {
      window.removeEventListener('online', syncNetworkAndPerms);
      window.removeEventListener('offline', syncNetworkAndPerms);
      window.removeEventListener('focus', syncNetworkAndPerms);
      window.removeEventListener('voxart-android-resume', syncNetworkAndPerms);
    };
  }, []);

  const toggleKnowledgeBase = () => {
    setUseKnowledgeBase(prev => {
      const next = !prev;
      try {
        localStorage.setItem('voxart_use_knowledge_base', String(next));
      } catch {}
      addToast(
        next ? 'Base de Connaissance activée pour la discussion.' : 'Base de Connaissance désactivée pour la discussion.',
        'info'
      );
      return next;
    });
  };

  const toggleWebSearch = () => {
    setEnableWebSearch(prev => {
      const next = !prev;
      try {
        localStorage.setItem('voxart_enable_web_search', String(next));
      } catch {}
      addToast(
        next ? 'Veille web en temps réel activée.' : 'Veille web coupée (base interne prioritaire uniquement).',
        'info'
      );
      return next;
    });
  };

  const getPrecedingUserMessage = (modelMsgIndex: number): ChatMessage | null => {
    for (let i = modelMsgIndex - 1; i >= 0; i--) {
      if (messages[i]?.role === 'user') {
        return messages[i];
      }
    }
    return null;
  };

  const getPrecedingUserPrompt = (modelMsgIndex: number): string => {
    return getPrecedingUserMessage(modelMsgIndex)?.content || 'Question Keman AI';
  };

  const ensureContributorSignedIn = async (): Promise<boolean> => {
    if (isVerified) return true;
    try {
      const user = await signInWithGoogle();
      if (!user.emailVerified) {
        addToast('Veuillez utiliser un compte Google vérifié.', 'error');
        return false;
      }
      addToast('Connecté avec Google ! Tu peux maintenant enrichir Keman AI.', 'success');
      return true;
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user') {
        addToast('Connexion Google annulée ou bloquée.', 'info');
      }
      return false;
    }
  };

  const handleQuickFeedback = async (idx: number, modelReply: string, rating: 'up' | 'down') => {
    if (rating === 'down') {
      setCorrectionIdx(prev => (prev === idx ? null : idx));
      const userPrompt = getPrecedingUserPrompt(idx);
      setCorrectionTitle(`Précision : ${userPrompt.slice(0, 60)}`);
      return;
    }

    const ok = await ensureContributorSignedIn();
    if (!ok) return;
    try {
      await submitKemanFeedback({
        rating: 'up',
        userPrompt: getPrecedingUserPrompt(idx),
        modelReply,
        ...(protocolStep !== 'auto' ? { etape_protocole: protocolStep } : {}),
      });
      setFeedbackRatings(prev => ({ ...prev, [idx]: 'up' }));
      addToast('Merci ! Avis positif enregistré pour Keman AI.', 'success');
    } catch (err: any) {
      addToast(err?.message || "Impossible d'enregistrer votre avis.", 'error');
    }
  };

  const handleSubmitCorrection = async (idx: number, modelReply: string) => {
    if (correctionNote.trim().length < 5) {
      addToast('Écris au moins quelques mots pour préciser la correction.', 'info');
      return;
    }
    const ok = await ensureContributorSignedIn();
    if (!ok) return;

    setIsSubmittingFeedback(true);
    const userPrompt = getPrecedingUserPrompt(idx);
    try {
      await submitKemanFeedback({
        rating: 'down',
        userPrompt,
        modelReply,
        correctionNote: correctionNote.trim(),
        ...(protocolStep !== 'auto' ? { etape_protocole: protocolStep } : {}),
      });

      let referenceImage: string | undefined;
      const precedingAtt = getPrecedingUserMessage(idx)?.attachment;
      if (precedingAtt && precedingAtt.type === 'image' && alsoProposeCard) {
        try {
          const res = await fetch(`data:${precedingAtt.mimeType};base64,${precedingAtt.data}`);
          const blob = await res.blob();
          const imgFile = new File([blob], precedingAtt.name || 'reference.jpg', {
            type: precedingAtt.mimeType || 'image/jpeg',
          });
          const compressed = await compressReferenceImageFile(imgFile);
          referenceImage = compressed.dataUrl;
        } catch {
          // Proceed without attaching reference image if compression fails
        }
      }

      let proposed = false;
      if (alsoProposeCard && correctionNote.trim().length >= 10) {
        await submitKnowledgeProposal({
          title: correctionTitle.trim() || `Correction : ${userPrompt.slice(0, 50)}`,
          category: correctionCategory,
          ...(protocolStep !== 'auto' ? { etape_protocole: protocolStep } : {}),
          content: correctionNote.trim(),
          sourceType: 'correction',
          ...(referenceImage ? { referenceImage } : {}),
          originalQuestion: userPrompt,
          aiReply: modelReply,
        });
        proposed = true;
      }

      setFeedbackRatings(prev => ({ ...prev, [idx]: 'down' }));
      setCorrectionIdx(null);
      setCorrectionNote('');
      setCorrectionTitle('');
      addToast(
        proposed
          ? 'Fiche pré-remplie envoyée dans la file de validation administrateur !'
          : 'Retour enregistré pour améliorer Keman AI. Merci !',
        'success'
      );
    } catch (err: any) {
      addToast(err?.message || "Erreur lors de l'envoi du retour.", 'error');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const handleOpenSaveAsKnowledgeCard = (idx: number, modelReply: string) => {
    const prevUser = getPrecedingUserMessage(idx);
    const suggested = inferSuggestedTitleFromAnalysis(
      modelReply,
      prevUser?.content || '',
      prevUser?.attachment?.name
    );
    setCorrectionIdx(prev => (prev === idx ? null : idx));
    setCorrectionTitle(suggested.title);
    setCorrectionCategory(suggested.category);
    setCorrectionNote(modelReply.trim());
    setAlsoProposeCard(true);
  };

  // Save Modal state
  const [selectedProject, setSelectedProject] = useState<string>(Object.keys(library)[0] || 'Projet_Principal');
  const [saveCategory, setSaveCategory] = useState<'texts' | 'audios' | 'videos'>('texts');
  const [saveItemName, setSaveItemName] = useState('Production_RidiaLArt');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [contentToSave, setContentToSave] = useState<{ type: string; title: string; data: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Extract prompt from code blocks or explicit prompt tags
  const extractPrompt = (content: string): string | null => {
    const codeMatch = content.match(/```(?:prompt|english|text)?\n([\s\S]*?)```/i);
    if (codeMatch) return codeMatch[1].trim();

    const inlineMatch = content.match(/(?:Prompt(?:\s+Image|\s+Fixe|\s+Google\s+Flow)?\s*:)\s*([^\n]+(?:\n[^\n]+)*)/i);
    if (inlineMatch) return inlineMatch[1].trim();

    return null;
  };

  interface ContentBlock {
    type: 'text' | 'code';
    lang?: string;
    content: string;
  }

  // Parse message into text segments and code blocks for clean Gemini rendering
  const parseContentBlocks = (content: string): ContentBlock[] => {
    const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    const blocks: ContentBlock[] = [];
    let lastIndex = 0;
    let match;

    while ((match = codeBlockRegex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        blocks.push({ type: 'text', content: content.slice(lastIndex, match.index) });
      }
      blocks.push({ type: 'code', lang: match[1] || 'prompt', content: match[2].trim() });
      lastIndex = match.index + match[0].length;
    }

    if (lastIndex < content.length) {
      blocks.push({ type: 'text', content: content.slice(lastIndex) });
    }

    return blocks.length > 0 ? blocks : [{ type: 'text', content }];
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const nextAttachment = await readChatMediaAttachment(file);
      setAttachment(nextAttachment);
      addToast(
        nextAttachment.type === 'audio'
          ? `Audio "${file.name}" attaché pour analyse sonore`
          : `Média "${file.name}" attaché pour analyse`,
        'success'
      );
    } catch (err: any) {
      addToast(err?.message || "Veuillez importer un fichier image, audio ou vidéo valide.", "error");
    }
  };

  const getLatestOfflineDeviceFiles = (): OfflineDeviceFileResult[] => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const files = messages[i]?.offlineTrace?.deviceFiles;
      if (Array.isArray(files) && files.length > 0) {
        return files;
      }
    }
    return [];
  };

  const runLocalOfflineSearch = async (
    queryText: string,
    historyMessages: ChatMessage[],
    reason: 'offline' | 'network_fallback' = 'offline'
  ) => {
    const offlineResult = await answerWithOfflineKeman({
      query: queryText,
      library,
      useKnowledgeBase,
      protocolStep,
      reason,
      previousDeviceFiles: getLatestOfflineDeviceFiles(),
    });
    setAllFilesGranted(offlineResult.offlineTrace.allFilesGranted);
    setMessages([
      ...historyMessages,
      {
        role: 'model',
        content: offlineResult.reply,
        agentTrace: offlineResult.agentTrace,
        offlineTrace: offlineResult.offlineTrace,
      },
    ]);
  };

  const handleSearchPhoneFoldersClick = async () => {
    const q = input.trim();
    if (!q && !hasApkSearch) {
      addToast('Écrivez un mot-clé (ex: poème, conte, Dakar…) pour fouiller votre mémoire locale et vos projets.', 'info');
      textareaRef.current?.focus();
      return;
    }
    const userMessage: ChatMessage = {
      role: 'user',
      content: q ? `Rechercher dans mes dossiers & mémoire : ${q}` : 'Rechercher mes documents récents sur le téléphone',
    };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    if (q) setInput('');
    setIsLoading(true);
    try {
      await runLocalOfflineSearch(q, nextMessages, 'offline');
    } finally {
      setIsLoading(false);
    }
  };

  const handleImportDeviceFile = (file: OfflineDeviceFileResult, toStudio: boolean) => {
    if (file.kind !== 'text') {
      const opened = openPhoneFile(file);
      if (!opened) {
        addToast('Impossible d’ouvrir ce fichier directement.', 'error');
      }
      return;
    }
    const textBody = readPhoneDocumentText(file).trim();
    if (!textBody) {
      addToast('Lecture impossible. Vérifiez l’autorisation "Tous les dossiers" ou que le fichier est en UTF-8.', 'error');
      return;
    }
    if (toStudio) {
      handleTransfer(textBody);
      return;
    }
    const cleanTitle = file.name.replace(/\.[^.]+$/, '') || 'Document_Telephone';
    openSaveDialog(cleanTitle, textBody, 'texts');
  };

  const handleSend = async (textToSend?: string) => {
    const query = (textToSend !== undefined ? textToSend : input).trim();
    if ((!query && !attachment) || isLoading) return;

    const userMessage: ChatMessage = {
      role: 'user',
      content: query || (attachment ? getDefaultAttachmentPrompt(attachment) : ''),
      attachment: attachment || undefined
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    if (textToSend === undefined) setInput('');
    setAttachment(null);
    setIsLoading(true);

    // 1. Direct natural-language save command ("sauvegarde ce texte/audio dans ...")
    if (query && !attachment) {
      try {
        const saveOutcome = await tryExecuteChatSaveCommand({
          query,
          messages,
          currentText,
          currentAudioUrl,
          library,
          onSaveToLibrary,
        });
        if (saveOutcome.handled && saveOutcome.reply) {
          setMessages([
            ...newMessages,
            {
              role: 'model',
              content: saveOutcome.reply,
              ...(saveOutcome.offlineTrace ? { offlineTrace: saveOutcome.offlineTrace } : {}),
            },
          ]);
          setIsLoading(false);
          return;
        }
      } catch {
        // continue normal flow if save helper throws
      }
    }

    if ((typeof navigator !== 'undefined' && navigator.onLine === false) && !attachment) {
      try {
        await runLocalOfflineSearch(query, newMessages, 'offline');
      } finally {
        setIsLoading(false);
      }
      return;
    }

    const effectiveKey = (apiKey && apiKey.trim()) || apiAuthStore.getKey();

    try {
      let knowledgeContext: Array<{
        title: string;
        category: string;
        instrument?: string;
        etape_protocole?: string;
        source?: string;
        score?: number;
        content: string;
        referenceImage?: string;
      }> = [];
      if (useKnowledgeBase && query) {
        try {
          knowledgeContext = await retrieveKnowledgeContext(
            query,
            effectiveKey,
            3,
            protocolStep !== 'auto' ? { etape_protocole: protocolStep } : undefined
          );
        } catch {
          knowledgeContext = [];
        }
      }

      let localDocumentsContext: LocalDocumentPromptContext[] = [];
      let attachedOfflineTrace: OfflineKemanTrace | undefined;
      if (query && !attachment && isNaturalDocumentSearchOrReadQuery(query)) {
        try {
          const docBundle = await gatherLocalDocumentsForOnlineChat(
            query,
            library,
            getLatestOfflineDeviceFiles()
          );
          localDocumentsContext = docBundle.localDocuments;
          setAllFilesGranted(docBundle.allFilesGranted);
          if (
            docBundle.deviceFiles.length > 0 ||
            docBundle.libraryMatches.length > 0 ||
            (docBundle.isApkBridge && !docBundle.allFilesGranted)
          ) {
            attachedOfflineTrace = {
              isOfflineReply: true,
              allFilesGranted: docBundle.allFilesGranted,
              isApkBridge: docBundle.isApkBridge,
              scannedDeviceFiles: docBundle.deviceFiles.length,
              deviceFiles: docBundle.deviceFiles,
              libraryMatches: docBundle.libraryMatches,
              ragMatches: [],
            };
          }
        } catch {
          localDocumentsContext = [];
        }
      }

      const res = await authFetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messages: newMessages,
          currentText: currentText,
          knowledgeContext,
          localDocumentsContext,
          enableWebSearch,
          protocolStep,
          apiKey: effectiveKey
        })
      }, effectiveKey);

      const data = await safeJsonResponse<any>(res, "de l'agent");
      if (!res.ok) {
        throw new Error(data.error || "Erreur de communication avec l'agent.");
      }

      setMessages([
        ...newMessages,
        {
          role: 'model',
          content: data.reply,
          agentTrace: data.agentTrace,
          ...(attachedOfflineTrace ? { offlineTrace: attachedOfflineTrace } : {}),
        }
      ]);
    } catch (err: any) {
      console.error("Chat error:", err);
      const rawMsg = err?.message || "Impossible de joindre l'agent IA.";
      const isQuota = rawMsg.includes("quota") || rawMsg.includes("RESOURCE_EXHAUSTED") || rawMsg.includes("429");
      const isOfflineOrNetwork =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        err?.name === 'TypeError' ||
        /failed to fetch|networkerror|network request failed|impossible de joindre|connexion|offline|internet/i.test(rawMsg);

      if (isOfflineOrNetwork && !attachment && query) {
        await runLocalOfflineSearch(query, newMessages, 'network_fallback');
        addToast('Mode hors-ligne : recherche effectuée dans la mémoire locale et le téléphone.', 'info');
        return;
      }

      const displayMsg = isQuota
        ? "⚠️ Le quota journalier gratuit de l'API Google Gemini est temporairement atteint. Vous pouvez renseigner votre propre clé API Gemini (gratuite sur aistudio.google.com) dans les Paramètres pour continuer immédiatement sans limite."
        : `Désolé, une erreur est survenue: ${rawMsg}`;
      
      addToast(isQuota ? "Quota Gemini atteint. Renseignez votre clé API dans les Paramètres." : rawMsg, 'error');
      setMessages([...newMessages, { role: 'model', content: displayMsg }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyText = async (textToCopy: string, key: string, label = "Texte copié !") => {
    const success = await copyTextToClipboard(textToCopy);
    if (success) {
      setCopiedKey(key);
      addToast(label, "success");
      setTimeout(() => setCopiedKey(null), 2500);
    } else {
      addToast("Échec de la copie. Veuillez sélectionner et copier manuellement.", "error");
    }
  };

  const handleTransfer = (targetText: string) => {
    if (onTransferToVocalStudio) {
      onTransferToVocalStudio(targetText);
    } else {
      setCurrentText(targetText);
      addToast("Texte transféré dans le Studio Vocal !", "success");
    }
  };

  const handleListen = (textToListen: string, idx: number) => {
    if (speakingIndex === idx) {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingIndex(null);
      return;
    }

    setSpeakingIndex(idx);

    if (onSpeakText) {
      const cleanText = textToListen.replace(/```[\s\S]*?```/g, '').trim() || textToListen;
      onSpeakText(cleanText);
      addToast("Écoute de la réponse en cours...", "info");
      return;
    }

    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(textToListen.replace(/```[\s\S]*?```/g, ''));
      utterance.lang = 'fr-FR';
      utterance.rate = 1.0;
      utterance.onend = () => setSpeakingIndex(null);
      utterance.onerror = () => setSpeakingIndex(null);
      window.speechSynthesis.speak(utterance);
    } else {
      addToast("Synthèse vocale non disponible sur cet appareil.", "error");
      setSpeakingIndex(null);
    }
  };

  const openSaveDialog = (title: string, data: string, defaultCat: 'texts' | 'audios' | 'videos') => {
    setContentToSave({ type: defaultCat, title, data });
    setSaveItemName(title.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 30));
    setSaveCategory(defaultCat);
    setShowSaveModal(true);
  };

  const handleConfirmSave = () => {
    if (!contentToSave) return;
    const targetProj = selectedProject || 'Projet_Principal';
    onSaveToLibrary(targetProj, saveCategory, saveItemName || 'Production_VoxArt', contentToSave.data);
    addToast(`Élément "${saveItemName}" enregistré dans "${targetProj}" !`, "success");
    setShowSaveModal(false);
    setContentToSave(null);
  };

  const quickSuggestions = [
    {
      title: "💡 Analyser mon idée",
      desc: "Keman AI structure ton concept dans le contexte sénégalais & africain",
      prompt: "Voici mon idée : "
    },
    {
      title: "🎙️ Script d'oralité & Taasu",
      desc: "Conte ou texte avec dictons, cadence griot et ton Text-to-Audio",
      prompt: "Rédige un récit d'oralité sénégalaise (avec un dicton et des césures respiratoires) prêt pour le studio vocal sur : "
    },
    {
      title: "🎨 Prompt visuel anti-clichés",
      desc: "Scène fidèle au Sénégal puis Afrique (en anglais, 0 stéréotype)",
      prompt: "Crée un prompt d'image authentique ancré au Sénégal (sans aucun cliché générique) pour illustrer : "
    },
    {
      title: "🎵 Analyser posture, tenue ou sonorité",
      desc: "Joins une photo, un audio ou une vidéo (trombone 📎) pour l'analyser",
      prompt: "Analyse ce média de référence (posture de jeu, habillement traditionnel, organologie ou sonorité & cadence) : "
    }
  ];

  return (
    <div className="bg-[#181825] border border-[#313244] rounded-2xl flex flex-col h-[650px] shadow-2xl overflow-hidden">
      {/* Top Bar - Clean & Discrete Keman AI Style */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#1e1e2e]/90 border-b border-[#313244]">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowSealIntro(true)}
            title="Voir l'animation d'apparition du sceau Keman AI"
            className="w-7 h-7 rounded-full overflow-hidden ring-1 ring-amber-400/50 shrink-0 bg-black shadow-sm cursor-pointer hover:scale-105 transition-transform"
          >
            <img src={KEMAN_SEAL_ANIMATED_GIF_URL} alt="Keman AI" className="w-full h-full object-cover object-center scale-[1.09]" />
          </button>
          <div>
            <span className="text-xs font-bold text-[#cdd6f4]">Keman AI</span>
            <span className="text-[10px] text-[#a6adc8] ml-2 font-mono">par RidiaLArt</span>
            {isOffline && (
              <span className="ml-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/35 text-[10px] font-bold">
                <WifiOff className="w-2.5 h-2.5" />
                Hors-ligne
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {isVerified ? (
            <button
              type="button"
              onClick={() => signOutUser().then(() => addToast('Déconnecté.', 'info'))}
              className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all"
              title={`Connecté en tant que ${displayName}${isAdmin ? ' (Admin)' : ''} — Cliquer pour se déconnecter`}
            >
              <LogOut className="w-3 h-3" />
              <span className="hidden sm:inline">{displayName.split(' ')[0]}{isAdmin ? ' · Admin' : ''}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => ensureContributorSignedIn()}
              className="px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 bg-[#313244] text-[#cdd6f4] border border-[#45475a] hover:border-[#89b4fa] transition-all"
              title="Se connecter avec Google pour contribuer à Keman AI"
            >
              <LogIn className="w-3 h-3 text-[#89b4fa]" />
              <span className="hidden sm:inline">Connexion</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleKnowledgeBase}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all border ${
              useKnowledgeBase
                ? 'bg-[#89b4fa]/15 text-[#89b4fa] border-[#89b4fa]/30 hover:bg-[#89b4fa]/25'
                : 'bg-transparent text-[#6c7086] border-[#313244] hover:bg-[#313244] hover:text-[#a6adc8]'
            }`}
            title={useKnowledgeBase ? 'Base de Connaissance activée (cliquer pour couper)' : 'Base de Connaissance désactivée (cliquer pour activer)'}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{useKnowledgeBase ? 'Base ON' : 'Base OFF'}</span>
          </button>
          <button
            type="button"
            onClick={toggleWebSearch}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all border ${
              enableWebSearch
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                : 'bg-transparent text-[#6c7086] border-[#313244] hover:bg-[#313244] hover:text-[#a6adc8]'
            }`}
            title={enableWebSearch ? 'Veille Web activée (après priorité RAG interne)' : 'Veille Web coupée (corpus interne uniquement)'}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{enableWebSearch ? 'Web ON' : 'Web OFF'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSearchPhoneFoldersClick()}
            className="px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-all"
            title={hasApkSearch
              ? 'Rechercher hors-ligne dans tous les dossiers du téléphone, vos projets et la mémoire Keman AI'
              : 'Rechercher hors-ligne dans vos projets VoxArt et la mémoire locale Keman AI'}
          >
            <FolderSearch className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Dossiers</span>
          </button>
          {onSwitchToStudio && (
             <button
                onClick={onSwitchToStudio}
                className="p-1.5 rounded-lg hover:bg-[#313244] text-[#a6adc8] hover:text-[#89b4fa] transition-all text-xs flex items-center gap-1"
                title="Retourner au Studio Vocal"
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[11px]">Studio Vocal</span>
              </button>
          )}
          {messages.length > 0 && (
            <button
              onClick={() => {
                setMessages([]);
                setAttachment(null);
              }}
              className="p-1.5 rounded-lg hover:bg-[#313244] text-[#a6adc8] hover:text-[#cdd6f4] transition-all text-xs flex items-center gap-1"
              title="Nouvelle discussion"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline text-[11px]">Effacer</span>
            </button>
          )}

          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              className="p-1.5 rounded-lg hover:bg-[#313244] text-[#a6adc8] hover:text-[#cdd6f4] transition-all"
              title="Paramètres de l'agent"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Barre Protocole RidiaLArt 4 Étapes & Traçabilité */}
      <div className="px-4 py-1.5 bg-[#11111b] border-b border-[#313244] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="text-[#a6adc8] font-semibold">Protocole de création :</span>
          <select
            value={protocolStep}
            onChange={(e) => setProtocolStep(e.target.value as 'auto' | ProtocoleEtapeTag)}
            aria-label="Étape du protocole RidiaLArt"
            className="px-2.5 py-1 rounded-lg bg-[#1e1e2e] border border-[#313244] text-[#cdd6f4] text-[11px] font-medium focus:outline-none focus:border-[#89b4fa]"
          >
            <option value="auto">Auto (4 étapes orchestrées par Keman AI)</option>
            {PROTOCOLE_ETAPE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>{opt.label}</option>
            ))}
          </select>
        </div>
        <span className="text-[10px] text-[#6c7086] font-mono hidden sm:inline">
          Priorité : Corpus validé → Veille Web → Pistes d&apos;amélioration
        </span>
      </div>

      {/* Discussion Messages Flow */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 max-w-lg mx-auto space-y-4 animate-fadeIn">
            <button
              type="button"
              onClick={() => setShowSealIntro(true)}
              title="Voir l'animation d'apparition du sceau Keman AI"
              className="w-20 h-20 rounded-full overflow-hidden ring-2 ring-amber-400/55 shadow-xl bg-black cursor-pointer hover:scale-105 transition-transform"
            >
              <img src={KEMAN_SEAL_ANIMATED_GIF_URL} alt="Sceau Keman AI by RidiaLArt" className="w-full h-full object-cover object-center scale-[1.09]" />
            </button>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#cdd6f4]">Keman AI · par RidiaLArt</h3>
              <p className="text-xs text-[#a6adc8] mt-1">
                Créez des prompts visuels fidèles au Sénégal et à l’Afrique, des scripts d’oralité prêts pour la voix, ou analysez votre idée.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full pt-1">
              {quickSuggestions.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setInput(s.prompt);
                    textareaRef.current?.focus();
                  }}
                  className="p-2.5 rounded-xl bg-[#1e1e2e] hover:bg-[#313244] border border-[#313244] text-left transition-all group shadow-sm"
                >
                  <div className="text-[11px] font-bold text-[#cdd6f4] group-hover:text-[#89b4fa]">{s.title}</div>
                  <div className="text-[10px] text-[#6c7086] mt-0.5 line-clamp-2">{s.desc}</div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isolatedPrompt = msg.role === 'model' ? extractPrompt(msg.content) : null;
            const contentBlocks = parseContentBlocks(msg.content);

            return (
              <div 
                key={idx} 
                className={`flex gap-3 items-start animate-fadeIn ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
              >
                {/* Avatar */}
                {msg.role === 'user' ? (
                  <div className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 bg-[#cba6f7]/20 text-[#cba6f7] border border-[#cba6f7]/30 text-xs font-bold">
                    Vous
                  </div>
                ) : (
                  <div className="w-7 h-7 rounded-full overflow-hidden shrink-0 ring-1 ring-amber-400/45 bg-black">
                    <img src={KEMAN_SEAL_IMAGE_URL} alt="Keman AI" className="w-full h-full object-cover scale-[1.15]" />
                  </div>
                )}

                {/* Message Bubble & Content */}
                <div className={`max-w-[85%] rounded-2xl text-xs sm:text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-[#313244] text-[#cdd6f4] px-4 py-2.5 rounded-tr-none'
                    : 'text-[#cdd6f4] space-y-3 w-full'
                }`}>
                  {/* Media attachment badge if any */}
                  {msg.attachment && (
                    <div className="p-2 rounded-xl bg-black/40 border border-white/10 space-y-1.5 text-xs font-mono mb-2">
                      <div className="flex items-center gap-2">
                        {msg.attachment.type === 'video' ? (
                          <Film className="w-4 h-4 text-[#89b4fa]" />
                        ) : msg.attachment.type === 'audio' ? (
                          <Music className="w-4 h-4 text-amber-300" />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-[#a6e3a1]" />
                        )}
                        <span className="truncate text-white">{msg.attachment.name}</span>
                      </div>
                      {msg.attachment.type === 'audio' && (
                        <audio
                          controls
                          src={`data:${msg.attachment.mimeType};base64,${msg.attachment.data}`}
                          className="w-full h-8"
                        />
                      )}
                    </div>
                  )}

                  {/* Render content blocks (Text and Code/Prompt Blocks) */}
                  <div className="space-y-3">
                    {contentBlocks.map((block, bIdx) => {
                      if (block.type === 'code') {
                        const blockKey = `code_${idx}_${bIdx}`;
                        const isPromptLang = block.lang === 'prompt' || block.lang === 'english';
                        const isTextLang = block.lang === 'text' || block.lang === 'script';

                        return (
                          <div key={bIdx} className="rounded-xl border border-[#45475a] bg-[#11111b] overflow-hidden my-2 shadow-md">
                            {/* Code / Prompt Top Bar */}
                            <div className="flex items-center justify-between px-3 py-1.5 bg-[#1e1e2e] border-b border-[#313244] text-[11px] gap-2 flex-wrap">
                              <span className="font-mono text-[#89b4fa] font-bold uppercase truncate">
                                {isPromptLang ? 'PROMPT ISOLÉ (ANGLAIS)' : isTextLang ? 'SCRIPT / TEXTE VOCAL' : `BLOC / ${block.lang}`}
                              </span>

                              <div className="flex items-center gap-1.5">
                                {/* Copy Block Button */}
                                <button
                                  type="button"
                                  onClick={() => handleCopyText(block.content, blockKey, isPromptLang ? "Prompt copié !" : "Texte copié !")}
                                  className="flex items-center gap-1 text-[#a6adc8] hover:text-white px-2 py-1 rounded bg-[#313244] hover:bg-[#45475a] transition-all font-mono font-medium"
                                  title="Copier le bloc"
                                >
                                  {copiedKey === blockKey ? <Check className="w-3.5 h-3.5 text-[#a6e3a1]" /> : <Copy className="w-3.5 h-3.5" />}
                                  <span>{copiedKey === blockKey ? 'Copié !' : 'Copier'}</span>
                                </button>

                                {/* Direct Transfer to Vocal Studio (Text to Audio) */}
                                <button
                                  type="button"
                                  onClick={() => handleTransfer(block.content)}
                                  className="flex items-center gap-1 bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] px-2.5 py-1 rounded font-bold text-[11px] transition-all shadow-sm"
                                  title="Coller dans le Studio Vocal (Text-to-Audio) et appliquer le ton adapté"
                                >
                                  <Mic className="w-3 h-3" />
                                  <span>🎙️ Coller dans Text-to-Audio</span>
                                </button>
                              </div>
                            </div>

                            {/* Block Content */}
                            <pre className="p-3 text-xs font-mono text-[#a6e3a1] overflow-x-auto whitespace-pre-wrap select-all leading-relaxed">
                              {block.content}
                            </pre>
                          </div>
                        );
                      }
                      return (
                        <div key={bIdx} className="whitespace-pre-wrap leading-relaxed">
                          {block.content}
                        </div>
                      );
                    })}

                    {msg.role === 'model' && msg.content.includes("Paramètres") && onOpenSettings && (
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="w-full mt-2 py-2 px-3 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        <span>⚙️ Renseigner ma clé API Gemini dans les Paramètres</span>
                      </button>
                    )}
                  </div>

                  {/* Résultats locaux hors-ligne (dossiers du téléphone & projets) */}
                  {msg.role === 'model' && msg.offlineTrace && (
                    <div className="p-2.5 rounded-xl bg-[#181825] border border-amber-500/30 space-y-2 text-[11px]">
                      {msg.offlineTrace.isApkBridge && !allFilesGranted && (
                        <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30">
                          <span className="text-amber-200 text-[11px]">
                            Autorisez l&apos;accès à tous les dossiers pour lire vos écrits partout sur le téléphone.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              requestPhoneAllFilesAccess();
                              addToast('Activez "Autoriser l’accès à tous les fichiers" puis revenez dans VoxArt.', 'info');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11111b] font-bold text-[10px] shrink-0"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>Autoriser tous les dossiers</span>
                          </button>
                        </div>
                      )}

                      {msg.offlineTrace.deviceFiles.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold text-amber-300 uppercase tracking-wide">
                            Fichiers trouvés sur le téléphone ({msg.offlineTrace.deviceFiles.length})
                          </div>
                          {msg.offlineTrace.deviceFiles.slice(0, 8).map((df, dIdx) => (
                            <div
                              key={`${df.relativePath}_${dIdx}`}
                              className="p-2 rounded-lg bg-[#11111b] border border-[#313244] space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <FileText className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />
                                  <span className="font-bold text-[#cdd6f4] truncate">{df.name}</span>
                                </div>
                                <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1e1e2e] text-[#a6adc8] shrink-0">
                                  {df.ext || df.kind}
                                </span>
                              </div>
                              <div className="text-[10px] text-[#6c7086] truncate">
                                {df.relativePath}
                              </div>
                              {df.snippet && (
                                <div className="text-[10px] text-[#a6adc8] italic line-clamp-2">
                                  « {df.snippet} »
                                </div>
                              )}
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                {df.kind === 'text' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleImportDeviceFile(df, false)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#a6e3a1]/20 hover:bg-[#a6e3a1]/30 text-[#a6e3a1] border border-[#a6e3a1]/30 text-[10px] font-bold"
                                    >
                                      <FolderPlus className="w-3 h-3" />
                                      <span>Importer dans un projet</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleImportDeviceFile(df, true)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#89b4fa]/20 hover:bg-[#89b4fa]/30 text-[#89b4fa] border border-[#89b4fa]/30 text-[10px] font-bold"
                                    >
                                      <Mic className="w-3 h-3" />
                                      <span>Studio Vocal</span>
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openPhoneFile(df)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] text-[10px] font-semibold"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Ouvrir</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.offlineTrace.libraryMatches.some((m) => m.category === 'texts' && m.data) && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-bold text-[#89b4fa] uppercase tracking-wide">
                            Scripts VoxArt trouvés
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.offlineTrace.libraryMatches
                              .filter((m) => m.category === 'texts' && m.data)
                              .slice(0, 4)
                              .map((m, mIdx) => (
                                <button
                                  key={`${m.project}_${m.name}_${mIdx}`}
                                  type="button"
                                  onClick={() => handleTransfer(m.data)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#89b4fa]/15 hover:bg-[#89b4fa]/25 text-[#cdd6f4] border border-[#89b4fa]/30 text-[10px]"
                                  title={`Envoyer "${m.name}" (${m.project}) dans le Studio Vocal`}
                                >
                                  <Mic className="w-3 h-3 text-[#89b4fa]" />
                                  <span className="truncate max-w-[160px]">{m.name}</span>
                                </button>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Traçabilité obligatoire : Base interne validée vs Sources Web externes */}
                  {msg.role === 'model' && msg.agentTrace && (
                    (msg.agentTrace.ragSources?.length || 0) > 0 ||
                    (msg.agentTrace.webSources?.length || 0) > 0 ||
                    (msg.agentTrace.toolsInvoked?.length || 0) > 0
                  ) && (
                    <div className="p-2.5 rounded-xl bg-[#181825] border border-[#313244] space-y-1.5 text-[11px]">
                      {(msg.agentTrace.ragSources?.length || 0) > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[#89b4fa] font-bold">Corpus RidiaLArt Validé :</span>
                          {msg.agentTrace.ragSources!.map((s, sIdx) => (
                            <span
                              key={sIdx}
                              className="px-2 py-0.5 rounded-lg bg-[#89b4fa]/15 text-[#cdd6f4] border border-[#89b4fa]/30 text-[10px]"
                              title={`${s.title} (${getInstrumentLabel(s.instrument)} · ${getEtapeLabel(s.etape_protocole)})`}
                            >
                              {s.title}
                              {s.instrument && s.instrument !== 'aucun' ? ` · ${getInstrumentLabel(s.instrument)}` : ''}
                              {s.etape_protocole && s.etape_protocole !== 'transversal' ? ` · ${getEtapeLabel(s.etape_protocole)}` : ''}
                            </span>
                          ))}
                        </div>
                      )}
                      {(() => {
                        const safeWeb = (msg.agentTrace.webSources || []).filter(
                          (w) => typeof w.url === 'string' && /^https:\/\//i.test(w.url)
                        );
                        if (safeWeb.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-emerald-300 font-bold">Sources Web Externes :</span>
                            {safeWeb.map((w, wIdx) => (
                              <a
                                key={wIdx}
                                href={w.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-200 border border-emerald-500/30 hover:bg-emerald-500/25 text-[10px] max-w-[240px]"
                              >
                                <ExternalLink className="w-3 h-3 shrink-0" />
                                <span className="truncate">{w.title || w.url}</span>
                              </a>
                            ))}
                          </div>
                        );
                      })()}
                      {(msg.agentTrace.toolsInvoked?.length || 0) > 0 && (
                        <div className="flex flex-wrap items-center gap-1 text-[10px] text-[#6c7086] font-mono">
                          <span>Outils agentiques :</span>
                          {msg.agentTrace.toolsInvoked!.map((tool, tIdx) => (
                            <span key={tIdx} className="px-1.5 py-0.5 rounded bg-[#11111b] border border-[#313244] text-[#a6adc8]">
                              {tool}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Discrete Action Buttons Row (Gemini Style) */}
                  {msg.role === 'model' && (
                    <div className="pt-2 flex items-center gap-1.5 sm:gap-2 flex-wrap border-t border-[#313244]/60 text-[11px] text-[#a6adc8]">
                      {/* Discrete Listen button */}
                      <button
                        type="button"
                        onClick={() => handleListen(msg.content, idx)}
                        disabled={isGenerating}
                        className={`p-1.5 rounded-lg hover:bg-[#313244] transition-all flex items-center gap-1 ${
                          speakingIndex === idx ? 'text-[#89b4fa] bg-[#313244] font-bold' : 'hover:text-[#cdd6f4]'
                        }`}
                        title="Écouter la réponse"
                      >
                        {isGenerating && speakingIndex === idx ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : speakingIndex === idx ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">Écouter</span>
                      </button>

                      {/* Discrete Copy Prompt button if isolated prompt exists */}
                      {isolatedPrompt && (
                        <button
                          type="button"
                          onClick={() => handleCopyText(isolatedPrompt, `prompt_${idx}`, "Prompt copié !")}
                          className="p-1.5 rounded-lg hover:bg-[#313244] hover:text-[#89b4fa] transition-all flex items-center gap-1 font-medium"
                          title="Copier le prompt isolé"
                        >
                          {copiedKey === `prompt_${idx}` ? <Check className="w-3.5 h-3.5 text-[#a6e3a1]" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>Copier le prompt</span>
                        </button>
                      )}

                      {/* Discrete Copy Full Text button */}
                      <button
                        type="button"
                        onClick={() => handleCopyText(msg.content, `full_${idx}`, "Réponse copiée !")}
                        className="p-1.5 rounded-lg hover:bg-[#313244] hover:text-[#cdd6f4] transition-all flex items-center gap-1"
                        title="Copier toute la réponse"
                      >
                        {copiedKey === `full_${idx}` ? <Check className="w-3.5 h-3.5 text-[#a6e3a1]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span className="hidden sm:inline">{isolatedPrompt ? 'Tout copier' : 'Copier'}</span>
                      </button>

                      {/* Transfer to Vocal Studio (Text-to-Audio) */}
                      <button
                        type="button"
                        onClick={() => {
                          const targetText = isolatedPrompt || (contentBlocks.find(b => b.type === 'code')?.content) || msg.content;
                          handleTransfer(targetText);
                        }}
                        className="p-1.5 rounded-lg hover:bg-[#313244] text-[#89b4fa] hover:text-[#b4befe] font-semibold transition-all flex items-center gap-1"
                        title="Coller dans le Studio Vocal (Text-to-Audio) avec respect du ton"
                      >
                        <Mic className="w-3.5 h-3.5" />
                        <span>🎙️ Coller dans Text-to-Audio</span>
                      </button>

                      {/* Save to Library */}
                      <button
                        type="button"
                        onClick={() => openSaveDialog(isolatedPrompt ? "Prompt_RidiaLArt" : "Reponse_Agent", msg.content, isolatedPrompt ? 'videos' : 'texts')}
                        className="p-1.5 rounded-lg hover:bg-[#313244] hover:text-[#a6e3a1] transition-all flex items-center gap-1"
                        title="Enregistrer dans un projet"
                      >
                        <FolderPlus className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Enregistrer</span>
                      </button>

                      {/* Save Analysis as Knowledge Base Card (pre-filled title) */}
                      <button
                        type="button"
                        onClick={() => handleOpenSaveAsKnowledgeCard(idx, msg.content)}
                        className="p-1.5 rounded-lg hover:bg-[#313244] text-amber-300 hover:text-amber-200 transition-all flex items-center gap-1 font-medium"
                        title="Créer une fiche pré-remplie dans la Base de Connaissance depuis cette analyse"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Mettre en fiche</span>
                      </button>

                      {/* Thumbs Up / Down + Correction for Keman AI training */}
                      <div className="ml-auto flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleQuickFeedback(idx, msg.content, 'up')}
                          className={`p-1.5 rounded-lg transition-all flex items-center gap-1 ${
                            feedbackRatings[idx] === 'up'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'hover:bg-[#313244] hover:text-emerald-300'
                          }`}
                          title="Bonne réponse (fidèle à la culture)"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickFeedback(idx, msg.content, 'down')}
                          className={`p-1.5 rounded-lg transition-all flex items-center gap-1 ${
                            correctionIdx === idx || feedbackRatings[idx] === 'down'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'hover:bg-[#313244] hover:text-amber-300'
                          }`}
                          title="Corriger ou enrichir cette réponse pour Keman AI"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                          <MessageSquarePlus className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">Corriger</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Correction & Knowledge Proposal Box */}
                  {msg.role === 'model' && correctionIdx === idx && (
                    <div className="mt-2 p-3 rounded-xl bg-[#11111b] border border-amber-500/30 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-300">Fiche / Correction Keman AI (titre pré-rempli modifiable)</span>
                        <button
                          type="button"
                          onClick={() => setCorrectionIdx(null)}
                          className="text-[#a6adc8] hover:text-white"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={correctionTitle}
                          onChange={(e) => setCorrectionTitle(e.target.value)}
                          placeholder="Titre de la fiche..."
                          className="p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-[#cdd6f4] text-[11px] focus:outline-none focus:border-[#89b4fa]"
                        />
                        <select
                          value={correctionCategory}
                          onChange={(e) => setCorrectionCategory(e.target.value)}
                          className="p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-[#cdd6f4] text-[11px]"
                        >
                          <option value="axes">⚡ Culture & Repères</option>
                          <option value="organologie">🎸 Instruments & Sons</option>
                          <option value="vestimentaire">👘 Tenues & Apparat</option>
                          <option value="bogolan">⬛ Matrice Bogolan</option>
                          <option value="attaya">☕ Rituel de l'Attaya</option>
                          <option value="contes">📖 Oralité, Dictons & Wolof</option>
                        </select>
                      </div>
                      <textarea
                        rows={3}
                        value={correctionNote}
                        onChange={(e) => setCorrectionNote(e.target.value)}
                        placeholder="Quelle est la bonne information, prononciation wolof ou précision culturelle ?"
                        className="w-full p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-[#cdd6f4] text-[11px] focus:outline-none focus:border-[#89b4fa]"
                      />
                      <label className="flex items-center gap-2 text-[11px] text-[#a6adc8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={alsoProposeCard}
                          onChange={(e) => setAlsoProposeCard(e.target.checked)}
                          className="rounded border-[#45475a] bg-[#313244]"
                        />
                        <span>Proposer aussi comme fiche officielle (soumise à validation admin)</span>
                      </label>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleSubmitCorrection(idx, msg.content)}
                          disabled={isSubmittingFeedback}
                          className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#11111b] font-bold text-[11px] transition-all disabled:opacity-50"
                        >
                          {isSubmittingFeedback
                            ? 'Envoi...'
                            : isVerified
                              ? 'Envoyer la correction'
                              : 'Connexion Google & Envoyer'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Loading Indicator */}
        {isLoading && (
          <div className="flex gap-3 items-start animate-fadeIn">
            <div className="w-7 h-7 rounded-full overflow-hidden ring-1 ring-amber-400/45 bg-black shrink-0">
              <img src={KEMAN_SEAL_ANIMATED_GIF_URL} alt="Keman AI" className="w-full h-full object-cover object-center scale-[1.09]" />
            </div>
            <div className="p-3 rounded-2xl bg-[#1e1e2e] border border-[#313244] text-xs text-[#a6adc8] flex items-center gap-2">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#89b4fa]" />
              <span>Analyse en cours...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Attachment Preview Chip */}
      {attachment && (
        <div className="px-4 py-2 bg-[#1e1e2e] border-t border-[#313244] flex items-center justify-between gap-2 text-xs animate-fadeIn">
          <div className="flex items-center gap-2 text-[#cdd6f4] min-w-0 flex-1">
            {attachment.type === 'video' ? (
              <Film className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />
            ) : attachment.type === 'audio' ? (
              <Music className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5 text-[#a6e3a1] shrink-0" />
            )}
            <span className="truncate font-mono text-[11px] max-w-[220px]">{attachment.name}</span>
            {attachment.type === 'audio' && (
              <audio
                controls
                src={`data:${attachment.mimeType};base64,${attachment.data}`}
                className="h-7 max-w-[220px]"
              />
            )}
          </div>
          <button 
            type="button"
            onClick={() => setAttachment(null)} 
            className="p-1 rounded hover:bg-white/10 text-[#a6adc8] hover:text-white shrink-0"
            title="Retirer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Gemini Style Input Bar */}
      <div className="p-3 sm:p-4 bg-[#1e1e2e]/95 border-t border-[#313244]">
        <div className="flex items-end gap-2 bg-[#181825] border border-[#313244] focus-within:border-[#89b4fa]/70 rounded-2xl px-3 py-2 transition-all shadow-inner">
          {/* File Attachment Button */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            accept="image/*,video/*,audio/*"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="p-2 rounded-xl text-[#a6adc8] hover:text-[#89b4fa] hover:bg-[#313244] transition-all shrink-0 mb-0.5"
            title="Joindre une image, un audio (.mp3, .wav, .m4a) ou une vidéo à analyser"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          {/* Text Input */}
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={attachment ? "Posez une question sur ce média..." : "Posez une question ou présentez votre idée..."}
            className="flex-1 bg-transparent text-[#cdd6f4] text-xs sm:text-sm placeholder-[#6c7086] focus:outline-none resize-none max-h-32 py-1 leading-relaxed"
          />

          {/* Send Button */}
          <button
            type="button"
            onClick={() => handleSend()}
            disabled={isLoading || (!input.trim() && !attachment)}
            className="p-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] disabled:opacity-30 disabled:hover:bg-[#89b4fa] transition-all shrink-0 shadow-sm mb-0.5"
            title="Envoyer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Save Modal */}
      {showSaveModal && contentToSave && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#1e1e2e] border border-[#45475a] rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between border-b border-[#313244] pb-3">
              <h3 className="text-sm font-bold text-[#cdd6f4] flex items-center gap-2">
                <Save className="w-4 h-4 text-[#a6e3a1]" />
                <span>Enregistrer dans la Bibliothèque</span>
              </h3>
              <button 
                type="button"
                onClick={() => setShowSaveModal(false)} 
                className="text-[#a6adc8] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#a6adc8] mb-1 font-semibold">Titre de l'enregistrement :</label>
                <input
                  type="text"
                  value={saveItemName}
                  onChange={(e) => setSaveItemName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4] focus:outline-none focus:border-[#89b4fa]"
                />
              </div>

              <div>
                <label className="block text-[#a6adc8] mb-1 font-semibold">Rubrique (Catégorie) :</label>
                <select
                  value={saveCategory}
                  onChange={(e: any) => setSaveCategory(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4]"
                >
                  <option value="texts">📚 Textes & Scripts</option>
                  <option value="videos">🎬 Prompts d'Images & Vidéos (9:16)</option>
                  <option value="audios">🎵 Pistes Audio (TTS / Mix)</option>
                </select>
              </div>

              <div>
                <label className="block text-[#a6adc8] mb-1 font-semibold">Projet Cible :</label>
                <select
                  value={selectedProject}
                  onChange={(e) => setSelectedProject(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#313244] border border-[#45475a] text-[#cdd6f4]"
                >
                  {Object.keys(library).length === 0 ? (
                    <option value="Projet_Principal">Projet Principal</option>
                  ) : (
                    Object.keys(library).map(proj => (
                      <option key={proj} value={proj}>{proj}</option>
                    ))
                  )}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#313244]">
              <button
                type="button"
                onClick={() => setShowSaveModal(false)}
                className="px-4 py-2 rounded-xl bg-[#313244] text-[#a6adc8] hover:text-white text-xs font-semibold"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmSave}
                className="px-4 py-2 rounded-xl bg-[#a6e3a1] text-[#11111b] font-bold text-xs hover:bg-[#b4f8c8] shadow-md"
              >
                Confirmer l'Enregistrement
              </button>
            </div>
          </div>
        </div>
      )}
      <KemanSealIntroModal isOpen={showSealIntro} onClose={() => setShowSealIntro(false)} />
    </div>
  );
};
