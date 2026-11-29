import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, RotateCcw, Send, Square, Trash2 } from 'lucide-react';

interface VoiceRecorderProps {
  disabled?: boolean;
  onActiveChange?: (active: boolean) => void;
  onSend: (audioBlob: Blob, durationSec: number, filename: string) => Promise<void>;
  onError?: (message: string) => void;
}

function pickSupportedAudioMime(): { mimeType?: string; ext: string } {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return { ext: 'webm' };
  }
  const candidates = [
    { mimeType: 'audio/webm;codecs=opus', ext: 'webm' },
    { mimeType: 'audio/webm', ext: 'webm' },
    { mimeType: 'audio/mp4', ext: 'm4a' },
    { mimeType: 'audio/ogg;codecs=opus', ext: 'ogg' },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) return c;
  }
  return { ext: 'webm' };
}

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  disabled = false,
  onActiveChange,
  onSend,
  onError,
}) => {
  const [phase, setPhase] = useState<'idle' | 'recording' | 'preview' | 'sending'>('idle');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>([25, 40, 60, 45, 70, 50, 35, 55, 40, 30]);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewExt, setPreviewExt] = useState('webm');
  const [playing, setPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const secRef = useRef(0);
  const cancelledRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const cleanupCapture = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const clearPreview = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setPlaying(false);
    setPlayProgress(0);
    setPreviewBlob(null);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  useEffect(() => {
    onActiveChange?.(phase !== 'idle');
  }, [phase, onActiveChange]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore cleanup stop errors
        }
      }
      cleanupCapture();
      clearPreview();
    };
  }, [cleanupCapture, clearPreview]);

  const startRecording = async () => {
    if (disabled || phase !== 'idle') return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError?.('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      cancelledRef.current = false;
      chunksRef.current = [];
      secRef.current = 0;
      setRecordSeconds(0);

      const { mimeType, ext } = pickSupportedAudioMime();
      setPreviewExt(ext);
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        cleanupCapture();
        if (cancelledRef.current) {
          chunksRef.current = [];
          setPhase('idle');
          return;
        }
        const finalType = mimeType || recorder.mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalType });
        chunksRef.current = [];
        if (blob.size === 0) {
          onError?.('No audio was captured. Please try again.');
          setPhase('idle');
          return;
        }
        const url = URL.createObjectURL(blob);
        setPreviewBlob(blob);
        setPreviewUrl(url);
        setPlayProgress(0);
        setPlaying(false);
        setPhase('preview');
      };

      // Live microphone waveform meter via Web Audio API
      try {
        const AudioCtx =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 32;
          src.connect(analyser);
          const bins = new Uint8Array(analyser.frequencyBinCount);
          const sample = () => {
            if (cancelledRef.current) return;
            analyser.getByteFrequencyData(bins);
            const next = Array.from({ length: 12 }, (_, idx) => {
              const v = bins[idx % bins.length] || 0;
              return Math.max(18, Math.min(100, Math.round((v / 255) * 100)));
            });
            setLevels(next);
            rafRef.current = window.requestAnimationFrame(sample);
          };
          sample();
        }
      } catch {
        // Fallback levels stay cleanly rendered
      }

      recorder.start(150);
      mediaRecorderRef.current = recorder;
      setPhase('recording');
      timerRef.current = window.setInterval(() => {
        secRef.current += 1;
        setRecordSeconds(secRef.current);
      }, 1000);
    } catch {
      cleanupCapture();
      onError?.('Microphone access is required to record voice clips.');
    }
  };

  const stopToPreview = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const discardRecording = () => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupCapture();
      clearPreview();
      setPhase('idle');
    }
  };

  const handleRerecord = () => {
    clearPreview();
    setPhase('idle');
    window.setTimeout(() => {
      startRecording();
    }, 30);
  };

  const togglePlayback = () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      el.play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  };

  const handleSendClip = async () => {
    if (!previewBlob || phase === 'sending') return;
    setPhase('sending');
    try {
      const duration = Math.max(1, recordSeconds || 1);
      await onSend(previewBlob, duration, `voice_${Date.now()}.${previewExt}`);
      clearPreview();
      setPhase('idle');
    } catch (err: any) {
      setPhase('preview');
      onError?.(err?.message || 'Could not send voice clip.');
    }
  };

  if (phase === 'idle') {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={startRecording}
        title="Record Voice Clip"
        aria-label="Record voice clip"
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 transition-colors disabled:opacity-50"
      >
        <Mic className="w-4 h-4" />
      </button>
    );
  }

  if (phase === 'recording') {
    return (
      <div className="flex-1 min-w-0 h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-red-500/10 border border-red-500/40 flex items-center justify-between gap-2 text-xs text-red-600 dark:text-red-300">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse shrink-0" />
          <span className="font-mono-num font-semibold shrink-0">
            {formatDuration(recordSeconds)}
          </span>
          <div className="hidden xs:flex items-center gap-0.5 h-5" aria-hidden="true">
            {levels.map((lvl, idx) => (
              <span
                key={idx}
                style={{ height: `${Math.max(20, lvl)}%` }}
                className="w-1 rounded-full bg-red-500/80 transition-[height] duration-75"
              />
            ))}
          </div>
          <span className="text-[11px] truncate opacity-85">Recording...</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={discardRecording}
            title="Discard recording"
            aria-label="Discard voice recording"
            className="w-7 h-7 rounded-lg hover:bg-red-500/15 flex items-center justify-center text-red-600 dark:text-red-300"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={stopToPreview}
            title="Stop & preview"
            className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold flex items-center gap-1"
          >
            <Square className="w-3 h-3" />
            <span>Stop</span>
          </button>
        </div>
      </div>
    );
  }

  // Preview or Sending state
  return (
    <div className="flex-1 min-w-0 h-9 sm:h-10 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-red-500/40 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <button
          type="button"
          onClick={togglePlayback}
          aria-label={playing ? 'Pause voice preview' : 'Play voice preview'}
          className="w-7 h-7 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shrink-0"
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 overflow-hidden">
            <div
              className="h-full bg-red-600 transition-[width] duration-100"
              style={{ width: `${Math.round(playProgress * 100)}%` }}
            />
          </div>
          <span className="text-[11px] font-mono-num text-slate-600 dark:text-slate-300 shrink-0">
            {formatDuration(recordSeconds)}
          </span>
        </div>

        {previewUrl && (
          <audio
            ref={audioRef}
            src={previewUrl}
            onTimeUpdate={() => {
              const el = audioRef.current;
              if (!el || !el.duration || !Number.isFinite(el.duration)) return;
              setPlayProgress(Math.min(1, el.currentTime / el.duration));
            }}
            onEnded={() => {
              setPlaying(false);
              setPlayProgress(0);
            }}
            className="hidden"
          />
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          disabled={phase === 'sending'}
          onClick={handleRerecord}
          title="Re-record"
          aria-label="Re-record voice clip"
          className="w-7 h-7 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={phase === 'sending'}
          onClick={discardRecording}
          title="Delete clip"
          aria-label="Delete voice clip"
          className="w-7 h-7 rounded-lg hover:bg-red-500/10 flex items-center justify-center text-red-600 dark:text-red-400"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={phase === 'sending'}
          onClick={handleSendClip}
          title="Send voice clip"
          aria-label="Send voice clip"
          className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1"
        >
          <Send className="w-3 h-3" />
          <span>{phase === 'sending' ? 'Sending...' : 'Send'}</span>
        </button>
      </div>
    </div>
  );
};
