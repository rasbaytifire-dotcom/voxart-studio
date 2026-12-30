import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Mic,
  Music,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import {
  blobToAudioAsset,
  generateAmbientBedSample,
  generateTestVocalSample,
  type AudioAsset,
} from '../utils/audioInputHelpers';

interface AudioInputControlProps {
  value: AudioAsset | null;
  onChange: (asset: AudioAsset | null) => void;
  flowPromptSuggestion?: string;
}

const PEAK_HEIGHT_CLASSES = ['h-1', 'h-1.5', 'h-2', 'h-2.5', 'h-3'] as const;

function getPeakHeightClass(peak: number): string {
  const idx = Math.min(
    PEAK_HEIGHT_CLASSES.length - 1,
    Math.max(0, Math.floor(peak * PEAK_HEIGHT_CLASSES.length))
  );
  return PEAK_HEIGHT_CLASSES[idx];
}

export function AudioInputControl({
  value,
  onChange,
  flowPromptSuggestion,
}: AudioInputControlProps) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [flowOpen, setFlowOpen] = useState(false);
  const [flowPrompt, setFlowPrompt] = useState(
    flowPromptSuggestion ||
      'Ambiance musicale douce et cinématographique (instrumentale, sans paroles), kora acoustique chaleureuse, nappes légères, tempo calme adapté à une narration.'
  );
  const [promptEdited, setPromptEdited] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (!promptEdited && flowPromptSuggestion) {
      setFlowPrompt(flowPromptSuggestion);
    }
  }, [flowPromptSuggestion, promptEdited]);

  useEffect(() => {
    return () => {
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
    };
  }, []);

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(flowPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      setError('Impossible de copier automatiquement ; sélectionnez le texte manuellement.');
    }
  };

  const handleFile = async (file: File) => {
    setError(null);
    setBusy(true);
    try {
      const asset = await blobToAudioAsset(file, file.name);
      onChange(asset);
      setOptionsOpen(false);
      setFlowOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de décoder la piste audio de ce fichier.'
      );
    } finally {
      setBusy(false);
    }
  };

  const toggleRecording = async () => {
    setError(null);
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setBusy(true);
        try {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          const asset = await blobToAudioAsset(blob, 'Enregistrement_Micro.webm');
          onChange(asset);
          setOptionsOpen(false);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Échec du décodage micro.');
        } finally {
          setBusy(false);
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Accès microphone refusé ou indisponible dans ce navigateur.');
    }
  };

  const handleGenerateTest = async () => {
    setError(null);
    setBusy(true);
    try {
      const asset = await generateTestVocalSample(2.6);
      onChange(asset);
      setOptionsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de génération du signal test.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAmbient = async () => {
    setError(null);
    setBusy(true);
    try {
      const asset = await generateAmbientBedSample(6.0);
      onChange(asset);
      setOptionsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de génération du fond sonore.');
    } finally {
      setBusy(false);
    }
  };

  const togglePreview = () => {
    if (!value) return;
    if (!audioElRef.current || audioElRef.current.src !== value.url) {
      if (audioElRef.current) audioElRef.current.pause();
      const el = new Audio(value.url);
      el.onended = () => setPlaying(false);
      audioElRef.current = el;
    }
    if (playing) {
      audioElRef.current.pause();
      setPlaying(false);
    } else {
      audioElRef.current.play().catch(() => setPlaying(false));
      setPlaying(true);
    }
  };

  const previewPeaks = value
    ? value.peaks.filter((_, idx) => idx % 3 === 0).slice(0, 24)
    : [];

  return (
    <div className="space-y-2">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,video/mp4,video/webm,.mp3,.wav,.m4a,.mp4,.ogg,.webm"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = '';
        }}
      />

      {value && (
        <div className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-[#181825] border border-[#313244]">
          <button
            type="button"
            onClick={togglePreview}
            aria-label={playing ? 'Mettre en pause' : 'Écouter l’entrée audio'}
            className="w-9 h-9 rounded-lg bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa]"
          >
            {playing ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 ml-0.5 fill-current" />
            )}
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#cdd6f4] truncate">{value.filename}</div>
              <div className="text-[11px] font-mono text-[#a6adc8] tabular-nums shrink-0">
                {value.durationSec.toFixed(1)}s · {(value.sampleRate / 1000).toFixed(1)} kHz
              </div>
            </div>
            {previewPeaks.length > 0 && (
              <div className="flex items-end gap-[2px] h-3 overflow-hidden" aria-hidden="true">
                {previewPeaks.map((peak, idx) => (
                  <span
                    key={idx}
                    className={`w-[3px] rounded-full transition-opacity ${
                      playing ? 'bg-[#89b4fa]' : 'bg-[#89b4fa]/45'
                    } ${getPeakHeightClass(peak)}`}
                  />
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              if (audioElRef.current) audioElRef.current.pause();
              setPlaying(false);
              onChange(null);
            }}
            aria-label="Retirer l’audio"
            className="w-8 h-8 flex items-center justify-center text-[#a6adc8] hover:text-[#f38ba8] hover:bg-[#313244]/70 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex items-center gap-2">
        {recording ? (
          <button
            type="button"
            onClick={toggleRecording}
            className="flex-1 flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-xs font-bold rounded-xl bg-[#f38ba8] hover:opacity-95 text-[#11111b] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f38ba8]"
          >
            <Square className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>Arrêter l’enregistrement micro</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen((v) => !v)}
            className={`flex-1 flex items-center justify-between gap-2 min-h-[42px] px-3.5 py-2 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa] ${
              optionsOpen
                ? 'bg-[#89b4fa]/15 border-[#89b4fa]/60 text-[#89b4fa]'
                : 'bg-[#181825] hover:bg-[#313244] border-[#45475a] text-[#cdd6f4]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <SlidersHorizontal
                className={`w-3.5 h-3.5 shrink-0 ${optionsOpen ? 'text-[#89b4fa]' : 'text-[#89b4fa]'}`}
              />
              <span>{value ? 'Remplacer l’audio' : 'Options audio'}</span>
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                optionsOpen ? 'rotate-180 text-[#89b4fa]' : 'text-[#a6adc8]'
              }`}
            />
          </button>
        )}
      </div>

      {optionsOpen && !recording && (
        <div className="vox-drawer-reveal space-y-2.5 p-2.5 rounded-xl bg-[#181825] border border-[#313244]">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy}
              className="flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg bg-[#11111b] hover:bg-[#313244] text-[#cdd6f4] border border-[#313244] hover:border-[#45475a] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa]"
            >
              <Upload className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />
              <span>Fichier</span>
            </button>

            <button
              type="button"
              onClick={toggleRecording}
              disabled={busy}
              className="flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg bg-[#11111b] hover:bg-[#313244] text-[#cdd6f4] border border-[#313244] hover:border-[#45475a] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa]"
            >
              <Mic className="w-3.5 h-3.5 text-[#f38ba8] shrink-0" />
              <span>Micro</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateAmbient}
              disabled={busy}
              className="flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg bg-[#11111b] hover:bg-[#313244] text-[#a6e3a1] border border-[#313244] hover:border-[#45475a] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa]"
            >
              <Music className="w-3.5 h-3.5 shrink-0" />
              <span>Fond local</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateTest}
              disabled={busy}
              className="flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg bg-[#11111b] hover:bg-[#313244] text-[#fbbf24] border border-[#313244] hover:border-[#45475a] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa]"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Voix test</span>
            </button>
          </div>

          <button
            type="button"
            aria-expanded={flowOpen}
            onClick={() => setFlowOpen((v) => !v)}
            className={`w-full flex items-center justify-between gap-2 min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa] ${
              flowOpen
                ? 'bg-[#89b4fa]/15 border-[#89b4fa]/60 text-[#89b4fa]'
                : 'bg-[#11111b] hover:bg-[#313244] border-[#313244] hover:border-[#45475a] text-[#cdd6f4]'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <ExternalLink className="w-3.5 h-3.5 text-[#89b4fa] shrink-0" />
              <span className="truncate">Créer avec Flow Music (prompt + lien)</span>
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                flowOpen ? 'rotate-180' : 'text-[#a6adc8]'
              }`}
            />
          </button>

          {flowOpen && (
            <div className="vox-drawer-reveal p-3 rounded-xl bg-[#11111b] border border-[#313244] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#cdd6f4]">
                  Prompt suggéré pour Flow Music
                </span>
                {promptEdited && flowPromptSuggestion && (
                  <button
                    type="button"
                    onClick={() => {
                      setFlowPrompt(flowPromptSuggestion);
                      setPromptEdited(false);
                    }}
                    className="text-[11px] font-medium text-[#89b4fa] hover:underline cursor-pointer shrink-0"
                  >
                    Réinitialiser
                  </button>
                )}
              </div>

              <textarea
                rows={3}
                value={flowPrompt}
                onChange={(e) => {
                  setFlowPrompt(e.target.value);
                  setPromptEdited(true);
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#181825] border border-[#45475a] text-xs text-[#cdd6f4] leading-relaxed focus:outline-none focus:border-[#89b4fa]"
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyPrompt()}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa] ${
                    copiedPrompt
                      ? 'bg-[#a6e3a1]/15 border-[#a6e3a1]/50 text-[#a6e3a1]'
                      : 'bg-[#181825] hover:bg-[#313244] border-[#45475a] text-[#cdd6f4]'
                  }`}
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Copié</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#a6adc8] shrink-0" />
                      <span>Copier prompt</span>
                    </>
                  )}
                </button>

                <a
                  href="https://flowmusic.google"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#89b4fa] hover:bg-[#b4befe] text-[#11111b] text-xs font-bold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa]"
                >
                  <span>Flow Music</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-[#a6adc8] px-0.5">
                <span>Alternative Google Labs :</span>
                <a
                  href="https://labs.google/fx/tools/music-fx"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#89b4fa] hover:underline font-medium whitespace-nowrap"
                >
                  <span>Ouvrir MusicFX</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#181825] hover:bg-[#313244] border border-[#45475a] text-xs font-semibold text-[#89b4fa] transition-colors disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#89b4fa]"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>Importer le fichier créé (.mp3, .wav, .mp4)</span>
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="text-xs text-[#f38ba8] bg-[#f38ba8]/10 border border-[#f38ba8]/30 rounded-xl px-3 py-2">
          {error}
        </p>
      )}
    </div>
  );
}
