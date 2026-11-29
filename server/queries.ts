import { db } from './db';
import type {
  AuthUser,
  CallLogItem,
  Conversation,
  ConversationType,
  MediaPost,
  Message,
  NotificationItem,
  PostAudience,
  PostComment,
  PostMediaItem,
  PrivacySettings,
  PublicUser,
  ReactionGroup,
} from '../src/types/aurix';

interface RawUserRow {
  id: string;
  email: string;
  username: string;
  fullName: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  countryCode: string;
  nativeLanguage: string;
  learningLanguages: string;
  interests: string;
  socialLinks: string;
  verified: number;
  emailVerified: number;
  twoFactorEnabled: number;
  themePreference: string;
  preferredLanguage: string;
  autoTranslate: number;
  isOnline: number;
  lastSeen: string;
  privacy: string;
  createdAt: string;
}

const DEFAULT_PRIVACY: PrivacySettings = {
  showCountry: true,
  allowDiscovery: true,
  whoCanMessage: 'everyone',
  whoCanSeeOnline: 'everyone',
  whoCanSendFriendRequests: 'everyone',
};

export function parsePrivacy(raw?: string | null): PrivacySettings {
  try {
    return { ...DEFAULT_PRIVACY, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return DEFAULT_PRIVACY;
  }
}

export function isBlockedBetween(userA: string, userB: string): boolean {
  const row = db
    .prepare(
      `SELECT 1 FROM blocks WHERE (blockerId = ? AND blockedId = ?) OR (blockerId = ? AND blockedId = ?) LIMIT 1`
    )
    .get(userA, userB, userB, userA);
  return Boolean(row);
}

export function areFriends(userA: string, userB: string): boolean {
  const [u1, u2] = userA < userB ? [userA, userB] : [userB, userA];
  const row = db
    .prepare(`SELECT 1 FROM friendships WHERE userA = ? AND userB = ? LIMIT 1`)
    .get(u1, u2);
  return Boolean(row);
}

export function getMutualFriendsCount(viewerId: string, targetId: string): number {
  if (viewerId === targetId) return 0;
  const rows = db
    .prepare(
      `
      SELECT COUNT(*) as count FROM (
        SELECT CASE WHEN userA = ? THEN userB ELSE userA END as friendId
        FROM friendships WHERE userA = ? OR userB = ?
      ) v
      INNER JOIN (
        SELECT CASE WHEN userA = ? THEN userB ELSE userA END as friendId
        FROM friendships WHERE userA = ? OR userB = ?
      ) t ON v.friendId = t.friendId
    `
    )
    .get(viewerId, viewerId, viewerId, targetId, targetId, targetId) as { count: number };
  return rows?.count || 0;
}

export function toAuthUser(row: RawUserRow): AuthUser {
  const privacy = parsePrivacy(row.privacy);
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    fullName: row.fullName,
    bio: row.bio,
    avatarUrl: row.avatarUrl,
    coverUrl: row.coverUrl,
    countryCode: row.countryCode,
    nativeLanguage: row.nativeLanguage,
    learningLanguages: JSON.parse(row.learningLanguages || '[]'),
    interests: JSON.parse(row.interests || '[]'),
    socialLinks: JSON.parse(row.socialLinks || '{}'),
    verified: Boolean(row.verified),
    emailVerified: Boolean(row.emailVerified),
    twoFactorEnabled: Boolean(row.twoFactorEnabled),
    themePreference: row.themePreference === 'light' ? 'light' : 'dark',
    preferredLanguage: row.preferredLanguage || 'en',
    autoTranslate: Boolean(row.autoTranslate),
    isOnline: Boolean(row.isOnline),
    lastSeen: row.lastSeen,
    privacy,
    createdAt: row.createdAt,
  };
}

export function toPublicUser(row: RawUserRow, viewerId?: string): PublicUser {
  const privacy = parsePrivacy(row.privacy);
  const isSelf = viewerId === row.id;
  const friend = viewerId ? areFriends(viewerId, row.id) : false;

  // Respect whoCanSeeOnline
  let canSeeOnline = isSelf || privacy.whoCanSeeOnline === 'everyone';
  if (!canSeeOnline && privacy.whoCanSeeOnline === 'friends' && friend) {
    canSeeOnline = true;
  }

  // Respect showCountry
  const countryCode = isSelf || privacy.showCountry ? row.countryCode : null;

  let isFollowing = false;
  let friendRequestStatus: PublicUser['friendRequestStatus'] = 'none';
  if (viewerId && !isSelf) {
    isFollowing = Boolean(
      db
        .prepare(`SELECT 1 FROM follows WHERE followerId = ? AND followingId = ?`)
        .get(viewerId, row.id)
    );
    if (friend) {
      friendRequestStatus = 'friends';
    } else {
      const sent = db
        .prepare(
          `SELECT 1 FROM friend_requests WHERE fromUserId = ? AND toUserId = ? AND status = 'pending'`
        )
        .get(viewerId, row.id);
      if (sent) {
        friendRequestStatus = 'sent';
      } else {
        const rec = db
          .prepare(
            `SELECT 1 FROM friend_requests WHERE fromUserId = ? AND toUserId = ? AND status = 'pending'`
          )
          .get(row.id, viewerId);
        if (rec) friendRequestStatus = 'received';
      }
    }
  }

  const followersCount = (
    db.prepare(`SELECT COUNT(*) as c FROM follows WHERE followingId = ?`).get(row.id) as { c: number }
  ).c;
  const followingCount = (
    db.prepare(`SELECT COUNT(*) as c FROM follows WHERE followerId = ?`).get(row.id) as { c: number }
  ).c;

  return {
    id: row.id,
    username: row.username,
    fullName: row.fullName,
    bio: row.bio,
    avatarUrl: row.avatarUrl,
    coverUrl: row.coverUrl,
    countryCode,
    nativeLanguage: row.nativeLanguage,
    learningLanguages: JSON.parse(row.learningLanguages || '[]'),
    interests: JSON.parse(row.interests || '[]'),
    socialLinks: JSON.parse(row.socialLinks || '{}'),
    verified: Boolean(row.verified),
    isOnline: canSeeOnline ? Boolean(row.isOnline) : false,
    lastSeen: canSeeOnline ? row.lastSeen : null,
    mutualFriendsCount: viewerId && !isSelf ? getMutualFriendsCount(viewerId, row.id) : 0,
    isFollowing,
    isFriend: friend,
    friendRequestStatus,
    followersCount,
    followingCount,
    createdAt: row.createdAt,
  };
}

export function getUserById(id: string): RawUserRow | undefined {
  return db.prepare(`SELECT * FROM users WHERE id = ?`).get(id) as unknown as RawUserRow | undefined;
}

export function getCountryOnlineCounts(viewerId?: string): Record<string, number> {
  const rows = db
    .prepare(`SELECT id, countryCode, isOnline, privacy FROM users WHERE isOnline = 1`)
    .all() as Array<{ id: string; countryCode: string; isOnline: number; privacy: string }>;

  const counts: Record<string, number> = {};
  for (const r of rows) {
    const p = parsePrivacy(r.privacy);
    if (!p.allowDiscovery || !p.showCountry || p.whoCanSeeOnline === 'nobody') continue;
    if (viewerId && isBlockedBetween(viewerId, r.id)) continue;
    counts[r.countryCode] = (counts[r.countryCode] || 0) + 1;
  }
  return counts;
}

export function hydrateMessage(msgRow: any, viewerId: string): Message {
  const senderRow = getUserById(msgRow.senderId);
  const reactionRows = db
    .prepare(`SELECT emoji, userId FROM message_reactions WHERE messageId = ?`)
    .all(msgRow.id) as Array<{ emoji: string; userId: string }>;

  const groupMap = new Map<string, string[]>();
  for (const r of reactionRows) {
    const list = groupMap.get(r.emoji) || [];
    list.push(r.userId);
    groupMap.set(r.emoji, list);
  }
  const reactions: ReactionGroup[] = Array.from(groupMap.entries()).map(([emoji, userIds]) => ({
    emoji,
    userIds,
  }));

  let replyTo: Message['replyTo'] = null;
  if (msgRow.replyToId) {
    const orig = db
      .prepare(`SELECT id, senderId, content, type, deletedForEveryone FROM messages WHERE id = ?`)
      .get(msgRow.replyToId) as any;
    if (orig) {
      const origSender = getUserById(orig.senderId);
      replyTo = {
        id: orig.id,
        senderName: origSender?.fullName || 'User',
        content: orig.deletedForEveryone ? 'Message deleted' : orig.content,
        type: orig.type,
      };
    }
  }

  const readRows = db
    .prepare(
      `SELECT userId FROM conversation_members
       WHERE conversationId = ? AND userId != ? AND lastReadAt IS NOT NULL AND lastReadAt >= ?`
    )
    .all(msgRow.conversationId, msgRow.senderId, msgRow.createdAt) as Array<{ userId: string }>;
  const readBy = readRows.map((r) => r.userId);

  return {
    id: msgRow.id,
    conversationId: msgRow.conversationId,
    senderId: msgRow.senderId,
    sender: senderRow ? toPublicUser(senderRow, viewerId) : undefined,
    type: msgRow.type,
    content: msgRow.deletedForEveryone ? 'This message was deleted' : msgRow.content,
    mediaUrl: msgRow.deletedForEveryone ? undefined : msgRow.mediaUrl || undefined,
    mediaName: msgRow.deletedForEveryone ? undefined : msgRow.mediaName || undefined,
    mediaSize: msgRow.mediaSize || undefined,
    durationSec: msgRow.durationSec || undefined,
    replyToId: msgRow.replyToId || undefined,
    replyTo,
    forwardedFromId: msgRow.forwardedFromId || undefined,
    editedAt: msgRow.editedAt || null,
    deletedForEveryone: Boolean(msgRow.deletedForEveryone),
    pinned: Boolean(msgRow.pinned),
    expiresAt: msgRow.expiresAt || null,
    createdAt: msgRow.createdAt,
    readBy,
    isRead: readBy.length > 0,
    reactions,
  };
}

export function getConversationForUser(convId: string, viewerId: string): Conversation | null {
  const conv = db.prepare(`SELECT * FROM conversations WHERE id = ?`).get(convId) as any;
  if (!conv) return null;

  const memberMeta = db
    .prepare(`SELECT * FROM conversation_members WHERE conversationId = ? AND userId = ?`)
    .get(convId, viewerId) as any;

  if (!memberMeta && conv.type !== 'country' && conv.type !== 'community' && conv.type !== 'broadcast') {
    return null;
  }

  const memberRows = db
    .prepare(`SELECT userId, role FROM conversation_members WHERE conversationId = ?`)
    .all(convId) as Array<{ userId: string; role: 'admin' | 'member' }>;

  const members = memberRows
    .map((m) => {
      const u = getUserById(m.userId);
      if (!u) return null;
      return {
        userId: m.userId,
        role: m.role,
        user: toPublicUser(u, viewerId),
      };
    })
    .filter(Boolean) as Conversation['members'];

  // For direct chats, use the other user's name & avatar as title
  let title = conv.title;
  let avatarUrl = conv.avatarUrl;
  let countryCode = conv.countryCode;
  if (conv.type === 'direct') {
    const other = members.find((m) => m.userId !== viewerId)?.user;
    if (other) {
      title = other.fullName;
      avatarUrl = other.avatarUrl;
      countryCode = other.countryCode;
    }
  }

  const lastMsgRow = db
    .prepare(
      `SELECT * FROM messages WHERE conversationId = ? AND (expiresAt IS NULL OR expiresAt > ?) ORDER BY createdAt DESC LIMIT 1`
    )
    .get(convId, new Date().toISOString()) as any;

  const pinnedCount = (
    db
      .prepare(`SELECT COUNT(*) as c FROM messages WHERE conversationId = ? AND pinned = 1`)
      .get(convId) as { c: number }
  ).c;

  // Deterministic safety number for E2EE verification
  const safetySeed = `${conv.id}:${members.map((m) => m.userId).sort().join(':')}`;
  let hashNum = 0;
  for (let i = 0; i < safetySeed.length; i++) {
    hashNum = (hashNum * 31 + safetySeed.charCodeAt(i)) >>> 0;
  }
  const safetyNumber = `${String(hashNum).padStart(10, '0').slice(0, 5)} ${String(
    (hashNum ^ 0x9e3779b9) >>> 0
  )
    .padStart(10, '0')
    .slice(0, 5)} ${String((hashNum ^ 0x85ebca6b) >>> 0)
    .padStart(10, '0')
    .slice(0, 5)}`;

  return {
    id: conv.id,
    type: conv.type,
    title,
    description: conv.description,
    avatarUrl,
    countryCode,
    disappearingSeconds: conv.disappearingSeconds || 0,
    encrypted: Boolean(conv.encrypted),
    createdBy: conv.createdBy,
    createdAt: conv.createdAt,
    updatedAt: conv.updatedAt,
    unreadCount: memberMeta?.unreadCount || 0,
    archived: Boolean(memberMeta?.archived),
    muted: Boolean(memberMeta?.muted),
    members,
    lastMessage: lastMsgRow ? hydrateMessage(lastMsgRow, viewerId) : null,
    pinnedMessagesCount: pinnedCount,
    safetyNumber,
  };
}

export function getNotificationsForUser(userId: string): NotificationItem[] {
  const rows = db
    .prepare(`SELECT * FROM notifications WHERE userId = ? ORDER BY createdAt DESC LIMIT 50`)
    .all(userId) as any[];
  return rows.map((n) => {
    const actorRow = n.actorId ? getUserById(n.actorId) : undefined;
    return {
      id: n.id,
      userId: n.userId,
      type: n.type,
      actorId: n.actorId || undefined,
      actor: actorRow ? toPublicUser(actorRow, userId) : null,
      referenceId: n.referenceId || undefined,
      title: n.title,
      body: n.body,
      read: Boolean(n.read),
      createdAt: n.createdAt,
    };
  });
}

export function hydratePost(postRow: any, viewerId: string): MediaPost | null {
  const authorRow = getUserById(postRow.userId);
  if (!authorRow) return null;

  const likesCount = (
    db.prepare(`SELECT COUNT(*) as c FROM post_likes WHERE postId = ?`).get(postRow.id) as {
      c: number;
    }
  ).c;

  const likedByMe = Boolean(
    db
      .prepare(`SELECT 1 FROM post_likes WHERE postId = ? AND userId = ? LIMIT 1`)
      .get(postRow.id, viewerId)
  );

  const commentRows = db
    .prepare(`SELECT * FROM post_comments WHERE postId = ? ORDER BY createdAt ASC`)
    .all(postRow.id) as any[];

  const comments: PostComment[] = [];
  for (const c of commentRows) {
    if (isBlockedBetween(viewerId, c.userId)) continue;
    const cAuthor = getUserById(c.userId);
    if (!cAuthor) continue;
    comments.push({
      id: c.id,
      postId: c.postId,
      userId: c.userId,
      author: toPublicUser(cAuthor, viewerId),
      content: c.content,
      createdAt: c.createdAt,
    });
  }

  let parsedItems: PostMediaItem[] = [];
  try {
    const raw = JSON.parse(postRow.mediaItems || '[]');
    if (Array.isArray(raw)) {
      parsedItems = raw
        .filter((it) => it && typeof it.url === 'string' && it.url.trim().length > 0)
        .map((it) => ({
          type: it.type === 'video' ? 'video' : 'photo',
          url: it.url,
        }));
    }
  } catch {
    parsedItems = [];
  }
  if (parsedItems.length === 0 && postRow.mediaUrl) {
    parsedItems = [
      {
        type: postRow.mediaType === 'video' ? 'video' : 'photo',
        url: postRow.mediaUrl,
      },
    ];
  }

  const audience: PostAudience = ['public', 'friends', 'country', 'private'].includes(
    postRow.audience
  )
    ? postRow.audience
    : 'public';

  const mediaType =
    parsedItems.some((m) => m.type === 'video')
      ? 'video'
      : parsedItems.length > 0
      ? 'photo'
      : postRow.mediaType === 'video'
      ? 'video'
      : postRow.mediaType === 'text'
      ? 'text'
      : 'photo';

  return {
    id: postRow.id,
    userId: postRow.userId,
    author: toPublicUser(authorRow, viewerId),
    mediaType,
    mediaUrl: postRow.mediaUrl || parsedItems[0]?.url || '',
    mediaItems: parsedItems,
    caption: postRow.caption || '',
    audience,
    locationLabel: postRow.locationLabel || '',
    countryCode: postRow.countryCode || null,
    likesCount,
    likedByMe,
    sharesCount: Number(postRow.sharesCount) || 0,
    commentsCount: comments.length,
    comments,
    createdAt: postRow.createdAt,
  };
}

export function getPostsForUser(
  viewerId: string,
  options: { filter?: string; q?: string; authorId?: string } = {}
): MediaPost[] {
  const filter = options.filter || 'all';
  const q = (options.q || '').trim().toLowerCase();
  const authorId = (options.authorId || '').trim();
  const viewer = getUserById(viewerId);

  let sql = `SELECT * FROM posts`;
  const params: any[] = [];
  if (authorId) {
    sql += ` WHERE userId = ?`;
    params.push(authorId);
  } else if (filter === 'mine') {
    sql += ` WHERE userId = ?`;
    params.push(viewerId);
  }
  sql += ` ORDER BY createdAt DESC LIMIT 120`;

  const rows = db.prepare(sql).all(...params) as any[];
  const result: MediaPost[] = [];
  for (const row of rows) {
    const isOwner = row.userId === viewerId;
    if (!isOwner && isBlockedBetween(viewerId, row.userId)) continue;

    // Respect audience setting
    const audience = row.audience || 'public';
    if (!isOwner) {
      if (audience === 'private') continue;
      if (audience === 'friends' && !areFriends(viewerId, row.userId)) continue;
      if (audience === 'country' && viewer?.countryCode !== row.countryCode) continue;
    }

    const post = hydratePost(row, viewerId);
    if (!post) continue;

    if (filter === 'photos') {
      const hasPhoto = post.mediaItems.some((m) => m.type === 'photo');
      if (!hasPhoto) continue;
    } else if (filter === 'videos') {
      const hasVideo = post.mediaItems.some((m) => m.type === 'video');
      if (!hasVideo) continue;
    }

    if (q) {
      const matchCaption = post.caption.toLowerCase().includes(q);
      const matchAuthor =
        post.author.fullName.toLowerCase().includes(q) ||
        post.author.username.toLowerCase().includes(q);
      const matchLoc = post.locationLabel.toLowerCase().includes(q);
      if (!matchCaption && !matchAuthor && !matchLoc) continue;
    }
    result.push(post);
  }
  return result;
}

export function getCallHistoryForUser(viewerId: string): CallLogItem[] {
  const rows = db
    .prepare(
      `
      SELECT cl.*, c.title as convTitle, c.type as convType
      FROM call_logs cl
      INNER JOIN conversations c ON c.id = cl.conversationId
      INNER JOIN conversation_members cm ON cm.conversationId = c.id AND cm.userId = ?
      ORDER BY cl.startedAt DESC
      LIMIT 100
    `
    )
    .all(viewerId) as any[];

  const result: CallLogItem[] = [];
  for (const row of rows) {
    const callerRow = getUserById(row.initiatorId);
    if (!callerRow) continue;
    if (row.initiatorId !== viewerId && isBlockedBetween(viewerId, row.initiatorId)) continue;

    const memberRows = db
      .prepare(
        `
        SELECT u.* FROM conversation_members cm
        INNER JOIN users u ON u.id = cm.userId
        WHERE cm.conversationId = ? AND cm.userId != ?
      `
      )
      .all(row.conversationId, viewerId) as unknown as RawUserRow[];

    const otherParticipants = memberRows
      .filter((u) => !isBlockedBetween(viewerId, u.id))
      .map((u) => toPublicUser(u, viewerId));

    result.push({
      id: row.id,
      conversationId: row.conversationId,
      conversationTitle:
        row.convType === 'direct' && otherParticipants[0]
          ? otherParticipants[0].fullName
          : row.convTitle || 'Conversation',
      conversationType: (row.convType || 'direct') as ConversationType,
      initiatorId: row.initiatorId,
      caller: toPublicUser(callerRow, viewerId),
      otherParticipants,
      direction: row.initiatorId === viewerId ? 'outgoing' : 'incoming',
      mode: ['voice', 'video', 'group_video'].includes(row.mode) ? row.mode : 'voice',
      status: ['completed', 'missed', 'declined', 'ongoing'].includes(row.status)
        ? row.status
        : 'completed',
      durationSec: Math.max(0, Number(row.durationSec) || 0),
      startedAt: row.startedAt,
      endedAt: row.endedAt || null,
    });
  }
  return result;
}

