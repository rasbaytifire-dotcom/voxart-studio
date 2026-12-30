/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles, Send, X, RefreshCw, Paperclip, Film,
  Image as ImageIcon, Music, Settings, Volume2, Copy, Check, Square, Mic, Key, ShieldCheck, AlertCircle, BookOpen,
  ThumbsUp, ThumbsDown, MessageSquarePlus, Globe, ExternalLink, FolderSearch, WifiOff, FolderPlus, Unlock, FileText
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';
import { useApiAuth, authFetch, apiAuthStore, safeJsonResponse } from '../services/apiAuth';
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
import {
  getEtapeLabel,
  getInstrumentLabel,
  PROTOCOLE_ETAPE_OPTIONS,
  type ProtocoleEtapeTag,
} from '../types/knowledge';
import {
  getDefaultAttachmentPrompt,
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

interface AIAgentChatProps {
  currentText: string;
  currentAudioUrl?: string | null;
  apiKey?: string;
  library?: Record<string, any>;
  onSaveToLibrary?: (project: string, category: 'audios' | 'texts' | 'videos', name: string, data: string) => void;
  onOpenSettings?: () => void;
  addToast: (msg: string, type?: 'info' | 'success' | 'error') => void;
  onTransferToVocalStudio?: (text: string) => void;
}

export const AIAgentChat: React.FC<AIAgentChatProps> = ({ 
  currentText, 
  currentAudioUrl,
  apiKey, 
  library,
  onSaveToLibrary,
  onOpenSettings, 
  addToast,
  onTransferToVocalStudio 
}) => {
  const { apiKey: centralizedKey, isValidKey, setApiKey: setCentralizedKey, backendStatus } = useApiAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [showSealIntro, setShowSealIntro] = useState(false);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [keyInputVal, setKeyInputVal] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [attachment, setAttachment] = useState<KemanMediaAttachment | null>(null);
  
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

  const { isVerified, signInWithGoogle } = useFirebaseAuth();
  const [feedbackRatings, setFeedbackRatings] = useState<Record<number, 'up' | 'down'>>({});
  const [correctionIdx, setCorrectionIdx] = useState<number | null>(null);
  const [correctionNote, setCorrectionNote] = useState('');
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
        next ? 'Base de Connaissance activée pour le chat.' : 'Base de Connaissance désactivée pour le chat.',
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
        next ? 'Veille web en temps réel activée.' : 'Veille web désactivée (corpus interne seul).',
        'info'
      );
      return next;
    });
  };

  const getPrecedingUserPrompt = (modelMsgIndex: number): string => {
    for (let i = modelMsgIndex - 1; i >= 0; i--) {
      if (messages[i]?.role === 'user' && messages[i]?.content) {
        return messages[i].content;
      }
    }
    return 'Question Keman AI';
  };

  const ensureContributorSignedIn = async (): Promise<boolean> => {
    if (isVerified) return true;
    try {
      const user = await signInWithGoogle();
      if (!user.emailVerified) return false;
      addToast('Connecté avec Google !', 'success');
      return true;
    } catch {
      addToast('Connexion Google requise pour envoyer un retour.', 'info');
      return false;
    }
  };

  const handleQuickFeedback = async (idx: number, modelReply: string, rating: 'up' | 'down') => {
    if (rating === 'down') {
      setCorrectionIdx(prev => (prev === idx ? null : idx));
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
      addToast('Merci ! Avis positif enregistré.', 'success');
    } catch (err: any) {
      addToast(err?.message || "Impossible d'enregistrer votre avis.", 'error');
    }
  };

  const handleSubmitCorrection = async (idx: number, modelReply: string) => {
    if (correctionNote.trim().length < 5) {
      addToast('Précisez la correction en quelques mots.', 'info');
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
      if (correctionNote.trim().length >= 10) {
        await submitKnowledgeProposal({
          title: `Correction : ${userPrompt.slice(0, 60)}`,
          category: 'axes',
          ...(protocolStep !== 'auto' ? { etape_protocole: protocolStep } : {}),
          content: correctionNote.trim(),
          sourceType: 'correction',
          originalQuestion: userPrompt,
          aiReply: modelReply,
        });
      }
      setFeedbackRatings(prev => ({ ...prev, [idx]: 'down' }));
      setCorrectionIdx(null);
      setCorrectionNote('');
      addToast('Correction envoyée pour validation admin !', 'success');
    } catch (err: any) {
      addToast(err?.message || "Erreur lors de l'envoi.", 'error');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Synchronize key input value with current effective key
  useEffect(() => {
    const currentActive = centralizedKey || apiKey || '';
    if (currentActive && !keyInputVal) {
      setKeyInputVal(currentActive);
    }
  }, [centralizedKey, apiKey]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen, isLoading]);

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
          ? `Audio "${file.name}" attaché pour analyse sonore.`
          : `Média "${file.name}" attaché pour analyse.`,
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
      addToast('Écrivez un mot-clé pour fouiller votre mémoire locale et vos projets.', 'info');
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
      openPhoneFile(file);
      return;
    }
    const textBody = readPhoneDocumentText(file).trim();
    if (!textBody) {
      addToast('Lecture impossible. Vérifiez l’autorisation "Tous les dossiers" ou que le fichier est en UTF-8.', 'error');
      return;
    }
    if (toStudio) {
      handleTransferToStudio(textBody);
      return;
    }
    if (onSaveToLibrary) {
      const targetProj = (library && Object.keys(library)[0]) || 'Projet_Principal';
      const cleanName = file.name.replace(/\.[^.]+$/, '') || 'Document_Telephone';
      onSaveToLibrary(targetProj, 'texts', cleanName, textBody);
      addToast(`Document « ${cleanName} » importé dans "${targetProj}" !`, 'success');
    } else {
      handleTransferToStudio(textBody);
    }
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
        // continue normal flow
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

    // Guaranteed key extraction from centralized state, falling back to memory/session/props
    const effectiveKey = (centralizedKey && centralizedKey.trim()) || (apiKey && apiKey.trim()) || apiAuthStore.getKey();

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

      const data = await safeJsonResponse<any>(res, "de l'agent IA");
      if (!res.ok) {
        throw new Error(data.error || 'Erreur lors de la communication avec l\'agent IA.');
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

  const handleListen = (textToListen: string, idx: number) => {
    if (speakingIndex === idx) {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingIndex(null);
      return;
    }

    setSpeakingIndex(idx);
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const cleanText = textToListen.replace(/```[\s\S]*?```/g, '').trim() || textToListen;
      const utterance = new SpeechSynthesisUtterance(cleanText);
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

  const handleCopy = async (text: string, key: string, label = "Texte copié !") => {
    const success = await copyTextToClipboard(text);
    if (success) {
      setCopiedKey(key);
      addToast(label, "success");
      setTimeout(() => setCopiedKey(null), 2500);
    } else {
      addToast("Échec de la copie.", "error");
    }
  };

  const handleTransferToStudio = (textToTransfer: string) => {
    if (onTransferToVocalStudio) {
      onTransferToVocalStudio(textToTransfer);
      setIsOpen(false); // Close chat to reveal vocal studio
    } else {
      addToast("Studio Vocal non configuré.", "error");
    }
  };

  return (
    <>
      {/* Floating Toggle Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-6 right-6 z-50 group flex items-center gap-2 bg-[#1e1e2e] hover:bg-[#28293d] text-[#cdd6f4] pl-2 pr-3.5 py-2 rounded-full shadow-2xl hover:scale-105 active:scale-95 transition-all duration-300 font-medium border border-amber-400/35"
          title="Ouvrir Keman AI · par RidiaLArt"
        >
          <span className="w-7 h-7 rounded-full overflow-hidden ring-1 ring-amber-400/50 shrink-0 bg-black">
            <img src={KEMAN_SEAL_ANIMATED_GIF_URL} alt="Keman AI" className="w-full h-full object-cover object-center scale-[1.09]" />
          </span>
          <span className="text-xs font-semibold">Keman AI</span>
        </button>
      )}

      {/* Chat Window Modal */}
      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-[94vw] sm:w-[440px] h-[580px] bg-[#1e1e2e] border border-[#45475a] rounded-2xl shadow-2xl backdrop-blur-xl flex flex-col overflow-hidden animate-fadeIn">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#181825] border-b border-[#313244]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSealIntro(true)}
                className="w-6 h-6 rounded-full overflow-hidden ring-1 ring-amber-400/45 shrink-0 bg-black cursor-pointer hover:scale-105 transition-transform"
                title="Voir l'animation d'apparition du sceau Keman AI"
              >
                <img src={KEMAN_SEAL_ANIMATED_GIF_URL} alt="Keman AI" className="w-full h-full object-cover object-center scale-[1.09]" />
              </button>
              <span className="text-xs font-bold text-[#cdd6f4]">Keman AI</span>
              <span className="text-[10px] text-[#a6adc8] font-mono">par RidiaLArt</span>

              {isOffline ? (
                <span className="inline-flex items-center gap-1 text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/35 px-1.5 py-0.5 rounded font-bold">
                  <WifiOff className="w-2.5 h-2.5" />
                  <span>Hors-ligne</span>
                </span>
              ) : (isValidKey || backendStatus.hasKey) ? (
                <button
                  type="button"
                  onClick={() => setShowKeyConfig(prev => !prev)}
                  className="inline-flex items-center gap-1 text-[9px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.5 rounded-full font-mono hover:bg-emerald-500/25 transition-all"
                  title="Clé API active et vérifiée. Cliquez pour modifier."
                >
                  <ShieldCheck className="w-2.5 h-2.5" />
                  <span>Auth ✓</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowKeyConfig(prev => !prev)}
                  className="inline-flex items-center gap-1 text-[9px] bg-amber-500/15 text-amber-400 border border-amber-500/30 px-1.5 py-0.5 rounded-full font-mono hover:bg-amber-500/25 transition-all animate-pulse"
                  title="Aucune clé API configurée. Cliquez pour renseigner votre clé."
                >
                  <Key className="w-2.5 h-2.5" />
                  <span>Clé requise</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleKnowledgeBase}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition-all border ${
                  useKnowledgeBase
                    ? 'bg-[#89b4fa]/15 text-[#89b4fa] border-[#89b4fa]/30 hover:bg-[#89b4fa]/25'
                    : 'bg-transparent text-[#6c7086] border-transparent hover:bg-white/10 hover:text-[#a6adc8]'
                }`}
                title={useKnowledgeBase ? 'Base de Connaissance activée (cliquer pour couper)' : 'Base de Connaissance désactivée (cliquer pour activer)'}
              >
                <BookOpen className="w-3 h-3" />
                <span>{useKnowledgeBase ? 'Base ON' : 'Base OFF'}</span>
              </button>
              <button
                type="button"
                onClick={toggleWebSearch}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition-all border ${
                  enableWebSearch
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                    : 'bg-transparent text-[#6c7086] border-transparent hover:bg-white/10 hover:text-[#a6adc8]'
                }`}
                title={enableWebSearch ? 'Veille Web activée (après priorité RAG interne)' : 'Veille Web coupée (corpus interne uniquement)'}
              >
                <Globe className="w-3 h-3" />
                <span>{enableWebSearch ? 'Web ON' : 'Web OFF'}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSearchPhoneFoldersClick()}
                className="p-1.5 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-all"
                title="Rechercher hors-ligne dans les dossiers du téléphone, vos projets et la mémoire Keman AI"
              >
                <FolderSearch className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setShowKeyConfig(prev => !prev)}
                className={`p-1.5 rounded-lg transition-all ${
                  showKeyConfig ? 'bg-[#89b4fa]/20 text-[#89b4fa]' : 'hover:bg-white/10 text-[#a6adc8] hover:text-white'
                }`}
                title="Gérer la clé API Gemini"
              >
                <Key className="w-3.5 h-3.5" />
              </button>
              {onOpenSettings && (
                <button
                  onClick={onOpenSettings}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-[#a6adc8] hover:text-white transition-all"
                  title="Paramètres complets"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-[#a6adc8] hover:text-white transition-all"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Barre compacte Protocole RidiaLArt en 4 étapes */}
          <div className="px-3 py-1.5 bg-[#11111b] border-b border-[#313244] flex items-center justify-between gap-2 text-[10px]">
            <span className="text-[#a6adc8] font-semibold whitespace-nowrap">Protocole 4 étapes :</span>
            <select
              value={protocolStep}
              onChange={(e) => setProtocolStep(e.target.value as 'auto' | ProtocoleEtapeTag)}
              aria-label="Étape du protocole RidiaLArt"
              className="flex-1 max-w-[235px] px-2 py-1 rounded-lg bg-[#1e1e2e] border border-[#313244] text-[#cdd6f4] text-[10px] font-medium focus:outline-none focus:border-[#89b4fa]"
            >
              <option value="auto">Auto (Keman orchestre l&apos;étape)</option>
              {PROTOCOLE_ETAPE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>{opt.shortLabel}</option>
              ))}
            </select>
          </div>

          {/* Inline Centralized Key Configuration Panel */}
          {showKeyConfig && (
            <div className="p-3 bg-[#181825] border-b border-[#313244] flex flex-col gap-2 animate-fadeIn">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#89b4fa]">
                <span className="flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5" />
                  <span>Gestion Centralisée de la Clé API Gemini</span>
                </span>
                <button
                  onClick={() => setShowKeyConfig(false)}
                  className="text-[#a6adc8] hover:text-white text-xs px-1"
                >
                  ✕
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="password"
                  value={keyInputVal}
                  onChange={(e) => setKeyInputVal(e.target.value)}
                  placeholder="Collez votre clé Gemini (ex: AIzaSy... ou AQ...)"
                  className="flex-1 p-2 rounded-xl bg-[#313244] text-[#cdd6f4] text-xs border border-[#45475a] focus:outline-none focus:border-[#89b4fa]"
                />
                <button
                  onClick={() => {
                    const clean = keyInputVal.trim();
                    setCentralizedKey(clean);
                    addToast(clean ? "✓ Clé API synchronisée avec succès !" : "Clé API réinitialisée", "success");
                    setShowKeyConfig(false);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-xs shrink-0 cursor-pointer shadow-sm transition-all"
                >
                  Valider
                </button>
              </div>
              <div className="flex items-center justify-between text-[10px] text-[#a6adc8]">
                <span>État : {isValidKey ? '✓ Clé valide en mémoire active' : backendStatus.hasKey ? '✓ Clé serveur active' : '⚠️ Non configurée'}</span>
                <a
                  href="https://aistudio.google.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#89b4fa] underline hover:text-[#b4befe]"
                >
                  Obtenir une clé gratuite
                </a>
              </div>
            </div>
          )}

          {/* Messages Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#11111b]/50">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowSealIntro(true)}
                  title="Lire l'animation d'apparition du sceau Keman AI"
                  className="w-20 h-20 rounded-full overflow-hidden ring-2 ring-amber-400/55 shadow-xl bg-black mb-0.5 cursor-pointer hover:scale-105 transition-transform"
                >
                  <img src={KEMAN_SEAL_ANIMATED_GIF_URL} alt="Sceau Keman AI by RidiaLArt" className="w-full h-full object-cover object-center scale-[1.09]" />
                </button>
                <div className="text-xs font-bold text-[#cdd6f4]">Keman AI · par RidiaLArt</div>
                <div className="text-[11px] text-[#a6adc8]">
                  Prompts visuels sénégalais & africains sans clichés, scripts d’oralité et analyse créative.
                </div>
              </div>
            ) : (
              messages.map((msg, idx) => {
                const isolatedPrompt = msg.role === 'model' ? extractPrompt(msg.content) : null;
                const blocks = parseContentBlocks(msg.content);

                return (
                  <div
                    key={idx}
                    className={`flex gap-2.5 items-start ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    {msg.role === 'user' ? (
                      <div className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-[10px] bg-[#cba6f7]/20 text-[#cba6f7] border border-[#cba6f7]/30">
                        Vous
                      </div>
                    ) : (
                      <div className="w-6 h-6 rounded-full overflow-hidden shrink-0 ring-1 ring-amber-400/40 bg-black">
                        <img src={KEMAN_SEAL_IMAGE_URL} alt="Keman AI" className="w-full h-full object-cover scale-[1.15]" />
                      </div>
                    )}

                    <div className={`max-w-[85%] rounded-2xl text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#313244] text-[#cdd6f4] p-3 rounded-tr-none'
                        : 'text-[#cdd6f4] space-y-2 w-full'
                    }`}>
                      {msg.attachment && (
                        <div className="p-1.5 rounded-lg bg-black/40 border border-white/10 space-y-1.5 text-[11px] font-mono mb-1.5">
                          <div className="flex items-center gap-1.5">
                            {msg.attachment.type === 'video' ? (
                              <Film className="w-3.5 h-3.5 text-[#89b4fa]" />
                            ) : msg.attachment.type === 'audio' ? (
                              <Music className="w-3.5 h-3.5 text-amber-300" />
                            ) : (
                              <ImageIcon className="w-3.5 h-3.5 text-[#a6e3a1]" />
                            )}
                            <span className="truncate text-white">{msg.attachment.name}</span>
                          </div>
                          {msg.attachment.type === 'audio' && (
                            <audio
                              controls
                              src={`data:${msg.attachment.mimeType};base64,${msg.attachment.data}`}
                              className="w-full h-7"
                            />
                          )}
                        </div>
                      )}

                      <div className="space-y-2">
                        {blocks.map((b, bIdx) => {
                          const blockKey = `popup_${idx}_${bIdx}`;
                          if (b.type === 'code') {
                            const isPrompt = b.lang === 'prompt' || b.lang === 'english';
                            const isText = b.lang === 'text' || b.lang === 'script';

                            return (
                              <div key={bIdx} className="rounded-xl border border-[#45475a] bg-[#11111b] overflow-hidden my-1.5 shadow-sm">
                                <div className="flex items-center justify-between px-2.5 py-1 bg-[#1e1e2e] border-b border-[#313244] text-[10px] gap-1 flex-wrap">
                                  <span className="font-mono text-[#89b4fa] font-bold">
                                    {isPrompt ? 'PROMPT ISOLÉ' : isText ? 'SCRIPT / TEXTE VOCAL' : `BLOC / ${b.lang}`}
                                  </span>

                                  <div className="flex items-center gap-1">
                                    <button
                                      onClick={() => handleCopy(b.content, blockKey, isPrompt ? "Prompt copié !" : "Texte copié !")}
                                      className="flex items-center gap-1 text-[#a6adc8] hover:text-white px-2 py-0.5 rounded bg-[#313244] hover:bg-[#45475a] font-mono"
                                      title="Copier le bloc"
                                    >
                                      {copiedKey === blockKey ? <Check className="w-3 h-3 text-[#a6e3a1]" /> : <Copy className="w-3 h-3" />}
                                      <span>{copiedKey === blockKey ? 'Copié' : 'Copier'}</span>
                                    </button>

                                    {onTransferToVocalStudio && (
                                      <button
                                        onClick={() => handleTransferToStudio(b.content)}
                                        className="flex items-center gap-1 bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] px-2 py-0.5 rounded font-bold transition-all shadow-sm"
                                        title="Coller dans le Studio Vocal et appliquer le ton"
                                      >
                                        <Mic className="w-3 h-3" />
                                        <span>🎙️ Coller dans Studio Vocal</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                                <pre className="p-2.5 text-[11px] font-mono text-[#a6e3a1] overflow-x-auto whitespace-pre-wrap select-all leading-relaxed">
                                  {b.content}
                                </pre>
                              </div>
                            );
                          }
                          return <div key={bIdx} className="whitespace-pre-wrap">{b.content}</div>;
                        })}

                        {msg.role === 'model' && msg.content.includes("Paramètres") && (
                          <div className="flex flex-col gap-1.5 mt-2">
                            <button
                              onClick={() => setShowKeyConfig(true)}
                              className="w-full py-1.5 px-2.5 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                            >
                              <Key className="w-3.5 h-3.5" />
                              <span>🔑 Configurer ma clé API Gemini ici</span>
                            </button>
                            {onOpenSettings && (
                              <button
                                onClick={onOpenSettings}
                                className="w-full py-1.5 px-2.5 rounded-xl bg-[#313244] hover:bg-[#45475a] text-[#cdd6f4] font-medium text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                              >
                                <Settings className="w-3.5 h-3.5" />
                                <span>Ouvrir les Paramètres complets</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Résultats locaux hors-ligne (dossiers du téléphone & projets) */}
                      {msg.role === 'model' && msg.offlineTrace && (
                        <div className="p-2 rounded-xl bg-[#181825] border border-amber-500/30 space-y-1.5 text-[10px]">
                          {msg.offlineTrace.isApkBridge && !allFilesGranted && (
                            <div className="flex flex-wrap items-center justify-between gap-1.5 p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30">
                              <span className="text-amber-200">
                                Autorisez tous les dossiers pour lire vos écrits partout sur le téléphone.
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  requestPhoneAllFilesAccess();
                                  addToast('Activez "Autoriser l’accès à tous les fichiers" puis revenez.', 'info');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500 text-[#11111b] font-bold text-[10px]"
                              >
                                <Unlock className="w-3 h-3" />
                                <span>Autoriser</span>
                              </button>
                            </div>
                          )}

                          {msg.offlineTrace.deviceFiles.slice(0, 6).map((df, dIdx) => (
                            <div
                              key={`${df.relativePath}_${dIdx}`}
                              className="p-1.5 rounded-lg bg-[#11111b] border border-[#313244] space-y-1"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="inline-flex items-center gap-1 font-bold text-[#cdd6f4] truncate">
                                  <FileText className="w-3 h-3 text-[#89b4fa] shrink-0" />
                                  <span className="truncate">{df.name}</span>
                                </span>
                                <span className="text-[9px] font-mono uppercase text-[#a6adc8] shrink-0">
                                  {df.ext || df.kind}
                                </span>
                              </div>
                              <div className="text-[9px] text-[#6c7086] truncate">{df.relativePath}</div>
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {df.kind === 'text' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleImportDeviceFile(df, false)}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#a6e3a1]/20 text-[#a6e3a1] border border-[#a6e3a1]/30 font-bold"
                                    >
                                      <FolderPlus className="w-2.5 h-2.5" />
                                      <span>Importer</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleImportDeviceFile(df, true)}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#89b4fa]/20 text-[#89b4fa] border border-[#89b4fa]/30 font-bold"
                                    >
                                      <Mic className="w-2.5 h-2.5" />
                                      <span>Studio Vocal</span>
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openPhoneFile(df)}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#313244] text-[#cdd6f4]"
                                >
                                  <ExternalLink className="w-2.5 h-2.5" />
                                  <span>Ouvrir</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Traçabilité obligatoire : Base interne validée vs Sources Web externes */}
                      {msg.role === 'model' && msg.agentTrace && (
                        (msg.agentTrace.ragSources?.length || 0) > 0 ||
                        (msg.agentTrace.webSources?.length || 0) > 0 ||
                        (msg.agentTrace.toolsInvoked?.length || 0) > 0
                      ) && (
                        <div className="p-2 rounded-xl bg-[#181825] border border-[#313244] space-y-1.5 text-[10px]">
                          {(msg.agentTrace.ragSources?.length || 0) > 0 && (
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="text-[#89b4fa] font-bold">Corpus RidiaLArt :</span>
                              {msg.agentTrace.ragSources!.map((s, sIdx) => (
                                <span
                                  key={sIdx}
                                  className="px-1.5 py-0.5 rounded bg-[#89b4fa]/15 text-[#cdd6f4] border border-[#89b4fa]/30 truncate max-w-[200px]"
                                  title={`${s.title} (${getInstrumentLabel(s.instrument)} · ${getEtapeLabel(s.etape_protocole)})`}
                                >
                                  {s.title}
                                  {s.instrument && s.instrument !== 'aucun' ? ` · ${getInstrumentLabel(s.instrument)}` : ''}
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
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-emerald-300 font-bold">Sources Web externes :</span>
                                {safeWeb.map((w, wIdx) => (
                                  <a
                                    key={wIdx}
                                    href={w.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-500/30 hover:bg-emerald-500/25 truncate max-w-[190px]"
                                  >
                                    <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                    <span className="truncate">{w.title || w.url}</span>
                                  </a>
                                ))}
                              </div>
                            );
                          })()}
                          {(msg.agentTrace.toolsInvoked?.length || 0) > 0 && (
                            <div className="flex flex-wrap items-center gap-1 text-[9px] text-[#6c7086] font-mono">
                              <span>Outils :</span>
                              {msg.agentTrace.toolsInvoked!.map((tool, tIdx) => (
                                <span key={tIdx} className="px-1.5 py-0.5 rounded bg-[#11111b] border border-[#313244] text-[#a6adc8]">
                                  {tool}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Discrete Buttons Row */}
                      {msg.role === 'model' && (
                        <div className="pt-1.5 flex items-center gap-1.5 border-t border-[#313244]/60 text-[10px] text-[#a6adc8] flex-wrap">
                          <button
                            onClick={() => handleListen(msg.content, idx)}
                            className="p-1 rounded hover:bg-[#313244] hover:text-[#cdd6f4] flex items-center gap-1"
                            title="Écouter"
                          >
                            {speakingIndex === idx ? <Square className="w-3 h-3 fill-current text-[#89b4fa]" /> : <Volume2 className="w-3 h-3" />}
                            <span>Écouter</span>
                          </button>

                          {isolatedPrompt && (
                            <button
                              onClick={() => handleCopy(isolatedPrompt, `p_${idx}`, "Prompt copié !")}
                              className="p-1 rounded hover:bg-[#313244] hover:text-[#89b4fa] flex items-center gap-1 font-medium"
                              title="Copier le prompt"
                            >
                              {copiedKey === `p_${idx}` ? <Check className="w-3 h-3 text-[#a6e3a1]" /> : <Copy className="w-3 h-3" />}
                              <span>Prompt</span>
                            </button>
                          )}

                          <button
                            onClick={() => handleCopy(msg.content, `m_${idx}`, "Réponse copiée !")}
                            className="p-1 rounded hover:bg-[#313244] hover:text-[#cdd6f4] flex items-center gap-1"
                            title="Copier le message"
                          >
                            {copiedKey === `m_${idx}` ? <Check className="w-3 h-3 text-[#a6e3a1]" /> : <Copy className="w-3 h-3" />}
                            <span>Copier</span>
                          </button>

                          {onTransferToVocalStudio && (
                            <button
                              onClick={() => {
                                const target = isolatedPrompt || (blocks.find(b => b.type === 'code')?.content) || msg.content;
                                handleTransferToStudio(target);
                              }}
                              className="p-1 rounded hover:bg-[#313244] text-[#89b4fa] hover:text-[#b4befe] flex items-center gap-1 font-semibold"
                              title="Coller dans le Studio Vocal (Text-to-Audio) avec son ton"
                            >
                              <Mic className="w-3 h-3" />
                              <span>🎙️ Coller dans Studio Vocal</span>
                            </button>
                          )}

                          <div className="ml-auto flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleQuickFeedback(idx, msg.content, 'up')}
                              className={`p-1 rounded transition-all ${
                                feedbackRatings[idx] === 'up' ? 'bg-emerald-500/20 text-emerald-300' : 'hover:bg-[#313244] hover:text-emerald-300'
                              }`}
                              title="Bonne réponse"
                            >
                              <ThumbsUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuickFeedback(idx, msg.content, 'down')}
                              className={`p-1 rounded transition-all flex items-center gap-0.5 ${
                                correctionIdx === idx || feedbackRatings[idx] === 'down' ? 'bg-amber-500/20 text-amber-300' : 'hover:bg-[#313244] hover:text-amber-300'
                              }`}
                              title="Corriger / enrichir"
                            >
                              <ThumbsDown className="w-3 h-3" />
                              <MessageSquarePlus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}

                      {msg.role === 'model' && correctionIdx === idx && (
                        <div className="mt-1.5 p-2.5 rounded-xl bg-[#11111b] border border-amber-500/30 space-y-2 text-[11px]">
                          <textarea
                            rows={2}
                            value={correctionNote}
                            onChange={(e) => setCorrectionNote(e.target.value)}
                            placeholder="Correction wolof, culturelle ou visuelle à proposer..."
                            className="w-full p-2 rounded-lg bg-[#1e1e2e] border border-[#313244] text-[#cdd6f4] text-[11px] focus:outline-none focus:border-[#89b4fa]"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setCorrectionIdx(null)}
                              className="px-2 py-1 rounded-lg bg-[#313244] text-[#a6adc8]"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSubmitCorrection(idx, msg.content)}
                              disabled={isSubmittingFeedback}
                              className="px-2.5 py-1 rounded-lg bg-amber-500 text-[#11111b] font-bold disabled:opacity-50"
                            >
                              {isSubmittingFeedback ? 'Envoi...' : isVerified ? 'Envoyer' : 'Google & Envoyer'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {isLoading && (
              <div className="flex gap-2.5 items-start">
                <div className="w-6 h-6 rounded-full overflow-hidden ring-1 ring-amber-400/45 bg-black shrink-0">
                  <img src={KEMAN_SEAL_ANIMATED_GIF_URL} alt="Keman AI" className="w-full h-full object-cover object-center scale-[1.09]" />
                </div>
                <div className="bg-[#313244] p-2.5 rounded-2xl rounded-tl-none text-xs text-[#a6adc8] flex items-center gap-2">
                  <RefreshCw className="w-3 h-3 animate-spin text-[#89b4fa]" />
                  <span>Analyse en cours...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Attachment Preview */}
          {attachment && (
            <div className="px-3 py-1.5 bg-[#181825] border-t border-[#313244] flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-[#cdd6f4]">
                {attachment.type === 'video' ? (
                  <Film className="w-3.5 h-3.5 text-[#89b4fa]" />
                ) : attachment.type === 'audio' ? (
                  <Music className="w-3.5 h-3.5 text-amber-300" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-[#a6e3a1]" />
                )}
                <span className="truncate font-mono text-[11px] max-w-[260px]">{attachment.name}</span>
              </div>
              <button
                onClick={() => setAttachment(null)}
                className="p-1 rounded hover:bg-white/10 text-[#a6adc8] hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Input Footer */}
          <div className="p-2.5 bg-[#181825] border-t border-[#313244] flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileSelect}
              accept="image/*,video/*,audio/*"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="p-2 rounded-xl text-[#a6adc8] hover:text-[#89b4fa] hover:bg-[#313244] transition-all shrink-0"
              title="Attacher une image, un audio ou une vidéo"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder="Posez votre question ou présentez une idée..."
              className="flex-1 p-2 rounded-xl bg-[#313244] text-[#cdd6f4] text-xs focus:outline-none focus:border-[#89b4fa] border border-[#45475a]"
            />
            <button
              onClick={() => handleSend()}
              disabled={isLoading || (!input.trim() && !attachment)}
              className="p-2 rounded-xl bg-[#89b4fa] hover:bg-[#b4befe] disabled:opacity-40 text-[#11111b] transition-all shrink-0 shadow-md"
              title="Envoyer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <KemanSealIntroModal isOpen={showSealIntro} onClose={() => setShowSealIntro(false)} />
    </>
  );
};
