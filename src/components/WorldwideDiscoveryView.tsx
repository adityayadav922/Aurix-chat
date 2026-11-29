import React, { useCallback, useEffect, useState } from 'react';
import { Globe2, Radio, Search, Sparkles, Users } from 'lucide-react';
import { INTEREST_OPTIONS, WORLD_LANGUAGES } from '../data/catalog';
import { CONTINENTS } from '../data/countries';
import { apiFetch } from '../lib/api';
import type { Conversation, PublicUser } from '../types/aurix';
import { UserDiscoveryCard } from './UserDiscoveryCard';

interface WorldwideDiscoveryViewProps {
  onOpenDirectMessage: (userId: string) => void;
  onOpenConversation: (conversation: Conversation) => void;
  onInspectProfile: (person: PublicUser) => void;
}

interface WorldwideResponse {
  users: PublicUser[];
  onlineFriends: PublicUser[];
  recentlyActive: PublicUser[];
  suggestedFriends: PublicUser[];
  newPeople: PublicUser[];
  internationalFriends: PublicUser[];
  communities: Conversation[];
}

export const WorldwideDiscoveryView: React.FC<WorldwideDiscoveryViewProps> = ({
  onOpenDirectMessage,
  onOpenConversation,
  onInspectProfile,
}) => {
  const [q, setQ] = useState('');
  const [continent, setContinent] = useState('all');
  const [language, setLanguage] = useState('all');
  const [interest, setInterest] = useState('all');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'explore' | 'friends' | 'suggested' | 'international' | 'communities'
  >('explore');

  const [data, setData] = useState<WorldwideResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        q,
        continent,
        language,
        interest,
        onlineOnly: String(onlineOnly),
      });
      const res = await apiFetch<WorldwideResponse>(`/api/discovery/worldwide?${params}`);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [q, continent, language, interest, onlineOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const joinCommunity = async (conv: Conversation) => {
    try {
      const res = await apiFetch<{ conversation: Conversation }>(
        `/api/conversations/${conv.id}/join`,
        { method: 'POST' }
      );
      onOpenConversation(res.conversation);
    } catch {
      // Handled gracefully
    }
  };

  const displayedUsers: PublicUser[] = !data
    ? []
    : activeTab === 'friends'
    ? data.onlineFriends
    : activeTab === 'suggested'
    ? data.suggestedFriends
    : activeTab === 'international'
    ? data.internationalFriends
    : data.users;

  return (
    <div className="flex-1 overflow-y-auto aurix-scroll p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Globe2 className="w-6 h-6 text-red-600 dark:text-red-400" />
            <span>Worldwide Discovery</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Find language-learning partners, shared-interest peers, online friends, and global communities across all continents.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
          {[
            { id: 'explore', label: 'All People' },
            { id: 'friends', label: `Online Friends (${data?.onlineFriends.length || 0})` },
            { id: 'suggested', label: 'Suggested' },
            { id: 'international', label: 'International' },
            { id: 'communities', label: 'Communities & Channels' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Filter Bar */}
      {activeTab !== 'communities' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search people by name, bio, or interest..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
            />
          </div>

          <select
            value={continent}
            onChange={(e) => setContinent(e.target.value)}
            className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium"
          >
            <option value="all">All Continents</option>
            {CONTINENTS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium"
          >
            <option value="all">Any Language Partner</option>
            {WORLD_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name} ({l.nativeName})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-2">
            <select
              value={interest}
              onChange={(e) => setInterest(e.target.value)}
              className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium"
            >
              <option value="all">All Interests</option>
              {INTEREST_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setOnlineOnly((v) => !v)}
              className={`h-10 px-3 rounded-xl border text-xs font-medium whitespace-nowrap transition-colors ${
                onlineOnly
                  ? 'border-teal-500 bg-teal-500/10 text-teal-600 dark:text-teal-400'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
              }`}
            >
              Online
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse"
            />
          ))}
        </div>
      ) : activeTab === 'communities' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(data?.communities || []).map((comm) => (
            <div
              key={comm.id}
              className="p-5 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1.5">
                    {comm.type === 'broadcast' ? (
                      <Radio className="w-3.5 h-3.5" />
                    ) : (
                      <Users className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {comm.type === 'broadcast' ? 'Broadcast Channel' : 'Community Channel'}
                    </span>
                  </span>
                  <span className="text-xs font-mono-num text-slate-500">
                    {comm.members.length} members
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold">{comm.title}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {comm.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => joinCommunity(comm)}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold self-start"
              >
                Open Channel
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {displayedUsers.map((person) => (
              <UserDiscoveryCard
                key={person.id}
                person={person}
                onMessage={onOpenDirectMessage}
                onInspectProfile={onInspectProfile}
              />
            ))}
          </div>

          {activeTab === 'explore' && data && (
            <>
              {data.recentlyActive.length > 0 && (
                <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h2 className="font-display text-base font-bold">Recently Active Users</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {data.recentlyActive.slice(0, 3).map((person) => (
                      <UserDiscoveryCard
                        key={`rec_${person.id}`}
                        person={person}
                        onMessage={onOpenDirectMessage}
                        onInspectProfile={onInspectProfile}
                      />
                    ))}
                  </div>
                </section>
              )}

              {data.newPeople.length > 0 && (
                <section className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <h2 className="font-display text-base font-bold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-red-500" />
                    <span>New People on AURIX</span>
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {data.newPeople.slice(0, 3).map((person) => (
                      <UserDiscoveryCard
                        key={`new_${person.id}`}
                        person={person}
                        onMessage={onOpenDirectMessage}
                        onInspectProfile={onInspectProfile}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
