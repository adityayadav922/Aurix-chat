import React, { useEffect, useState } from 'react';
import { ArrowLeft, Globe2, MessageCircle, Users } from 'lucide-react';
import { getCountry } from '../data/countries';
import { apiFetch } from '../lib/api';
import type { Conversation, PublicUser } from '../types/aurix';
import { UserDiscoveryCard } from './UserDiscoveryCard';

interface CountryDiscoveryViewProps {
  countryCode: string;
  liveOnlineCount: number;
  onBack: () => void;
  onOpenDirectMessage: (userId: string) => void;
  onOpenCountryRoom: (conversation: Conversation) => void;
  onInspectProfile: (person: PublicUser) => void;
}

export const CountryDiscoveryView: React.FC<CountryDiscoveryViewProps> = ({
  countryCode,
  liveOnlineCount,
  onBack,
  onOpenDirectMessage,
  onOpenCountryRoom,
  onInspectProfile,
}) => {
  const country = getCountry(countryCode);
  const [people, setPeople] = useState<PublicUser[]>([]);
  const [room, setRoom] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([
      apiFetch<{ country: any; room: Conversation }>(`/api/countries/${countryCode}/select`, {
        method: 'POST',
      }),
      apiFetch<{ users: PublicUser[]; onlineCount: number }>(
        `/api/countries/${countryCode}/users`
      ),
    ])
      .then(([selectRes, usersRes]) => {
        if (!active) return;
        setRoom(selectRes.room);
        setPeople(usersRes.users);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [countryCode]);

  if (!country) return null;

  return (
    <div className="flex-1 overflow-y-auto aurix-scroll p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-start gap-4">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Back to chats"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-3xl shrink-0">
              {country.flag}
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {country.name}
              </h1>
              <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex items-center flex-wrap gap-2 mt-0.5">
                <span>{country.continent}</span>
                <span aria-hidden="true">·</span>
                <span>Primary: {country.primaryLanguage}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num text-teal-600 dark:text-teal-400 font-medium">
                  {Math.max(liveOnlineCount, people.length)} online discoverable
                </span>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => room && onOpenCountryRoom(room)}
          disabled={!room}
          className="h-11 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Join {country.name} Public Chat Room</span>
        </button>
      </div>

      {/* Online Discoverable People Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-red-600 dark:text-red-400" />
            <h2 className="font-display text-base font-bold">
              People Online in {country.name}
            </h2>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
            {people.length} visible
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-44 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse"
              />
            ))}
          </div>
        ) : people.length === 0 ? (
          <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1624] text-center space-y-3">
            <Globe2 className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="font-display text-base font-semibold">
              No online discoverable users in {country.name} right now
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Users only appear here when they manually select {country.name} and enable Country
              Discovery in their privacy settings. You can still join the public room to start the conversation.
            </p>
            {room && (
              <button
                type="button"
                onClick={() => onOpenCountryRoom(room)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Open {country.name} Public Room</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {people.map((person) => (
              <UserDiscoveryCard
                key={person.id}
                person={person}
                onMessage={onOpenDirectMessage}
                onInspectProfile={onInspectProfile}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
