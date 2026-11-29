import React, { useEffect, useState } from 'react';
import { MessageSquarePlus, Radio, Search, Users, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { Conversation, PublicUser } from '../types/aurix';
import { Avatar } from './Avatar';

interface NewChatModalProps {
  onClose: () => void;
  onConversationCreated: (conv: Conversation) => void;
}

export const NewChatModal: React.FC<NewChatModalProps> = ({
  onClose,
  onConversationCreated,
}) => {
  const [tab, setTab] = useState<'direct' | 'group' | 'community' | 'broadcast'>('direct');
  const [people, setPeople] = useState<PublicUser[]>([]);
  const [q, setQ] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ users: PublicUser[] }>('/api/discovery/worldwide')
      .then((res) => setPeople(res.users))
      .catch(() => {});
  }, []);

  const filtered = people.filter((p) => {
    if (!q.trim()) return true;
    const s = q.toLowerCase();
    return p.fullName.toLowerCase().includes(s) || p.username.toLowerCase().includes(s);
  });

  const handleStartDirect = async (targetUserId: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ conversation: Conversation }>('/api/conversations/direct', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      onConversationCreated(res.conversation);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateGroupOrChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ conversation: Conversation }>('/api/conversations/group', {
        method: 'POST',
        body: JSON.stringify({
          type: tab,
          title: title.trim(),
          description: description.trim(),
          memberIds: selectedIds,
        }),
      });
      onConversationCreated(res.conversation);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[85vh] bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-base font-bold">New Conversation</h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {[
            { id: 'direct', label: 'Direct Chat', icon: MessageSquarePlus },
            { id: 'group', label: 'Group', icon: Users },
            { id: 'community', label: 'Community', icon: Users },
            { id: 'broadcast', label: 'Broadcast', icon: Radio },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  tab === item.id
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mx-4 mt-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
            {error}
          </div>
        )}

        {tab === 'direct' ? (
          <div className="flex-1 flex flex-col min-h-0 p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search people to message..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
              />
            </div>

            <div className="flex-1 overflow-y-auto aurix-scroll space-y-1.5">
              {filtered.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy}
                  onClick={() => handleStartDirect(p.id)}
                  className="w-full p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/70 flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={p.fullName}
                      src={p.avatarUrl}
                      countryCode={p.countryCode}
                      isOnline={p.isOnline}
                      showFlag
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">{p.fullName}</div>
                      <div className="text-xs text-slate-500 truncate">@{p.username}</div>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-red-600 dark:text-red-400">
                    Chat
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreateGroupOrChannel} className="flex-1 flex flex-col min-h-0 p-4 space-y-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                tab === 'group'
                  ? 'Group name...'
                  : tab === 'community'
                  ? 'Community channel name...'
                  : 'Broadcast channel name...'
              }
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description (optional)"
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
            />

            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Select Members ({selectedIds.length} selected)
            </div>
            <div className="flex-1 overflow-y-auto aurix-scroll space-y-1.5 border border-slate-200 dark:border-slate-800 rounded-xl p-2">
              {filtered.map((p) => {
                const checked = selectedIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleMember(p.id)}
                    className={`w-full p-2 rounded-lg flex items-center justify-between text-left ${
                      checked
                        ? 'bg-red-50 dark:bg-red-950/50 border border-red-500/40'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={p.fullName} src={p.avatarUrl} size="xs" />
                      <span className="text-sm truncate">{p.fullName}</span>
                    </div>
                    <span className="text-xs font-semibold text-red-600 dark:text-red-400">
                      {checked ? 'Added' : 'Add'}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={busy || !title.trim()}
              className="w-full h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Creating...' : `Create ${tab.charAt(0).toUpperCase() + tab.slice(1)}`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
