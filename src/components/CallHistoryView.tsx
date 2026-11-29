import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  MessageSquare,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { apiFetch } from '../lib/api';
import { getEffectivePresence } from '../lib/presence';
import type { CallLogItem } from '../types/aurix';
import { Avatar } from './Avatar';

interface CallHistoryViewProps {
  compact?: boolean;
  onStartCallByConversationId?: (
    conversationId: string,
    mode: 'voice' | 'video' | 'group_video'
  ) => void;
  onOpenConversationById?: (conversationId: string) => void;
}

type CallFilter = 'all' | 'voice' | 'video' | 'missed';

function formatDuration(sec: number): string {
  if (!sec || sec <= 0) return '0s';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s.toString().padStart(2, '0')}s`;
  return `${s}s`;
}

function formatCallTimestamp(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const d = new Date(ts);
  const diffDays = Math.floor((Date.now() - ts) / 86_400_000);
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 0) return `Today, ${timeStr}`;
  if (diffDays === 1) return `Yesterday, ${timeStr}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${timeStr}`;
}

export const CallHistoryView: React.FC<CallHistoryViewProps> = ({
  compact = false,
  onStartCallByConversationId,
  onOpenConversationById,
}) => {
  const { user } = useAuth();
  const { addListener, presenceByUserId } = useSocket();
  const [calls, setCalls] = useState<CallLogItem[]>([]);
  const [filter, setFilter] = useState<CallFilter>('all');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ calls: CallLogItem[] }>('/api/calls/history');
      setCalls(res.calls || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load call history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    const remove = addListener((ev) => {
      if (ev.type === 'calls:updated') {
        loadHistory();
      }
    });
    return remove;
  }, [addListener, loadHistory]);

  const filteredCalls = useMemo(() => {
    return calls.filter((c) => {
      if (filter === 'voice') return c.mode === 'voice';
      if (filter === 'video') return c.mode === 'video' || c.mode === 'group_video';
      if (filter === 'missed') return c.status === 'missed' || c.status === 'declined';
      return true;
    });
  }, [calls, filter]);

  const totalTalkSeconds = useMemo(
    () => calls.reduce((acc, c) => acc + (c.durationSec || 0), 0),
    [calls]
  );

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Summary & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'voice', label: 'Voice' },
              { id: 'video', label: 'Video' },
              { id: 'missed', label: 'Missed' },
            ] as { id: CallFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                filter === tab.id
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
          <span>{calls.length} calls</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-red-500" />
            <span>{formatDuration(totalTalkSeconds)} total</span>
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 rounded-xl bg-slate-100 dark:bg-slate-900 animate-pulse"
            />
          ))}
        </div>
      ) : filteredCalls.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center space-y-1.5">
          <Phone className="w-7 h-7 text-slate-400 mx-auto" />
          <div className="text-sm font-semibold">
            {filter === 'missed' ? 'No missed calls' : 'No call history yet'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Voice and video calls you place or receive will appear here with duration and timestamps.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1624] overflow-hidden">
          {filteredCalls.map((call) => {
            const primaryPerson =
              call.conversationType === 'direct'
                ? call.otherParticipants[0] || call.caller
                : call.caller;
            const presence = primaryPerson
              ? getEffectivePresence(
                  primaryPerson.id,
                  primaryPerson.isOnline,
                  primaryPerson.lastSeen,
                  presenceByUserId
                )
              : null;
            const isMissed = call.status === 'missed' || call.status === 'declined';
            const isGroup = call.mode === 'group_video' || call.conversationType !== 'direct';

            const DirectionIcon = isMissed
              ? PhoneMissed
              : call.direction === 'outgoing'
              ? PhoneOutgoing
              : PhoneIncoming;

            const callerSummary =
              call.initiatorId === user?.id
                ? 'You called'
                : `${call.caller.fullName} called`;

            return (
              <div
                key={call.id}
                className="px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-900/50 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar
                    name={isGroup ? call.conversationTitle : primaryPerson.fullName}
                    src={isGroup ? undefined : primaryPerson.avatarUrl}
                    countryCode={primaryPerson?.countryCode}
                    isOnline={!isGroup && Boolean(presence?.isOnline)}
                    showFlag={!isGroup}
                    size={compact ? 'sm' : 'md'}
                  />

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-sm font-semibold truncate ${
                          isMissed ? 'text-red-600 dark:text-red-400' : ''
                        }`}
                      >
                        {call.conversationTitle}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 shrink-0">
                        {call.mode === 'voice' ? (
                          <Phone className="w-2.5 h-2.5 text-teal-500" />
                        ) : call.mode === 'group_video' ? (
                          <Users className="w-2.5 h-2.5 text-red-500" />
                        ) : (
                          <Video className="w-2.5 h-2.5 text-red-500" />
                        )}
                        <span>
                          {call.mode === 'group_video'
                            ? 'Group'
                            : call.mode === 'video'
                            ? 'Video'
                            : 'Voice'}
                        </span>
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 mt-0.5">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          isMissed
                            ? 'text-red-600 dark:text-red-400'
                            : call.direction === 'outgoing'
                            ? 'text-teal-600 dark:text-teal-400'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <DirectionIcon className="w-3 h-3 shrink-0" />
                        <span>
                          {isMissed
                            ? call.status === 'declined'
                              ? 'Declined'
                              : 'Missed'
                            : callerSummary}
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatCallTimestamp(call.startedAt)}</span>
                      {call.durationSec > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num text-slate-700 dark:text-slate-300 font-medium">
                            {formatDuration(call.durationSec)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onOpenConversationById && (
                    <button
                      type="button"
                      onClick={() => onOpenConversationById(call.conversationId)}
                      title="Open conversation"
                      aria-label={`Open chat with ${call.conversationTitle}`}
                      className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {onStartCallByConversationId && (
                    <button
                      type="button"
                      onClick={() => onStartCallByConversationId(call.conversationId, call.mode)}
                      title={`Call back (${call.mode === 'voice' ? 'Voice' : 'Video'})`}
                      aria-label={`Call back ${call.conversationTitle}`}
                      className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 hover:bg-red-600 text-red-600 dark:text-red-400 hover:text-white flex items-center justify-center transition-colors"
                    >
                      {call.mode === 'voice' ? (
                        <Phone className="w-3.5 h-3.5" />
                      ) : (
                        <Video className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
