export type PresenceMap = Record<string, { isOnline: boolean; lastSeen: string | null }>;

export function getEffectivePresence(
  userId: string | undefined,
  fallbackOnline: boolean | undefined,
  fallbackLastSeen: string | null | undefined,
  presenceMap: PresenceMap
): { isOnline: boolean; lastSeen: string | null } {
  if (userId && presenceMap[userId]) {
    return presenceMap[userId];
  }
  return {
    isOnline: Boolean(fallbackOnline),
    lastSeen: fallbackLastSeen ?? null,
  };
}

export function formatLastSeen(lastSeen?: string | null): string {
  if (!lastSeen) return 'Offline';
  const ts = new Date(lastSeen).getTime();
  if (!Number.isFinite(ts)) return 'Offline';

  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Last seen just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Last seen ${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `Last seen ${diffDays}d ago`;
  return `Last seen ${new Date(ts).toLocaleDateString()}`;
}
