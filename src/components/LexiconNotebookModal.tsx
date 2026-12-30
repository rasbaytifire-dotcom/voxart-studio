import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, Copy, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';

export type LexiconCategory = 'rime' | 'metaphore' | 'wolof' | 'mot_cle' | 'accroche';

export interface LexiconEntry {
  id: string;
  word: string;
  note: string;
  category: LexiconCategory;
  createdAt: string;
}

const STORAGE_KEY = 'voxart_lexicon_notebook_v1';

const CATEGORY_META: Record<LexiconCategory, { label: string; color: string }> = {
  rime: { label: 'Rime', color: 'text-[#89b4fa]' },
  metaphore: { label: 'Métaphore', color: 'text-[#cba6f7]' },
  wolof: { label: 'Wolof / Culture', color: 'text-[#fbbf24]' },
  mot_cle: { label: 'Mot-clé', color: 'text-[#a6e3a1]' },
  accroche: { label: 'Accroche', color: 'text-[#fab387]' },
};

const STARTER_ENTRIES: LexiconEntry[] = [
  {
    id: 'seed_1',
    word: 'Ndimbël / Solidarité',
    note: 'Force collective, entraide enracinée dans la tradition.',
    category: 'wolof',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed_2',
    word: 'Teranga',
    note: 'Hospitalité, dignité, chaleur humaine sénégalaise.',
    category: 'wolof',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed_3',
    word: 'La nuit porte le tambour comme une braise',
    note: 'Image poétique pour ouverture slam ou voix off.',
    category: 'metaphore',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed_4',
    word: 'Horizon, frisson, pulsation, transmission, passion, rébellion',
    note: 'Famille de rimes en -ion (cadence forte en slam).',
    category: 'rime',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

// Compact offline French creative rhyme bank grouped by sound suffix
const OFFLINE_RHYME_BANK: Record<string, string[]> = {
  ion: ['horizon', 'passion', 'frisson', 'pulsation', 'nation', 'chanson', 'vision', 'mission', 'émotion', 'lumière-rébellion'],
  oir: ['mémoire', 'victoire', 'espoir', 'histoire', 'miroir', 'savoir', 'pouvoir', 'terroir', 'noir', 'soir'],
  eur: ['cœur', 'douceur', 'chaleur', 'fleur', 'bonheur', 'fureur', 'lueur', 'sueur', 'couleur', 'voix-en-chœur'],
  ment: ['vent', 'serment', 'moment', 'mouvement', 'firmament', 'talent', 'battement', 'vivant', 'soleil-levant'],
  é: ['liberté', 'dignité', 'clarté', 'vérité', 'beauté', 'fraternité', 'cité', 'héritage-sacré', 'fierté'],
  a: ['voix', 'pas', 'éclat', 'combat', 'là-bas', 'débat', 'aura', 'sérénité-là', 'samba'],
  i: ['vie', 'nuit', 'cri', 'infini', 'esprit', 'mélodie', 'harmonie', 'patrie', 'pluie', 'poésie'],
  age: ['voyage', 'héritage', 'visage', 'message', 'passage', 'courage', 'orage', 'nuage', 'rivage', 'sillage'],
  er: ['mer', 'terre', 'lumière', 'prière', 'frère', 'mystère', 'colère', 'poussière', 'éclaire', 'hier'],
};

function loadEntries(): LexiconEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return STARTER_ENTRIES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : STARTER_ENTRIES;
  } catch {
    return STARTER_ENTRIES;
  }
}

function saveEntries(list: LexiconEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function findOfflineRhymes(word: string): string[] {
  const clean = word.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (clean.length < 2) return [];
  const matches = new Set<string>();
  Object.entries(OFFLINE_RHYME_BANK).forEach(([suffix, words]) => {
    const normSuffix = suffix.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (clean.endsWith(normSuffix) || normSuffix === clean) {
      words.forEach((w) => {
        if (w.toLowerCase() !== word.trim().toLowerCase()) matches.add(w);
      });
    }
  });
  return Array.from(matches).slice(0, 12);
}

interface LexiconNotebookModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LexiconNotebookModal: React.FC<LexiconNotebookModalProps> = ({ isOpen, onClose }) => {
  const [entries, setEntries] = useState<LexiconEntry[]>([]);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | LexiconCategory>('all');
  const [newWord, setNewWord] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newCat, setNewCat] = useState<LexiconCategory>('rime');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setEntries(loadEntries());
    }
  }, [isOpen]);

  const suggestedRhymes = useMemo(() => findOfflineRhymes(search), [search]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (catFilter !== 'all' && e.category !== catFilter) return false;
      if (!q) return true;
      return e.word.toLowerCase().includes(q) || e.note.toLowerCase().includes(q);
    });
  }, [entries, search, catFilter]);

  if (!isOpen) return null;

  const handleAdd = () => {
    if (!newWord.trim()) return;
    const item: LexiconEntry = {
      id: `lx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      word: newWord.trim(),
      note: newNote.trim(),
      category: newCat,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...entries];
    setEntries(next);
    saveEntries(next);
    setNewWord('');
    setNewNote('');
    setShowAddForm(false);
  };

  const handleDelete = (id: string) => {
    const next = entries.filter((e) => e.id !== id);
    setEntries(next);
    saveEntries(next);
  };

  const handleCopy = async (text: string, id: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    }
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
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#fbbf24]" />
            <div>
              <h3 className="text-sm font-bold text-[#cdd6f4]">Carnet &amp; Rimes hors-ligne</h3>
              <p className="text-[11px] text-[#a6adc8]">
                Lexique personnel FR / Wolof, métaphores &amp; rimes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-[#313244] text-[#cdd6f4] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Rhyme finder */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#6c7086] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Chercher un mot ou trouver des rimes (ex: espoir, lumière...)"
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#fbbf24] focus:outline-none text-xs text-[#cdd6f4]"
          />
        </div>

        {/* Instant Offline Rhyme Suggestions */}
        {suggestedRhymes.length > 0 && (
          <div className="p-2.5 rounded-xl bg-[#fbbf24]/10 border border-[#fbbf24]/30 space-y-1.5">
            <div className="text-[10px] font-bold text-[#fbbf24] flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              <span>Rimes suggérées hors-ligne :</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {suggestedRhymes.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => void handleCopy(r, `r_${r}`)}
                  className="px-2 py-1 rounded-lg bg-[#181825] border border-[#313244] text-[11px] font-semibold text-[#cdd6f4] hover:border-[#fbbf24]/60 cursor-pointer"
                >
                  {copiedId === `r_${r}` ? 'Copié ✓' : r}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Filter + Add toggle */}
        <div className="flex items-center gap-2">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as 'all' | LexiconCategory)}
            className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
          >
            <option value="all">Toutes les catégories ({entries.length})</option>
            {(Object.keys(CATEGORY_META) as LexiconCategory[]).map((k) => (
              <option key={k} value={k}>
                {CATEGORY_META[k].label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[38px] px-3 rounded-xl bg-[#fbbf24] text-[#11111b] font-bold text-xs flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Ajouter</span>
          </button>
        </div>

        {showAddForm && (
          <div className="p-3 rounded-2xl bg-[#11111b] border border-[#313244] space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Mot, expression ou vers..."
                className="sm:col-span-2 min-h-[38px] px-3 rounded-xl bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4]"
              />
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as LexiconCategory)}
                className="min-h-[38px] px-2.5 rounded-xl bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4]"
              >
                {(Object.keys(CATEGORY_META) as LexiconCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {CATEGORY_META[k].label}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder="Sens, rimes associées ou contexte (optionnel)"
              className="w-full min-h-[38px] px-3 rounded-xl bg-[#1e1e2e] border border-[#313244] text-xs text-[#cdd6f4]"
            />
            <button
              type="button"
              onClick={handleAdd}
              className="w-full min-h-[38px] rounded-xl bg-emerald-500 text-[#11111b] font-bold text-xs cursor-pointer"
            >
              Enregistrer dans mon carnet
            </button>
          </div>
        )}

        {/* Entries list */}
        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#6c7086]">
              Aucune entrée trouvée dans votre carnet.
            </div>
          ) : (
            filtered.map((entry) => (
              <div
                key={entry.id}
                className="p-3 rounded-2xl bg-[#181825] border border-[#313244] flex items-start justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className={`text-[10px] font-bold uppercase ${CATEGORY_META[entry.category].color}`}>
                    {CATEGORY_META[entry.category].label}
                  </div>
                  <div className="text-xs font-bold text-[#cdd6f4] mt-0.5">{entry.word}</div>
                  {entry.note && (
                    <div className="text-[11px] text-[#a6adc8] mt-0.5">{entry.note}</div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(entry.word, entry.id)}
                    className="w-8 h-8 rounded-lg bg-[#313244] text-[#cdd6f4] flex items-center justify-center cursor-pointer"
                    title="Copier"
                  >
                    {copiedId === entry.id ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry.id)}
                    className="w-8 h-8 rounded-lg bg-red-500/10 text-red-400 flex items-center justify-center cursor-pointer"
                    title="Supprimer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
