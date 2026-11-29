import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCheck,
  Edit3,
  FileText,
  Flag,
  Forward,
  Languages,
  MoreHorizontal,
  Pause,
  Pin,
  Play,
  Reply,
  SmilePlus,
  Trash2,
} from 'lucide-react';
import { WORLD_LANGUAGES } from '../data/catalog';
import { getCountry } from '../data/countries';
import { apiFetch } from '../lib/api';
import type { Message } from '../types/aurix';
import { Avatar } from './Avatar';
import { ReactionPicker } from './ReactionPicker';

interface MessageBubbleProps {
  message: Message;
  isOwn: boolean;
  currentUserId?: string;
  preferredLanguage: string;
  autoTranslate: boolean;
  onReply: (msg: Message) => void;
  onForward: (msg: Message) => void;
  onEdit: (msg: Message) => void;
  onDelete: (msg: Message, forEveryone: boolean) => void;
  onTogglePin: (msg: Message) => void;
  onReact: (msgId: string, emoji: string) => void;
  onReport: (msg: Message) => void;
  onJumpToMessage?: (msgId: string) => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isOwn,
  currentUserId,
  preferredLanguage,
  autoTranslate,
  onReply,
  onForward,
  onEdit,
  onDelete,
  onTogglePin,
  onReact,
  onReport,
  onJumpToMessage,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const userSelectedEmojis = currentUserId
    ? message.reactions.filter((r) => r.userIds.includes(currentUserId)).map((r) => r.emoji)
    : [];
  const [translating, setTranslating] = useState(false);
  const [translation, setTranslation] = useState<{
    translatedText: string;
    detectedLanguage?: string;
  } | null>(message.translation || null);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [playingAudio, setPlayingAudio] = useState(false);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  const targetLangName =
    WORLD_LANGUAGES.find((l) => l.code === preferredLanguage)?.name || 'English';

  const runTranslate = async () => {
    if (!message.content || message.deletedForEveryone) return;
    setTranslating(true);
    setTranslateError(null);
    try {
      const res = await apiFetch<{ translatedText: string; detectedLanguage: string }>(
        '/api/translate',
        {
          method: 'POST',
          body: JSON.stringify({
            text: message.content,
            targetLanguage: targetLangName,
            messageId: message.id,
          }),
        }
      );
      setTranslation(res);
    } catch (err: any) {
      setTranslateError(err.message || 'Translation unavailable');
    } finally {
      setTranslating(false);
    }
  };

  useEffect(() => {
    if (
      autoTranslate &&
      !isOwn &&
      message.type === 'text' &&
      !message.deletedForEveryone &&
      !translation &&
      message.content.trim().length > 0
    ) {
      runTranslate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoTranslate, message.id]);

  const senderCountry = getCountry(message.sender?.countryCode);
  const timeLabel = new Date(message.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (message.type === 'call_event') {
    return (
      <div className="flex justify-center my-2">
        <div className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 font-medium">
          {message.content} · <span className="font-mono-num">{timeLabel}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      id={`msg-${message.id}`}
      className={`group w-full min-w-0 flex items-end gap-2 sm:gap-2.5 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}
    >
      {!isOwn && (
        <Avatar
          name={message.sender?.fullName || 'User'}
          src={message.sender?.avatarUrl}
          countryCode={message.sender?.countryCode}
          size="xs"
          showFlag
        />
      )}

      <div className={`min-w-0 max-w-[85%] sm:max-w-[70%] flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
        {!isOwn && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1 px-1 flex items-center gap-1.5 max-w-full">
            <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
              {message.sender?.fullName || 'User'}
            </span>
            {senderCountry && <span className="shrink-0">{senderCountry.flag}</span>}
          </div>
        )}

        <div className="relative flex items-center gap-1 sm:gap-1.5 max-w-full min-w-0">
          {/* Action toolbar on hover / active (visible on touch screens) */}
          <div
            className={`shrink-0 transition-opacity flex items-center gap-0.5 ${
              pickerOpen || menuOpen
                ? 'opacity-100'
                : 'opacity-75 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100'
            } ${isOwn ? 'order-first' : 'order-last'}`}
          >
            {!message.deletedForEveryone && (
              <button
                type="button"
                data-reaction-trigger={message.id}
                onClick={() => {
                  setMenuOpen(false);
                  setPickerOpen((v) => !v);
                }}
                title="Add reaction"
                aria-label="Add emoji reaction"
                aria-expanded={pickerOpen}
                className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                  pickerOpen
                    ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400'
                    : 'hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500'
                }`}
              >
                <SmilePlus className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onReply(message)}
              title="Reply"
              className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
            >
              <Reply className="w-3.5 h-3.5" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                title="More actions"
                className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>

              {menuOpen && (
                <div
                  onMouseLeave={() => setMenuOpen(false)}
                  className={`absolute bottom-8 z-30 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1 text-xs ${
                    isOwn ? 'right-0' : 'left-0'
                  }`}
                >
                  {!message.deletedForEveryone && (
                    <button
                      type="button"
                      data-reaction-trigger={message.id}
                      onClick={() => {
                        setMenuOpen(false);
                        setPickerOpen(true);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                    >
                      <SmilePlus className="w-3.5 h-3.5 text-red-500" />
                      <span>Add Reaction</span>
                    </button>
                  )}
                  {message.type === 'text' && !message.deletedForEveryone && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        runTranslate();
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                    >
                      <Languages className="w-3.5 h-3.5 text-red-500" />
                      <span>Translate to {targetLangName}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onForward(message);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <Forward className="w-3.5 h-3.5" />
                    <span>Forward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onTogglePin(message);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                  >
                    <Pin className="w-3.5 h-3.5" />
                    <span>{message.pinned ? 'Unpin Message' : 'Pin Message'}</span>
                  </button>
                  {isOwn && message.type === 'text' && !message.deletedForEveryone && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onEdit(message);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Message</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onDelete(message, false);
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-red-600 dark:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete for Me</span>
                  </button>
                  {isOwn && !message.deletedForEveryone && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onDelete(message, true);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete for Everyone</span>
                    </button>
                  )}
                  {!isOwn && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onReport(message);
                      }}
                      className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-amber-600 dark:text-amber-400"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Report Message</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Dedicated Reaction Picker Component */}
          {!message.deletedForEveryone && (
            <ReactionPicker
              open={pickerOpen}
              align={isOwn ? 'right' : 'left'}
              selectedEmojis={userSelectedEmojis}
              triggerId={message.id}
              onSelect={(em) => onReact(message.id, em)}
              onClose={() => setPickerOpen(false)}
            />
          )}

          {/* Bubble Content */}
          <div
            className={`min-w-0 max-w-full overflow-hidden rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
              message.type === 'sticker'
                ? 'bg-transparent px-1 py-1'
                : isOwn
                ? 'bg-red-600 text-white rounded-br-md'
                : 'bg-white dark:bg-[#131C2E] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-bl-md'
            }`}
          >
            {message.forwardedFromId && (
              <div
                className={`text-[11px] mb-1 flex items-center gap-1 ${
                  isOwn ? 'text-red-100' : 'text-slate-400'
                }`}
              >
                <Forward className="w-3 h-3" />
                <span>Forwarded</span>
              </div>
            )}

            {message.pinned && (
              <div
                className={`text-[11px] mb-1 flex items-center gap-1 ${
                  isOwn ? 'text-red-100' : 'text-amber-500'
                }`}
              >
                <Pin className="w-3 h-3" />
                <span>Pinned</span>
              </div>
            )}

            {message.replyTo && (
              <button
                type="button"
                onClick={() => onJumpToMessage?.(message.replyTo!.id)}
                className={`w-full min-w-0 max-w-full text-left mb-2 px-2.5 py-1.5 rounded-lg text-xs block ${
                  isOwn
                    ? 'bg-red-700/70 text-red-50'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="font-semibold truncate">{message.replyTo.senderName}</div>
                <div className="truncate opacity-85">{message.replyTo.content || message.replyTo.type}</div>
              </button>
            )}

            {message.deletedForEveryone ? (
              <p className="italic opacity-75 text-xs">This message was deleted</p>
            ) : message.type === 'sticker' ? (
              <div className="text-center">
                <div className="text-5xl leading-none">{message.content}</div>
                {message.mediaName && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {message.mediaName}
                  </div>
                )}
              </div>
            ) : message.type === 'image' && message.mediaUrl ? (
              <div className="space-y-1.5 max-w-full">
                <img
                  src={message.mediaUrl}
                  alt={message.mediaName || 'Shared image'}
                  referrerPolicy="no-referrer"
                  className="w-full max-w-[260px] sm:max-w-[280px] max-h-[260px] rounded-xl object-cover"
                />
                {message.content && (
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {message.content}
                  </p>
                )}
              </div>
            ) : message.type === 'video' && message.mediaUrl ? (
              <div className="space-y-1.5 max-w-full">
                <video
                  src={message.mediaUrl}
                  controls
                  className="w-full max-w-[260px] sm:max-w-[300px] max-h-[240px] rounded-xl bg-black"
                />
                {message.content && (
                  <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                    {message.content}
                  </p>
                )}
              </div>
            ) : message.type === 'voice' && message.mediaUrl ? (
              <div className="flex items-center gap-2.5 min-w-[160px] sm:min-w-[200px] max-w-full">
                <button
                  type="button"
                  onClick={() => {
                    if (!audioRef.current) return;
                    if (playingAudio) {
                      audioRef.current.pause();
                      setPlayingAudio(false);
                    } else {
                      audioRef.current.play();
                      setPlayingAudio(true);
                    }
                  }}
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    isOwn ? 'bg-white/20 text-white' : 'bg-red-600 text-white'
                  }`}
                >
                  {playingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <div className="flex-1">
                  <div className="flex items-center gap-0.5 h-5">
                    {[4, 8, 12, 7, 14, 10, 6, 13, 9, 5, 11, 8, 6, 10].map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${h}px` }}
                        className={`w-1 rounded-full ${
                          isOwn ? 'bg-white/75' : 'bg-red-500/75'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="text-[11px] font-mono-num opacity-80">
                    Voice note · {message.durationSec || 5}s
                  </div>
                </div>
                <audio
                  ref={audioRef}
                  src={message.mediaUrl}
                  onEnded={() => setPlayingAudio(false)}
                  className="hidden"
                />
              </div>
            ) : message.type === 'document' && message.mediaUrl ? (
              <a
                href={message.mediaUrl}
                download={message.mediaName || 'document'}
                className={`flex items-center gap-2.5 p-2 rounded-xl border min-w-0 max-w-full ${
                  isOwn
                    ? 'border-white/20 bg-white/10 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60'
                }`}
              >
                <FileText className="w-5 h-5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">
                    {message.mediaName || 'Attachment'}
                  </div>
                  {message.mediaSize && (
                    <div className="text-[10px] opacity-75 font-mono-num">
                      {(message.mediaSize / 1024).toFixed(1)} KB
                    </div>
                  )}
                </div>
              </a>
            ) : (
              <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                {message.content}
              </p>
            )}

            {/* Inline Translation Block */}
            {translation && (
              <div
                className={`mt-2 pt-2 border-t text-xs ${
                  isOwn
                    ? 'border-white/20 text-red-50'
                    : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300'
                }`}
              >
                <div className="flex items-center gap-1 text-[10px] opacity-75 mb-0.5">
                  <Languages className="w-3 h-3" />
                  <span>
                    Translated ({translation.detectedLanguage || 'Auto'} → {targetLangName})
                  </span>
                </div>
                <p className="font-medium">{translation.translatedText}</p>
              </div>
            )}

            {translateError && (
              <div className="mt-1.5 text-[11px] text-amber-300 dark:text-amber-400">
                {translateError}
              </div>
            )}

            {/* Quick Translate Button for non-own text messages */}
            {!isOwn &&
              message.type === 'text' &&
              !message.deletedForEveryone &&
              !translation && (
                <button
                  type="button"
                  onClick={runTranslate}
                  disabled={translating}
                  className="mt-1.5 text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
                >
                  <Languages className="w-3 h-3" />
                  <span>{translating ? 'Translating...' : `Translate to ${targetLangName}`}</span>
                </button>
              )}

            {/* Timestamp & Read/Edit status */}
            <div
              className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] ${
                isOwn ? 'text-red-100/80' : 'text-slate-400'
              }`}
            >
              {message.editedAt && <span>edited</span>}
              <span className="font-mono-num">{timeLabel}</span>
              {isOwn && !message.deletedForEveryone && (
                message.isRead || (message.readBy && message.readBy.length > 0) ? (
                  <span
                    title={
                      message.readBy && message.readBy.length > 1
                        ? `Read by ${message.readBy.length}`
                        : 'Read'
                    }
                    className="inline-flex items-center text-teal-200"
                  >
                    <CheckCheck className="w-3.5 h-3.5" aria-label="Read" />
                  </span>
                ) : (
                  <span title="Sent" className="inline-flex items-center opacity-80">
                    <Check className="w-3.5 h-3.5" aria-label="Sent" />
                  </span>
                )
              )}
            </div>
          </div>
        </div>

        {/* Reactions Row */}
        {!message.deletedForEveryone && message.reactions.length > 0 && (
          <div className="flex items-center gap-1 mt-1 px-1 flex-wrap">
            {message.reactions.map((r) => {
              const reactedByMe = Boolean(currentUserId && r.userIds.includes(currentUserId));
              return (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => onReact(message.id, r.emoji)}
                  aria-pressed={reactedByMe}
                  title={reactedByMe ? `Remove ${r.emoji} reaction` : `Add ${r.emoji} reaction`}
                  className={`px-2 py-0.5 rounded-lg border text-xs flex items-center gap-1 transition-colors ${
                    reactedByMe
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-500/70 text-red-700 dark:text-red-300 font-semibold'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-red-500'
                  }`}
                >
                  <span>{r.emoji}</span>
                  <span className="font-mono-num text-[11px]">
                    {r.userIds.length}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              data-reaction-trigger={message.id}
              onClick={() => setPickerOpen((v) => !v)}
              title="Add another reaction"
              aria-label="Add another reaction"
              className="w-6 h-6 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 dark:hover:text-red-400 hover:border-red-500 flex items-center justify-center transition-colors"
            >
              <SmilePlus className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
