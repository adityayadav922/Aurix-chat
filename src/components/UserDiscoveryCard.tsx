import React, { useState } from 'react';
import {
  Check,
  MessageSquare,
  ShieldAlert,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { getCountry } from '../data/countries';
import { apiFetch } from '../lib/api';
import { formatLastSeen, getEffectivePresence } from '../lib/presence';
import type { PublicUser } from '../types/aurix';
import { Avatar } from './Avatar';

interface UserDiscoveryCardProps {
  person: PublicUser;
  onMessage: (userId: string) => void;
  onInspectProfile?: (person: PublicUser) => void;
  onUpdated?: (updated: PublicUser) => void;
}

export const UserDiscoveryCard: React.FC<UserDiscoveryCardProps> = ({
  person,
  onMessage,
  onInspectProfile,
  onUpdated,
}) => {
  const { presenceByUserId } = useSocket();
  const [following, setFollowing] = useState(Boolean(person.isFollowing));
  const [friendStatus, setFriendStatus] = useState<PublicUser['friendRequestStatus']>(
    person.friendRequestStatus || 'none'
  );
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const country = getCountry(person.countryCode);
  const presence = getEffectivePresence(
    person.id,
    person.isOnline,
    person.lastSeen,
    presenceByUserId
  );

  const handleFollow = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ following: boolean }>(`/api/users/${person.id}/follow`, {
        method: 'POST',
      });
      setFollowing(res.following);
      onUpdated?.({ ...person, isFollowing: res.following });
    } catch (err: any) {
      setFeedback(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleFriendRequest = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      if (friendStatus === 'received') {
        const res = await apiFetch<{ status: PublicUser['friendRequestStatus'] }>(
          `/api/friend-requests/${person.id}/respond`,
          {
            method: 'POST',
            body: JSON.stringify({ action: 'accept' }),
          }
        );
        setFriendStatus(res.status);
        onUpdated?.({ ...person, friendRequestStatus: res.status, isFriend: true });
      } else {
        const res = await apiFetch<{ status: PublicUser['friendRequestStatus'] }>(
          `/api/users/${person.id}/friend-request`,
          { method: 'POST' }
        );
        setFriendStatus(res.status);
        onUpdated?.({ ...person, friendRequestStatus: res.status });
      }
    } catch (err: any) {
      setFeedback(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-4 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800/90 flex flex-col justify-between gap-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <button
            type="button"
            onClick={() => onInspectProfile?.(person)}
            className="flex items-center gap-3 min-w-0 text-left group"
          >
            <Avatar
              name={person.fullName}
              src={person.avatarUrl}
              countryCode={person.countryCode}
              isOnline={presence.isOnline}
              showFlag
              size="md"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold truncate group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                  {person.fullName}
                </span>
                {person.verified && (
                  <UserCheck
                    className="w-3.5 h-3.5 text-red-500 shrink-0"
                    aria-label="Verified account"
                  />
                )}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                @{person.username}
                {country ? ` · ${country.flag} ${country.name}` : ''}
              </div>
            </div>
          </button>

          {presence.isOnline ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-600 dark:text-teal-400 whitespace-nowrap shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
              <span>Online</span>
            </span>
          ) : (
            <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
              {formatLastSeen(presence.lastSeen)}
            </span>
          )}
        </div>

        <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
          {person.bio || 'Connected on AURIX Worldwide.'}
        </p>

        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center flex-wrap gap-x-2 gap-y-1">
          <span className="font-mono-num">
            {person.mutualFriendsCount || 0} mutual friends
          </span>
          {person.nativeLanguage && (
            <>
              <span aria-hidden="true">·</span>
              <span>Speaks {person.nativeLanguage.toUpperCase()}</span>
            </>
          )}
          {person.interests.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{person.interests.slice(0, 2).join(', ')}</span>
            </>
          )}
        </div>

        {feedback && (
          <div className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
        <button
          type="button"
          disabled={busy}
          onClick={handleFollow}
          className={`h-9 px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
            following
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
              : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          {following ? 'Following' : 'Follow'}
        </button>

        <button
          type="button"
          disabled={busy || friendStatus === 'sent' || friendStatus === 'friends'}
          onClick={handleFriendRequest}
          className={`h-9 px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            friendStatus === 'friends'
              ? 'bg-teal-500/10 text-teal-600 dark:text-teal-400'
              : friendStatus === 'sent'
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              : friendStatus === 'received'
              ? 'bg-teal-600 hover:bg-teal-700 text-white'
              : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {friendStatus === 'friends' ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Friends</span>
            </>
          ) : friendStatus === 'sent' ? (
            <span>Requested</span>
          ) : friendStatus === 'received' ? (
            <span>Accept</span>
          ) : (
            <>
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Friend</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onMessage(person.id)}
          className="ml-auto h-9 px-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Message</span>
        </button>
      </div>
    </div>
  );
};
