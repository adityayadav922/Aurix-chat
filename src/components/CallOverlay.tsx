import React, { useEffect, useRef, useState } from 'react';
import {
  Captions,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Send,
  Video,
  VideoOff,
} from 'lucide-react';
import { WORLD_LANGUAGES } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { apiFetch } from '../lib/api';
import type { ActiveCall, CallCaption } from '../types/aurix';
import { Avatar } from './Avatar';

interface CallOverlayProps {
  call: ActiveCall;
  onEndCall: (durationSec: number) => void;
}

export const CallOverlay: React.FC<CallOverlayProps> = ({ call, onEndCall }) => {
  const { user } = useAuth();
  const { sendEvent, addListener } = useSocket();

  const [muted, setMuted] = useState(false);
  const [videoOn, setVideoOn] = useState(call.mode !== 'voice');
  const [screenSharing, setScreenSharing] = useState(false);
  const [captionsOn, setCaptionsOn] = useState(false);
  const [captions, setCaptions] = useState<CallCaption[]>([]);
  const [captionDraft, setCaptionDraft] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function initMedia() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: call.mode !== 'voice',
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      } catch {
        setMediaNotice('Camera/microphone unavailable in this environment — audio/avatar mode active.');
        setVideoOn(false);
      }
    }
    initMedia();

    return () => {
      cancelled = true;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [call.mode]);

  useEffect(() => {
    const remove = addListener(async (ev) => {
      if (ev.type === 'call:caption' && ev.callId === call.callId) {
        let translatedText: string | undefined;
        if (user?.preferredLanguage && ev.fromUserId !== user.id) {
          const targetLang =
            WORLD_LANGUAGES.find((l) => l.code === user.preferredLanguage)?.name || 'English';
          try {
            const res = await apiFetch<{ translatedText: string }>('/api/translate', {
              method: 'POST',
              body: JSON.stringify({ text: ev.text, targetLanguage: targetLang }),
            });
            translatedText = res.translatedText;
          } catch {
            // Keep original caption
          }
        }
        setCaptions((prev) => [
          ...prev.slice(-6),
          {
            id: `${Date.now()}_${Math.random()}`,
            speakerName: ev.speakerName || 'Participant',
            originalText: ev.text,
            translatedText,
            targetLang: user?.preferredLanguage,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    });
    return remove;
  }, [addListener, call.callId, user?.id, user?.preferredLanguage]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    sendEvent({ type: 'call:state', callId: call.callId, conversationId: call.conversationId, muted: next });
  };

  const toggleVideo = () => {
    const next = !videoOn;
    setVideoOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      setScreenSharing(false);
      return;
    }
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = screenStream;
      }
      setScreenSharing(true);
      screenStream.getVideoTracks()[0].onended = () => {
        setScreenSharing(false);
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      };
    } catch {
      setMediaNotice('Screen sharing was cancelled or unavailable.');
    }
  };

  const sendLiveCaption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!captionDraft.trim()) return;
    const text = captionDraft.trim();
    setCaptionDraft('');
    sendEvent({
      type: 'call:caption',
      callId: call.callId,
      conversationId: call.conversationId,
      speakerName: user?.fullName || 'You',
      text,
    });
  };

  const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
  const secs = String(elapsed % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 bg-[#070B12]/95 backdrop-blur-md text-white flex flex-col">
      {/* Call Header */}
      <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
        <div>
          <div className="text-xs text-red-300 font-medium">
            {call.mode === 'voice'
              ? 'Encrypted Voice Call'
              : call.mode === 'video'
              ? 'Encrypted Video Call'
              : 'Group Video Conference'}
          </div>
          <h2 className="font-display text-lg font-bold">{call.title}</h2>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-3 py-1 rounded-lg bg-white/10 font-mono-num text-sm">
            {mins}:{secs}
          </span>
        </div>
      </div>

      {mediaNotice && (
        <div className="mx-auto mt-3 px-4 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-amber-200">
          {mediaNotice}
        </div>
      )}

      {/* Participant Grid */}
      <div className="flex-1 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 items-center justify-center max-w-6xl mx-auto w-full overflow-y-auto">
        {/* Local User Tile */}
        <div className="relative aspect-video rounded-2xl bg-slate-900 border border-white/10 overflow-hidden flex flex-col items-center justify-center">
          {videoOn || screenSharing ? (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="w-full h-full object-cover"
            />
          ) : (
            <Avatar name={user?.fullName || 'You'} src={user?.avatarUrl} size="xl" />
          )}
          <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/60 text-xs font-medium flex items-center gap-1.5">
            <span>{user?.fullName} (You)</span>
            {muted && <MicOff className="w-3.5 h-3.5 text-red-400" />}
          </div>
        </div>

        {/* Remote Participants */}
        {call.participants
          .filter((p) => p.userId !== user?.id)
          .slice(0, 5)
          .map((p) => (
            <div
              key={p.userId}
              className="relative aspect-video rounded-2xl bg-slate-900 border border-white/10 overflow-hidden flex flex-col items-center justify-center gap-2"
            >
              <Avatar
                name={p.fullName}
                src={p.avatarUrl}
                countryCode={p.countryCode}
                showFlag
                size="xl"
              />
              <div className="text-xs text-slate-400">
                {call.status === 'ringing' ? 'Connecting...' : 'Connected'}
              </div>
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-lg bg-black/60 text-xs font-medium">
                {p.fullName}
              </div>
            </div>
          ))}
      </div>

      {/* Live Translated Captions Panel */}
      {captionsOn && (
        <div className="max-w-2xl w-full mx-auto px-4 mb-3 space-y-2">
          <div className="p-3 rounded-xl bg-black/60 border border-white/15 max-h-32 overflow-y-auto space-y-1.5 text-xs">
            {captions.length === 0 ? (
              <p className="text-slate-400">
                Live translated captions active. Send a caption below to translate in real time across participants.
              </p>
            ) : (
              captions.map((c) => (
                <div key={c.id}>
                  <span className="font-semibold text-red-300">{c.speakerName}: </span>
                  <span>{c.translatedText || c.originalText}</span>
                  {c.translatedText && (
                    <span className="text-slate-400 ml-1.5">({c.originalText})</span>
                  )}
                </div>
              ))
            )}
          </div>
          <form onSubmit={sendLiveCaption} className="flex items-center gap-2">
            <input
              type="text"
              value={captionDraft}
              onChange={(e) => setCaptionDraft(e.target.value)}
              placeholder="Type live caption to broadcast & translate..."
              className="flex-1 h-9 px-3 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="h-9 px-3 rounded-xl bg-red-600 text-white text-xs font-semibold flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>
      )}

      {/* Controls Bar */}
      <div className="py-5 px-4 border-t border-white/10 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={toggleMute}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
            muted ? 'bg-red-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title={muted ? 'Unmute' : 'Mute'}
        >
          {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={toggleVideo}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
            !videoOn ? 'bg-slate-800 text-slate-300' : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title={videoOn ? 'Turn off camera' : 'Turn on camera'}
        >
          {videoOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={toggleScreenShare}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
            screenSharing ? 'bg-red-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title="Share screen"
        >
          <MonitorUp className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => setCaptionsOn((v) => !v)}
          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
            captionsOn ? 'bg-red-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
          }`}
          title="Live Translated Captions"
        >
          <Captions className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => onEndCall(elapsed)}
          className="h-12 px-6 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-semibold text-sm flex items-center gap-2 ml-2"
        >
          <PhoneOff className="w-4 h-4" />
          <span>End Call</span>
        </button>
      </div>
    </div>
  );
};
