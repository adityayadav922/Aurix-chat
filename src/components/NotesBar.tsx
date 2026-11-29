import React, { useState } from 'react';
import { Music, Plus, Send, Trash2, X } from 'lucide-react';
import { NOTE_MUSIC_TRACKS } from '../data/catalog';
import { getCountry } from '../data/countries';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { NoteAudience, NoteItem } from '../types/aurix';
import { Avatar } from './Avatar';

interface NotesBarProps {
  notes: NoteItem[];
  onRefreshNotes: () => void;
  onOpenDirectChat: (conversationId: string) => void;
}

const NOTE_EMOJIS = ['✨', '🎧', '☕', '🌍', '🎸', '📸', '🚀', '💬', '📚', '🏃'];

export const NotesBar: React.FC<NotesBarProps> = ({
  notes,
  onRefreshNotes,
  onOpenDirectChat,
}) => {
  const { user } = useAuth();
  const [composerOpen, setComposerOpen] = useState(false);
  const [activeNote, setActiveNote] = useState<NoteItem | null>(null);

  const [text, setText] = useState('');
  const [emoji, setEmoji] = useState('✨');
  const [selectedTrackId, setSelectedTrackId] = useState('');
  const [audience, setAudience] = useState<NoteAudience>('worldwide');
  const [replyText, setReplyText] = useState('');
  const [busy, setBusy] = useState(false);

  const myNote = notes.find((n) => n.userId === user?.id);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      const track = NOTE_MUSIC_TRACKS.find((t) => t.id === selectedTrackId);
      await apiFetch('/api/notes', {
        method: 'POST',
        body: JSON.stringify({
          text: text.trim(),
          emoji,
          musicTitle: track?.title,
          musicArtist: track?.artist,
          audience,
        }),
      });
      setComposerOpen(false);
      setText('');
      onRefreshNotes();
    } catch {
      // Handled gracefully
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    try {
      await apiFetch(`/api/notes/${id}`, { method: 'DELETE' });
      setActiveNote(null);
      onRefreshNotes();
    } catch {
      // Handled gracefully
    }
  };

  const handleReplyNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNote || !replyText.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ conversationId: string }>(
        `/api/notes/${activeNote.id}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({ text: replyText.trim() }),
        }
      );
      setReplyText('');
      setActiveNote(null);
      onOpenDirectChat(res.conversationId);
    } catch {
      // Handled gracefully
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="border-b border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#090E17] px-3 sm:px-5 py-2.5">
        <div className="flex items-center gap-3 overflow-x-auto no-scrollbar">
          {/* Your Note Button */}
          <button
            type="button"
            onClick={() => {
              if (myNote) {
                setText(myNote.text);
                setEmoji(myNote.emoji || '✨');
                setAudience(myNote.audience);
              }
              setComposerOpen(true);
            }}
            className="flex flex-col items-center shrink-0 w-[86px] group text-center"
          >
            <div className="relative mb-1">
              <div className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] leading-tight text-slate-700 dark:text-slate-200 max-w-[84px] truncate shadow-xs">
                {myNote ? `${myNote.emoji} ${myNote.text}` : 'Share a note...'}
              </div>
            </div>
            <div className="relative">
              <Avatar
                name={user?.fullName || 'You'}
                src={user?.avatarUrl}
                size="sm"
                isOnline
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#090E17]">
                <Plus className="w-2.5 h-2.5" />
              </span>
            </div>
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 mt-1 truncate w-full">
              Your Note
            </span>
          </button>

          {/* Other Active Notes */}
          {notes
            .filter((n) => n.userId !== user?.id)
            .map((note) => {
              const c = getCountry(note.user.countryCode);
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => setActiveNote(note)}
                  className="flex flex-col items-center shrink-0 w-[92px] group text-center"
                >
                  <div className="mb-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700/80 text-[11px] leading-tight text-slate-800 dark:text-slate-100 max-w-[90px] shadow-xs group-hover:border-red-500/60 transition-colors">
                    <div className="truncate">
                      {note.emoji} {note.text}
                    </div>
                    {note.musicTitle && (
                      <div className="flex items-center justify-center gap-1 text-[10px] text-red-600 dark:text-red-400 truncate mt-0.5">
                        <Music className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{note.musicTitle}</span>
                      </div>
                    )}
                  </div>
                  <Avatar
                    name={note.user.fullName}
                    src={note.user.avatarUrl}
                    countryCode={note.user.countryCode}
                    isOnline={note.user.isOnline}
                    showFlag
                    size="sm"
                  />
                  <span className="text-[11px] text-slate-600 dark:text-slate-300 mt-1 truncate w-full">
                    {c ? `${c.flag} ` : ''}
                    {(note.user?.fullName || note.user?.username || 'User').split(' ')[0]}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Publish Note Composer Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Publish a 24-Hour Note</h3>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublish} className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                  <span>Short status (max 80 characters)</span>
                  <span className="font-mono-num">{text.length}/80</span>
                </div>
                <textarea
                  rows={2}
                  maxLength={80}
                  required
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Share what you're up to, listening to, or learning..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              <div>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                  Mood Emoji
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {NOTE_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEmoji(em)}
                      className={`w-9 h-9 rounded-xl text-base flex items-center justify-center border transition-colors ${
                        emoji === em
                          ? 'border-red-600 bg-red-50 dark:bg-red-950/40'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Optional Music Track
                  </span>
                  <select
                    value={selectedTrackId}
                    onChange={(e) => setSelectedTrackId(e.target.value)}
                    className="mt-1 w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <option value="">No music attached</option>
                    {NOTE_MUSIC_TRACKS.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.artist}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Audience Control
                  </span>
                  <select
                    value={audience}
                    onChange={(e) => setAudience(e.target.value as NoteAudience)}
                    className="mt-1 w-full h-10 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                  >
                    <option value="worldwide">Worldwide</option>
                    <option value="country">Selected Country Only</option>
                    <option value="friends">Friends Only</option>
                    <option value="followers">Followers</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                {myNote ? (
                  <button
                    type="button"
                    onClick={() => {
                      handleDeleteNote(myNote.id);
                      setComposerOpen(false);
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-medium text-red-600 hover:bg-red-500/10 flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Note
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                >
                  {busy ? 'Sharing...' : 'Share Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View & Quick Reply Note Modal */}
      {activeNote && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Avatar
                  name={activeNote.user.fullName}
                  src={activeNote.user.avatarUrl}
                  countryCode={activeNote.user.countryCode}
                  isOnline={activeNote.user.isOnline}
                  showFlag
                  size="sm"
                />
                <div>
                  <div className="text-sm font-semibold">{activeNote.user.fullName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    @{activeNote.user.username} · {activeNote.audience}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNote(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-base font-medium">
                {activeNote.emoji} {activeNote.text}
              </p>
              {activeNote.musicTitle && (
                <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
                  <Music className="w-4 h-4 shrink-0" />
                  <span>
                    {activeNote.musicTitle} · {activeNote.musicArtist}
                  </span>
                </div>
              )}
            </div>

            <form onSubmit={handleReplyNote} className="flex items-center gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={`Reply to ${activeNote.user.fullName.split(' ')[0]}...`}
                className="flex-1 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
              />
              <button
                type="submit"
                disabled={busy || !replyText.trim()}
                className="w-10 h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
