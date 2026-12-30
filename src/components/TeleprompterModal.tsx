import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  FlipHorizontal2,
  Mic,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  X,
} from 'lucide-react';
import { pushKeepScreenAwake, triggerHaptic } from '../utils/nativeFeatures';

interface TeleprompterModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  content: string;
  projectName: string;
  onSaveRecording?: (payload: {
    projectName: string;
    name: string;
    dataUrl: string;
  }) => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const TeleprompterModal: React.FC<TeleprompterModalProps> = ({
  isOpen,
  onClose,
  title,
  content,
  projectName,
  onSaveRecording,
}) => {
  const [isScrolling, setIsScrolling] = useState(false);
  const [speed, setSpeed] = useState(32); // px/sec
  const [fontSize, setFontSize] = useState(30); // px
  const [mirrored, setMirrored] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [recError, setRecError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTsRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  // Keep screen awake while teleprompter is open
  useEffect(() => {
    if (!isOpen) return;
    const release = pushKeepScreenAwake();
    return () => {
      release();
    };
  }, [isOpen]);

  // Auto-scroll loop
  useEffect(() => {
    if (!isOpen || !isScrolling) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastTsRef.current = null;
      return;
    }

    const tick = (ts: number) => {
      const el = scrollRef.current;
      if (el) {
        if (lastTsRef.current !== null) {
          const dt = (ts - lastTsRef.current) / 1000;
          el.scrollTop += speed * dt;
          if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
            setIsScrolling(false);
            return;
          }
        }
        lastTsRef.current = ts;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isOpen, isScrolling, speed]);

  // Cleanup recording on close
  useEffect(() => {
    if (isOpen) {
      setSavedNotice(null);
      setRecError(null);
      setIsScrolling(false);
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      return;
    }
    stopRecordingInternal(false);
  }, [isOpen]);

  const stopRecordingInternal = (saveAfter: boolean) => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      if (!saveAfter) {
        mr.onstop = null;
      }
      try {
        mr.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (!saveAfter && streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
  };

  const handleToggleRecord = async () => {
    if (isRecording) {
      stopRecordingInternal(true);
      triggerHaptic('medium');
      return;
    }
    setRecError(null);
    setSavedNotice(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setRecError('Micro indisponible sur cet appareil.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      mr.onstop = () => {
        const mime = mr.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (blob.size > 0 && onSaveRecording) {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              const base = (title || 'Prise_Scene').replace(/\.[^/.]+$/, '').slice(0, 40);
              const stamp = new Date().toISOString().slice(11, 16).replace(':', 'h');
              onSaveRecording({
                projectName,
                name: `${base}_Scene_${stamp}`,
                dataUrl: reader.result,
              });
              setSavedNotice('Prise enregistrée dans le projet !');
              triggerHaptic('success');
            }
          };
          reader.readAsDataURL(blob);
        }
      };

      mr.start(500);
      setIsRecording(true);
      setRecordSeconds(0);
      triggerHaptic('medium');
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setRecError("Autorisez l'accès au microphone pour enregistrer.");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-black text-white flex flex-col select-none">
      {/* Top minimal bar */}
      <div
        className={`flex items-center justify-between gap-2 px-4 py-3 bg-black/85 border-b border-white/10 transition-opacity ${
          controlsVisible ? 'opacity-100' : 'opacity-20'
        }`}
      >
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#fbbf24] truncate">{title}</div>
          <div className="text-[10px] text-white/60 truncate">{projectName} · Mode Scène</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isRecording && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-600/90 text-[11px] font-bold">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              {formatTimer(recordSeconds)}
            </span>
          )}
          <button
            type="button"
            onClick={() => setMirrored((m) => !m)}
            className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer ${
              mirrored ? 'bg-[#f59e0b] text-black' : 'bg-white/10 text-white'
            }`}
            title="Effet miroir"
          >
            <FlipHorizontal2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              stopRecordingInternal(true);
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-white/10 text-white flex items-center justify-center cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Reading guide bar */}
      <div className="pointer-events-none fixed left-0 right-0 top-[36%] h-[2px] bg-[#f59e0b]/45 z-10" />

      {/* Main scrolling text area */}
      <div
        ref={scrollRef}
        onClick={() => {
          setIsScrolling((s) => !s);
          setControlsVisible(true);
        }}
        className="flex-1 overflow-y-auto px-6 sm:px-14 cursor-pointer"
        style={{
          paddingTop: '34vh',
          paddingBottom: '48vh',
          transform: mirrored ? 'scaleX(-1)' : 'none',
        }}
      >
        <div
          className="max-w-3xl mx-auto whitespace-pre-wrap font-semibold tracking-wide text-center text-white/95"
          style={{
            fontSize: `${fontSize}px`,
            lineHeight: 1.55,
          }}
        >
          {content || 'Aucun texte à afficher.'}
        </div>
      </div>

      {/* Status notice */}
      {(savedNotice || recError) && (
        <div className="px-4 py-2 text-center text-xs font-semibold">
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-600/90 text-white">
              <Check className="w-3.5 h-3.5" />
              {savedNotice}
            </span>
          )}
          {recError && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-red-600/90 text-white">
              {recError}
            </span>
          )}
        </div>
      )}

      {/* Bottom controls */}
      <div className="px-4 py-3 bg-[#09090d] border-t border-white/10 space-y-2.5">
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              if (scrollRef.current) scrollRef.current.scrollTop = 0;
              setIsScrolling(false);
            }}
            className="w-11 h-11 rounded-xl bg-white/10 text-white flex items-center justify-center cursor-pointer"
            title="Revenir au début"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsScrolling((s) => !s)}
            className="min-w-[130px] h-11 px-5 rounded-xl bg-[#f59e0b] text-black font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {isScrolling ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isScrolling ? 'Pause' : 'Défiler'}</span>
          </button>

          {onSaveRecording && (
            <button
              type="button"
              onClick={() => void handleToggleRecord()}
              className={`h-11 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                isRecording ? 'bg-red-600 text-white' : 'bg-white/15 text-white'
              }`}
            >
              {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-4 h-4" />}
              <span>{isRecording ? 'Stop' : 'Micro'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 max-w-md mx-auto">
          <div className="flex items-center gap-2 text-[11px] text-white/75">
            <span className="shrink-0">Vitesse</span>
            <input
              type="range"
              min={8}
              max={110}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="flex-1 accent-[#f59e0b]"
            />
          </div>
          <div className="flex items-center justify-end gap-1.5 text-[11px] text-white/75">
            <button
              type="button"
              onClick={() => setFontSize((f) => Math.max(18, f - 2))}
              className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-10 text-center font-bold">{fontSize}px</span>
            <button
              type="button"
              onClick={() => setFontSize((f) => Math.min(54, f + 2))}
              className="w-7 h-7 rounded-lg bg-white/10 flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
