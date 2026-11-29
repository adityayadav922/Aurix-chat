import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Globe2,
  MessageSquare,
  Radio,
  Search,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { ALL_COUNTRIES, COUNTRY_BY_CODE, getCountry } from '../data/countries';
import { apiFetch } from '../lib/api';
import { getEffectivePresence } from '../lib/presence';
import type { Conversation, CountryInfo, PublicUser } from '../types/aurix';
import { Avatar } from './Avatar';

interface GlobalHeaderSearchProps {
  conversations: Conversation[];
  onlineCounts: Record<string, number>;
  recentCountries: string[];
  onSelectCountry: (code: string) => void;
  onSelectConversation: (conversation: Conversation) => void;
  onOpenDirectMessage: (userId: string) => void;
  onInspectProfile: (person: PublicUser) => void;
}

type SearchResultItem =
  | { kind: 'country'; country: CountryInfo & { onlineCount: number } }
  | { kind: 'conversation'; conversation: Conversation }
  | { kind: 'user'; user: PublicUser };

export const GlobalHeaderSearch: React.FC<GlobalHeaderSearchProps> = ({
  conversations,
  onlineCounts,
  recentCountries,
  onSelectCountry,
  onSelectConversation,
  onOpenDirectMessage,
  onInspectProfile,
}) => {
  const { presenceByUserId } = useSocket();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [remoteUsers, setRemoteUsers] = useState<PublicUser[]>([]);
  const [remoteConversations, setRemoteConversations] = useState<Conversation[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  // Cmd+K / Ctrl+K shortcut to open global search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth < 640) {
          setMobileOpen(true);
          window.setTimeout(() => mobileInputRef.current?.focus(), 30);
        } else {
          setOpen(true);
          desktopInputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close desktop dropdown on outside click
  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    return () => document.removeEventListener('mousedown', onMouseDown);
  }, []);

  // Debounced server search for users + non-joined public channels
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setRemoteUsers([]);
      setRemoteConversations([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = window.setTimeout(() => {
      apiFetch<{
        users: PublicUser[];
        conversations: Conversation[];
      }>(`/api/search?q=${encodeURIComponent(trimmed)}`)
        .then((res) => {
          if (cancelled) return;
          setRemoteUsers(res.users || []);
          setRemoteConversations(res.conversations || []);
        })
        .catch(() => {
          if (!cancelled) {
            setRemoteUsers([]);
            setRemoteConversations([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 160);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const trimmedQuery = query.trim().toLowerCase();

  const matchedCountries = useMemo(() => {
    if (!trimmedQuery) {
      return recentCountries
        .slice(0, 4)
        .map((code) => COUNTRY_BY_CODE[code])
        .filter(Boolean)
        .map((c) => ({ ...c, onlineCount: onlineCounts[c.code] || 0 }));
    }

    return ALL_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(trimmedQuery) ||
        c.code.toLowerCase().includes(trimmedQuery) ||
        c.continent.toLowerCase().includes(trimmedQuery) ||
        c.primaryLanguage.toLowerCase().includes(trimmedQuery)
    )
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(trimmedQuery) ? 1 : 0;
        const bStarts = b.name.toLowerCase().startsWith(trimmedQuery) ? 1 : 0;
        if (bStarts !== aStarts) return bStarts - aStarts;
        return (onlineCounts[b.code] || 0) - (onlineCounts[a.code] || 0);
      })
      .slice(0, 5)
      .map((c) => ({ ...c, onlineCount: onlineCounts[c.code] || 0 }));
  }, [trimmedQuery, recentCountries, onlineCounts]);

  const matchedConversations = useMemo(() => {
    if (!trimmedQuery) {
      return conversations.slice(0, 4);
    }
    const merged = new Map<string, Conversation>();
    for (const c of conversations) {
      const hit =
        c.title.toLowerCase().includes(trimmedQuery) ||
        (c.description || '').toLowerCase().includes(trimmedQuery) ||
        (c.lastMessage?.content || '').toLowerCase().includes(trimmedQuery) ||
        c.members.some(
          (m) =>
            m.user.fullName.toLowerCase().includes(trimmedQuery) ||
            m.user.username.toLowerCase().includes(trimmedQuery)
        );
      if (hit) merged.set(c.id, c);
    }
    for (const c of remoteConversations) {
      if (!merged.has(c.id)) merged.set(c.id, c);
    }
    return Array.from(merged.values()).slice(0, 5);
  }, [trimmedQuery, conversations, remoteConversations]);

  const matchedUsers = useMemo(() => {
    if (!trimmedQuery) return [];
    return remoteUsers.slice(0, 6);
  }, [trimmedQuery, remoteUsers]);

  const flatItems: SearchResultItem[] = useMemo(() => {
    const items: SearchResultItem[] = [];
    for (const c of matchedConversations) {
      items.push({ kind: 'conversation', conversation: c });
    }
    for (const country of matchedCountries) {
      items.push({ kind: 'country', country });
    }
    for (const user of matchedUsers) {
      items.push({ kind: 'user', user });
    }
    return items;
  }, [matchedConversations, matchedCountries, matchedUsers]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, flatItems.length]);

  const closeAll = () => {
    setOpen(false);
    setMobileOpen(false);
  };

  const activateItem = async (item: SearchResultItem) => {
    closeAll();
    setQuery('');
    if (item.kind === 'country') {
      onSelectCountry(item.country.code);
    } else if (item.kind === 'conversation') {
      const conv = item.conversation;
      if (
        ['community', 'broadcast', 'country'].includes(conv.type) &&
        !conversations.some((c) => c.id === conv.id)
      ) {
        try {
          const joined = await apiFetch<{ conversation: Conversation }>(
            `/api/conversations/${conv.id}/join`,
            { method: 'POST' }
          );
          onSelectConversation(joined.conversation);
          return;
        } catch {
          // Fall through to open
        }
      }
      onSelectConversation(conv);
    } else if (item.kind === 'user') {
      onOpenDirectMessage(item.user.id);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeAll();
      desktopInputRef.current?.blur();
      return;
    }
    if (flatItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatItems[activeIndex];
      if (target) activateItem(target);
    }
  };

  const renderResults = () => {
    let cursor = 0;
    const hasAny =
      matchedConversations.length > 0 ||
      matchedCountries.length > 0 ||
      matchedUsers.length > 0;

    return (
      <div className="max-h-[70vh] overflow-y-auto aurix-scroll divide-y divide-slate-100 dark:divide-slate-800/80">
        {!hasAny && !loading && (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No conversations, countries, or people matched &ldquo;{query.trim()}&rdquo;.
          </div>
        )}

        {matchedConversations.length > 0 && (
          <div className="p-2">
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {trimmedQuery ? 'Conversations' : 'Recent Chats'}
            </div>
            {matchedConversations.map((conv) => {
              const idx = cursor++;
              const active = idx === activeIndex;
              const c = getCountry(conv.countryCode);
              return (
                <button
                  key={conv.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => activateItem({ kind: 'conversation', conversation: conv })}
                  className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors ${
                    active
                      ? 'bg-red-50 dark:bg-red-950/35 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {conv.type === 'country' && c ? (
                      <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-lg shrink-0">
                        {c.flag}
                      </div>
                    ) : (
                      <Avatar
                        name={conv.title}
                        src={conv.avatarUrl}
                        countryCode={conv.countryCode}
                        size="xs"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold truncate">{conv.title}</span>
                        {conv.type === 'broadcast' && (
                          <Radio className="w-3 h-3 text-red-500 shrink-0" />
                        )}
                        {conv.type === 'community' && (
                          <Globe2 className="w-3 h-3 text-teal-500 shrink-0" />
                        )}
                        {conv.type === 'group' && (
                          <Users className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {conv.lastMessage?.content || conv.description || `${conv.type} chat`}
                      </div>
                    </div>
                  </div>
                  {conv.unreadCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center shrink-0">
                      {conv.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {matchedCountries.length > 0 && (
          <div className="p-2">
            <div className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {trimmedQuery ? 'Countries' : 'Recent Countries'}
            </div>
            {matchedCountries.map((country) => {
              const idx = cursor++;
              const active = idx === activeIndex;
              return (
                <button
                  key={country.code}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => activateItem({ kind: 'country', country })}
                  className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors ${
                    active
                      ? 'bg-red-50 dark:bg-red-950/35 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-lg shrink-0">
                      {country.flag}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{country.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {country.continent} · {country.primaryLanguage}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono-num text-teal-600 dark:text-teal-400 shrink-0">
                    {country.onlineCount} online
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {(matchedUsers.length > 0 || (trimmedQuery && loading)) && (
          <div className="p-2">
            <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              <span>People</span>
              {loading && <span className="normal-case font-normal">Searching...</span>}
            </div>
            {matchedUsers.map((person) => {
              const idx = cursor++;
              const active = idx === activeIndex;
              const c = getCountry(person.countryCode);
              const presence = getEffectivePresence(
                person.id,
                person.isOnline,
                person.lastSeen,
                presenceByUserId
              );
              return (
                <div
                  key={person.id}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                    active
                      ? 'bg-red-50 dark:bg-red-950/35 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      closeAll();
                      setQuery('');
                      onInspectProfile(person);
                    }}
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                  >
                    <Avatar
                      name={person.fullName}
                      src={person.avatarUrl}
                      countryCode={person.countryCode}
                      isOnline={presence.isOnline}
                      showFlag
                      size="xs"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate flex items-center gap-1">
                        <span>{person.fullName}</span>
                        {person.verified && (
                          <UserCheck className="w-3 h-3 text-red-500 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        @{person.username}
                        {c ? ` · ${c.flag} ${c.name}` : ''}
                        {presence.isOnline ? ' · Online' : ''}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => activateItem({ kind: 'user', user: person })}
                    title={`Message ${person.fullName}`}
                    className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold flex items-center gap-1 shrink-0"
                  >
                    <MessageSquare className="w-3 h-3" />
                    <span>Chat</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop / Tablet Inline Header Search Bar */}
      <div ref={containerRef} className="hidden sm:block relative flex-1 max-w-xs lg:max-w-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={desktopInputRef}
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search chats, countries, people..."
            aria-label="Global search for conversations, countries, or users"
            className="w-full h-9 pl-9 pr-14 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-xs sm:text-sm focus:bg-white dark:focus:bg-[#0F1624] focus:outline-none focus:border-red-600 focus:ring-2 focus:ring-red-600/20 transition-colors"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                desktopInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-mono-num text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
              ⌘K
            </kbd>
          )}
        </div>

        {open && (
          <div className="absolute right-0 w-[340px] lg:w-[400px] max-w-[calc(100vw-2rem)] mt-2 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden z-50">
            {renderResults()}
          </div>
        )}
      </div>

      {/* Mobile Compact Header Trigger + Overlay */}
      <button
        type="button"
        onClick={() => {
          setMobileOpen(true);
          window.setTimeout(() => mobileInputRef.current?.focus(), 30);
        }}
        title="Search chats, countries, or people"
        aria-label="Global search"
        className="sm:hidden w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
      >
        <Search className="w-4 h-4" />
      </button>

      {mobileOpen && (
        <div className="sm:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start justify-center p-3 pt-16">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <Search className="w-4 h-4 text-red-500 shrink-0" />
              <input
                ref={mobileInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search chats, countries, people..."
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={closeAll}
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderResults()}
          </div>
        </div>
      )}
    </>
  );
};
