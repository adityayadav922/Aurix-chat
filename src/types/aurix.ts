export type Continent =
  | 'Asia'
  | 'Europe'
  | 'North America'
  | 'South America'
  | 'Africa'
  | 'Oceania';

export interface CountryInfo {
  code: string;
  name: string;
  flag: string;
  continent: Continent;
  primaryLanguage: string;
  languageCode: string;
}

export type PrivacyAudience = 'everyone' | 'friends' | 'nobody';
export type FriendRequestAudience = 'everyone' | 'friends_of_friends' | 'nobody';

export interface PrivacySettings {
  showCountry: boolean;
  allowDiscovery: boolean;
  whoCanMessage: PrivacyAudience;
  whoCanSeeOnline: PrivacyAudience;
  whoCanSendFriendRequests: FriendRequestAudience;
}

export interface SocialLinks {
  website?: string;
  x?: string;
  instagram?: string;
  github?: string;
}

export interface PublicUser {
  id: string;
  username: string;
  fullName: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  countryCode: string | null; // null if hidden by privacy
  nativeLanguage: string;
  learningLanguages: string[];
  interests: string[];
  socialLinks: SocialLinks;
  verified: boolean;
  isOnline: boolean;
  lastSeen: string | null;
  mutualFriendsCount?: number;
  isFollowing?: boolean;
  isFriend?: boolean;
  friendRequestStatus?: 'none' | 'sent' | 'received' | 'friends';
  followersCount?: number;
  followingCount?: number;
  createdAt?: string;
}

export interface AuthUser extends PublicUser {
  email: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  themePreference: 'light' | 'dark';
  preferredLanguage: string;
  autoTranslate: boolean;
  privacy: PrivacySettings;
  countryCode: string;
}

export type NoteAudience = 'friends' | 'followers' | 'country' | 'worldwide';

export interface NoteItem {
  id: string;
  userId: string;
  user: PublicUser;
  text: string;
  emoji: string;
  musicTitle?: string;
  musicArtist?: string;
  audience: NoteAudience;
  countryCode?: string;
  createdAt: string;
  expiresAt: string;
}

export type ConversationType =
  | 'direct'
  | 'group'
  | 'community'
  | 'broadcast'
  | 'country';

export type ChatFolder =
  | 'all'
  | 'unread'
  | 'direct'
  | 'groups'
  | 'channels'
  | 'countries'
  | 'archived';

export interface ConversationMember {
  userId: string;
  role: 'admin' | 'member';
  user: PublicUser;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  title: string;
  description?: string;
  avatarUrl?: string;
  countryCode?: string;
  disappearingSeconds: number;
  encrypted: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  unreadCount: number;
  archived: boolean;
  muted: boolean;
  members: ConversationMember[];
  lastMessage?: Message | null;
  pinnedMessagesCount?: number;
  safetyNumber?: string;
}

export type MessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'document'
  | 'voice'
  | 'sticker'
  | 'call_event';

export interface ReactionGroup {
  emoji: string;
  userIds: string[];
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  sender?: PublicUser;
  type: MessageType;
  content: string;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: number;
  durationSec?: number;
  replyToId?: string;
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
    type: MessageType;
  } | null;
  forwardedFromId?: string;
  editedAt?: string | null;
  deletedForEveryone: boolean;
  pinned: boolean;
  expiresAt?: string | null;
  createdAt: string;
  readBy?: string[];
  isRead?: boolean;
  reactions: ReactionGroup[];
  translation?: {
    targetLang: string;
    translatedText: string;
    detectedLanguage?: string;
  } | null;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'friend_request' | 'friend_accepted' | 'follow' | 'message' | 'note_reply' | 'call' | 'security';
  actorId?: string;
  actor?: PublicUser | null;
  referenceId?: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  targetUserId: string;
  targetUsername?: string;
  targetMessageId?: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed';
  createdAt: string;
}

export interface CallParticipant {
  userId: string;
  fullName: string;
  username: string;
  avatarUrl: string;
  countryCode?: string | null;
  muted: boolean;
  videoEnabled: boolean;
  screenSharing?: boolean;
}

export interface ActiveCall {
  callId: string;
  conversationId: string;
  mode: 'voice' | 'video' | 'group_video';
  initiatorId: string;
  title: string;
  status: 'ringing' | 'active';
  participants: CallParticipant[];
  startedAt: string;
}

export interface CallCaption {
  id: string;
  speakerName: string;
  originalText: string;
  translatedText?: string;
  targetLang?: string;
  timestamp: string;
}

export type PostMediaType = 'text' | 'photo' | 'video';
export type PostAudience = 'public' | 'friends' | 'country' | 'private';

export interface PostMediaItem {
  type: 'photo' | 'video';
  url: string;
}

export interface PostComment {
  id: string;
  postId: string;
  userId: string;
  author: PublicUser;
  content: string;
  createdAt: string;
}

export interface MediaPost {
  id: string;
  userId: string;
  author: PublicUser;
  mediaType: PostMediaType;
  mediaUrl: string;
  mediaItems: PostMediaItem[];
  caption: string;
  audience: PostAudience;
  locationLabel: string;
  countryCode: string | null;
  likesCount: number;
  likedByMe: boolean;
  sharesCount: number;
  commentsCount: number;
  comments: PostComment[];
  createdAt: string;
}

export interface CallLogItem {
  id: string;
  conversationId: string;
  conversationTitle: string;
  conversationType: ConversationType;
  initiatorId: string;
  caller: PublicUser;
  otherParticipants: PublicUser[];
  direction: 'outgoing' | 'incoming';
  mode: 'voice' | 'video' | 'group_video';
  status: 'completed' | 'missed' | 'declined' | 'ongoing';
  durationSec: number;
  startedAt: string;
  endedAt: string | null;
}

export interface QuickReplyResult {
  replies: string[];
  sentiment: string;
  basedOnMessageId: string;
}

