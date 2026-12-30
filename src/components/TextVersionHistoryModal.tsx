import React, { useEffect, useState } from 'react';
import { History, RotateCcw, Save, Trash2, X } from 'lucide-react';
import {
  TextVersionSnapshot,
  deleteTextVersion,
  getTextVersions,
  recordTextVersion,
} from '../utils/textVersionHistory';

interface TextVersionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectName: string;
  textId: string | number;
  currentTitle: string;
  currentContent: string;
  onRestoreContent: (newContent: string, newTitle: string) => void;
}

function wordCount(text: string): number {
  return (text || '').trim().split(/\s+/).filter(Boolean).length;
}

export const TextVersionHistoryModal: React.FC<TextVersionHistoryModalProps> = ({
  isOpen,
  onClose,
  projectName,
  textId,
  currentTitle,
  currentContent,
  onRestoreContent,
}) => {
  const [versions, setVersions] = useState<TextVersionSnapshot[]>([]);
  const [draft, setDraft] = useState<string>('');
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [showEditor, setShowEditor] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    // Automatically snapshot current state when opening history
    const list = recordTextVersion(projectName, textId, currentTitle, currentContent, 'Version actuelle');
    setVersions(list);
    setDraft(currentContent);
    setDraftTitle(currentTitle);
    setShowEditor(false);
  }, [isOpen, projectName, textId, currentTitle, currentContent]);

  if (!isOpen) return null;

  const handleSaveNewVersion = () => {
    // Save previous version first so nothing is lost
    recordTextVersion(projectName, textId, currentTitle, currentContent, 'Avant modification');
    const updated = recordTextVersion(
      projectName,
      textId,
      draftTitle.trim() || currentTitle,
      draft,
      'Modification enregistrée'
    );
    setVersions(updated);
    onRestoreContent(draft, draftTitle.trim() || currentTitle);
    setShowEditor(false);
  };

  const handleRestore = (snap: TextVersionSnapshot) => {
    recordTextVersion(projectName, textId, currentTitle, currentContent, 'Avant restauration');
    onRestoreContent(snap.content, snap.title || currentTitle);
    onClose();
  };

  const handleDeleteSnap = (id: string) => {
    setVersions(deleteTextVersion(projectName, textId, id));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88vh] flex flex-col bg-[#1e1e2e] border border-[#313244] rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-5 h-5 text-[#cba6f7] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#cdd6f4] truncate">
                Modifier &amp; Historique des versions
              </h3>
              <p className="text-[11px] text-[#a6adc8] truncate">{currentTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#313244] text-[#cdd6f4] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowEditor((v) => !v)}
          className="w-full min-h-[42px] px-3 rounded-xl bg-[#cba6f7]/15 border border-[#cba6f7]/40 text-[#cba6f7] font-bold text-xs cursor-pointer"
        >
          {showEditor ? 'Masquer l’éditeur' : 'Modifier ce texte (garde l’ancienne version)'}
        </button>

        {showEditor && (
          <div className="space-y-2 p-3 rounded-2xl bg-[#11111b] border border-[#313244]">
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[#1e1e2e] border border-[#313244] text-xs font-semibold text-[#cdd6f4]"
            />
            <textarea
              rows={6}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4] resize-y"
            />
            <button
              type="button"
              onClick={handleSaveNewVersion}
              className="w-full min-h-[42px] px-4 rounded-xl bg-emerald-500 text-[#11111b] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer la nouvelle version</span>
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {versions.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#6c7086]">
              Aucune version enregistrée.
            </div>
          ) : (
            versions.map((snap, idx) => (
              <div
                key={snap.id}
                className="p-3 rounded-2xl bg-[#181825] border border-[#313244] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#cdd6f4] flex items-center gap-1.5">
                      <span>{idx === 0 ? 'Dernière' : `v${versions.length - idx}`}</span>
                      {snap.note && (
                        <span className="text-[10px] font-normal text-[#a6adc8]">
                          · {snap.note}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-[#6c7086]">
                      {new Date(snap.savedAt).toLocaleString('fr-FR', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {wordCount(snap.content)} mots
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRestore(snap)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#cba6f7]/15 text-[#cba6f7] text-[11px] font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restaurer
                    </button>
                    {versions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSnap(snap.id)}
                        className="w-7 h-7 rounded-lg bg-red-500/10 text-red-400 flex items-center justify-center cursor-pointer"
                        aria-label="Supprimer cette version"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-[11px] text-[#a6adc8] line-clamp-2 whitespace-pre-wrap">
                  {snap.content}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
