import React, { useState } from 'react';
import { Ban, Flag, Globe2, MessageSquare, UserCheck, X } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { getCountry } from '../data/countries';
import { apiFetch } from '../lib/api';
import { formatLastSeen, getEffectivePresence } from '../lib/presence';
import type { PublicUser } from '../types/aurix';
import { Avatar } from './Avatar';
import { UserPostHistory } from './UserPostHistory';

interface PublicProfileModalProps {
  person: PublicUser;
  onClose: () => void;
  onMessage: (userId: string) => void;
  onBlocked: (userId: string) => void;
}

export const PublicProfileModal: React.FC<PublicProfileModalProps> = ({
  person,
  onClose,
  onMessage,
  onBlocked,
}) => {
  const { presenceByUserId } = useSocket();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('Harassment or Abuse');
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const country = getCountry(person.countryCode);
  const presence = getEffectivePresence(
    person.id,
    person.isOnline,
    person.lastSeen,
    presenceByUserId
  );

  const handleBlock = async () => {
    try {
      await apiFetch(`/api/users/${person.id}/block`, { method: 'POST' });
      onBlocked(person.id);
      onClose();
    } catch (err: any) {
      setStatusNote(err?.message || 'Could not block user.');
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: person.id, reason }),
      });
      setReporting(false);
      setStatusNote('Report submitted for moderation review.');
    } catch (err: any) {
      setStatusNote(err?.message || 'Could not submit report.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto aurix-scroll bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="relative h-28 bg-slate-900">
          <img
            src={person.coverUrl || '/src/assets/images/cover_global_horizon.jpg'}
            alt="Cover"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-80"
          />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pb-5">
          <div className="-mt-9 mb-3 flex items-end justify-between">
            <Avatar
              name={person.fullName}
              src={person.avatarUrl}
              countryCode={person.countryCode}
              isOnline={presence.isOnline}
              showFlag
              size="lg"
            />
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-mono-num">{person.followersCount || 0} followers</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{person.mutualFriendsCount || 0} mutual</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <h3 className="font-display text-lg font-bold">{person.fullName}</h3>
            {person.verified && <UserCheck className="w-4 h-4 text-red-500" />}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-0.5">
            <span>
              @{person.username}
              {country ? ` · ${country.flag} ${country.name}` : ' · Country hidden'}
            </span>
            <span aria-hidden="true">·</span>
            {presence.isOnline ? (
              <span className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                <span>Online</span>
              </span>
            ) : (
              <span>{formatLastSeen(presence.lastSeen)}</span>
            )}
          </div>

          <p className="text-sm text-slate-700 dark:text-slate-300 mt-3 leading-relaxed">
            {person.bio || 'AURIX Chat member'}
          </p>

          {person.interests.length > 0 && (
            <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
              <Globe2 className="w-3.5 h-3.5 text-red-500" />
              <span>{person.interests.join(' · ')}</span>
            </div>
          )}

          {/* Member Post History */}
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Post History
            </h4>
            <UserPostHistory userId={person.id} compact />
          </div>

          {statusNote && (
            <div className="mt-3 p-2.5 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-300 text-xs">
              {statusNote}
            </div>
          )}

          {reporting && (
            <form onSubmit={handleReport} className="mt-3 flex items-center gap-2">
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="flex-1 h-9 px-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <option>Harassment or Abuse</option>
                <option>Spam or Scam</option>
                <option>Impersonation</option>
              </select>
              <button
                type="submit"
                className="h-9 px-3 rounded-xl bg-amber-600 text-white text-xs font-semibold"
              >
                Send
              </button>
            </form>
          )}

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onMessage(person.id);
                onClose();
              }}
              className="flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Direct Message</span>
            </button>
            <button
              type="button"
              onClick={() => setReporting((v) => !v)}
              title="Report user"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-amber-600 hover:bg-amber-500/10"
            >
              <Flag className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleBlock}
              title="Block user"
              className="w-10 h-10 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-red-600 hover:bg-red-500/10"
            >
              <Ban className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
