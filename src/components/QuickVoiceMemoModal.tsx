import React, { useEffect, useRef, useState } from 'react';
import { Check, Mic, Pause, Play, Save, Square, Trash2, X } from 'lucide-react';
import { pushKeepScreenAwake, triggerHaptic } from '../utils/nativeFeatures';

export interface QuickMemoSavePayload {
  projectName: string;
  name: string;
  audioDataUrl: string;
  noteText?: string;
}

interface QuickVoiceMemoModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectNames: string[];
  onSaveMemo: (payload: QuickMemoSavePayload) => void;
}

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const QuickVoiceMemoModal: React.FC<QuickVoiceMemoModalProps> = ({
  isOpen,
  onClose,
  projectNames,
  onSaveMemo,
}) => {
  const [status, setStatus] = useState<'idle' | 'recording' | 'paused' | 'ready'>('idle');
  const [seconds, setSeconds] = useState(0);
  const [audioDataUrl, setAudioDataUrl] = useState<string | null>(null);
  const [memoTitle, setMemoTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [targetProject, setTargetProject] = useState<string>('Idées');
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);

  const mrRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);

  const stopResources = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (meterRafRef.current) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setLevel(0);
  };

  useEffect(() => {
    if (!isOpen) {
      if (mrRef.current && mrRef.current.state !== 'inactive') {
        mrRef.current.onstop = null;
        try {
          mrRef.current.stop();
        } catch {
          // ignore
        }
      }
      mrRef.current = null;
      stopResources();
      setStatus('idle');
      setSeconds(0);
      setAudioDataUrl(null);
      setMemoTitle('');
      setNoteText('');
      setError(null);
      return;
    }
    const release = pushKeepScreenAwake();
    const now = new Date();
    const stamp = `${now.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
    setMemoTitle(`Idée vocale ${stamp}`);
    setTargetProject(projectNames.includes('Idées') ? 'Idées' : 'Idées');
    return () => {
      release();
    };
  }, [isOpen, projectNames]);

  if (!isOpen) return null;

  const startRecording = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone non disponible sur cet appareil.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      // Audio level meter
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const src = ctx.createMediaStreamSource(stream);
        src.connect(analyser);
        const buf = new Uint8Array(analyser.frequencyBinCount);
        const loop = () => {
          analyser.getByteFrequencyData(buf);
          const avg = buf.reduce((s, v) => s + v, 0) / buf.length;
          setLevel(Math.min(100, Math.round(avg * 1.4)));
          meterRafRef.current = requestAnimationFrame(loop);
        };
        meterRafRef.current = requestAnimationFrame(loop);
      } catch {
        // meter optional
      }

      const mr = new MediaRecorder(stream);
      mrRef.current = mr;
      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const mime = mr.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        stopResources();
        if (blob.size > 0) {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              setAudioDataUrl(reader.result);
              setStatus('ready');
              triggerHaptic('success');
            }
          };
          reader.readAsDataURL(blob);
        } else {
          setStatus('idle');
        }
      };

      mr.start(400);
      setSeconds(0);
      setStatus('recording');
      triggerHaptic('medium');
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError("Autorisez l'accès au microphone pour enregistrer un mémo éclair.");
    }
  };

  const pauseOrResume = () => {
    const mr = mrRef.current;
    if (!mr) return;
    if (status === 'recording') {
      mr.pause();
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      setStatus('paused');
    } else if (status === 'paused') {
      mr.resume();
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
      setStatus('recording');
    }
    triggerHaptic('light');
  };

  const stopRecording = () => {
    const mr = mrRef.current;
    if (mr && mr.state !== 'inactive') {
      mr.stop();
    }
    triggerHaptic('medium');
  };

  const discard = () => {
    setAudioDataUrl(null);
    setStatus('idle');
    setSeconds(0);
  };

  const handleSave = () => {
    if (!audioDataUrl) return;
    onSaveMemo({
      projectName: targetProject || 'Idées',
      name: memoTitle.trim() || `Mémo_${Date.now()}`,
      audioDataUrl,
      noteText: noteText.trim() || undefined,
    });
    triggerHaptic('success');
    onClose();
  };

  const projectOptions = Array.from(new Set(['Idées', ...projectNames]));

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#1e1e2e] border border-[#313244] rounded-t-3xl sm:rounded-3xl p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-xl bg-red-500/15 text-red-400 flex items-center justify-center">
              <Mic className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#cdd6f4]">Mémo éclair vocal</h3>
              <p className="text-[11px] text-[#a6adc8]">
                100 % hors-ligne · enregistré dans votre projet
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

        {/* Live timer + level bar */}
        <div className="p-4 rounded-2xl bg-[#11111b] border border-[#313244] text-center space-y-3">
          <div className="text-3xl font-extrabold font-mono text-[#cdd6f4]">
            {fmt(seconds)}
          </div>
          <div className="w-full h-2 rounded-full bg-[#313244] overflow-hidden">
            <div
              className={`h-full transition-all duration-100 ${
                status === 'recording' ? 'bg-red-500' : 'bg-[#f59e0b]'
              }`}
              style={{ width: `${status === 'recording' ? Math.max(8, level) : 0}%` }}
            />
          </div>

          {status === 'idle' && (
            <button
              type="button"
              onClick={() => void startRecording()}
              className="mx-auto min-h-[52px] px-7 rounded-2xl bg-red-500 hover:bg-red-400 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Mic className="w-5 h-5" />
              <span>Enregistrer une idée</span>
            </button>
          )}

          {(status === 'recording' || status === 'paused') && (
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={pauseOrResume}
                className="min-h-[46px] px-4 rounded-xl bg-[#313244] text-[#cdd6f4] font-bold text-xs flex items-center gap-2 cursor-pointer"
              >
                {status === 'recording' ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{status === 'recording' ? 'Pause' : 'Reprendre'}</span>
              </button>
              <button
                type="button"
                onClick={stopRecording}
                className="min-h-[46px] px-5 rounded-xl bg-[#f59e0b] text-[#11111b] font-extrabold text-xs flex items-center gap-2 cursor-pointer"
              >
                <Square className="w-4 h-4" />
                <span>Terminer</span>
              </button>
            </div>
          )}

          {status === 'ready' && audioDataUrl && (
            <div className="space-y-2">
              <audio src={audioDataUrl} controls className="w-full h-10" />
              <div className="flex items-center justify-center gap-2 text-[11px] text-emerald-400 font-semibold">
                <Check className="w-3.5 h-3.5" />
                <span>Idée capturée ({fmt(seconds)})</span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-[11px] text-red-300">
            {error}
          </div>
        )}

        {status === 'ready' && (
          <div className="space-y-2.5">
            <input
              type="text"
              value={memoTitle}
              onChange={(e) => setMemoTitle(e.target.value)}
              placeholder="Titre de l'idée"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] focus:outline-none text-xs text-[#cdd6f4]"
            />
            <select
              value={targetProject}
              onChange={(e) => setTargetProject(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#11111b] border border-[#313244] text-xs text-[#cdd6f4] cursor-pointer"
            >
              {projectOptions.map((p) => (
                <option key={p} value={p}>
                  Dossier projet : {p}
                </option>
              ))}
            </select>
            <textarea
              rows={2}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Note rapide optionnelle (mots-clés, rythme, ambiance...)"
              className="w-full px-3 py-2 rounded-xl bg-[#11111b] border border-[#313244] focus:border-[#f59e0b] focus:outline-none text-xs text-[#cdd6f4]"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={discard}
                className="min-h-[46px] px-3.5 rounded-xl bg-[#313244] text-red-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Refaire</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-emerald-500 text-[#11111b] font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Sauvegarder dans « {targetProject} »</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
