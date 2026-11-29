import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Film,
  Globe2,
  Heart,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  Plus,
  Search,
  Send,
  Share2,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { getCountry } from '../data/countries';
import { apiFetch } from '../lib/api';
import { getEffectivePresence } from '../lib/presence';
import type { Conversation, MediaPost, PostAudience, PostMediaItem, PublicUser } from '../types/aurix';
import { Avatar } from './Avatar';
import { CreatePostModal } from './CreatePostModal';

interface PostsViewProps {
  conversations: Conversation[];
  onOpenDirectMessage: (userId: string) => void;
  onOpenConversation: (conv: Conversation) => void;
  onInspectProfile: (person: PublicUser) => void;
}

type PostFilter = 'all' | 'photos' | 'videos' | 'mine';

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

function getAudienceMeta(audience: PostAudience): {
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  switch (audience) {
    case 'friends':
      return { label: 'Friends', Icon: Users };
    case 'country':
      return { label: 'Country', Icon: MapPin };
    case 'private':
      return { label: 'Only Me', Icon: Lock };
    default:
      return { label: 'Public', Icon: Globe2 };
  }
}

export const PostsView: React.FC<PostsViewProps> = ({
  conversations,
  onOpenDirectMessage,
  onOpenConversation,
  onInspectProfile,
}) => {
  const { user } = useAuth();
  const { presenceByUserId, addListener } = useSocket();

  const [posts, setPosts] = useState<MediaPost[]>([]);
  const [filter, setFilter] = useState<PostFilter>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [composerOpen, setComposerOpen] = useState(false);

  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [commentBusy, setCommentBusy] = useState<Record<string, boolean>>({});

  const [openSharePostId, setOpenSharePostId] = useState<string | null>(null);
  const [shareBusyPostId, setShareBusyPostId] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<Record<string, string>>({});
  const shareMenuContainerRef = useRef<HTMLDivElement | null>(null);

  const [lightbox, setLightbox] = useState<{
    post: MediaPost;
    photos: PostMediaItem[];
    index: number;
  } | null>(null);

  const [heartBurstPostId, setHeartBurstPostId] = useState<string | null>(null);
  const heartBurstTimerRef = useRef<number | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ postId: string; ts: number } | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({ filter, q: query.trim() });
      const res = await apiFetch<{ posts: MediaPost[] }>(`/api/posts?${params}`);
      setPosts(res.posts);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load posts.');
    } finally {
      setLoading(false);
    }
  }, [filter, query]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      loadPosts();
    }, 120);
    return () => window.clearTimeout(t);
  }, [loadPosts]);

  useEffect(() => {
    const remove = addListener((ev) => {
      if (ev.type === 'posts:updated') {
        loadPosts();
      }
    });
    return remove;
  }, [addListener, loadPosts]);

  // Close share menu on outside click
  useEffect(() => {
    if (!openSharePostId) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        shareMenuContainerRef.current &&
        !shareMenuContainerRef.current.contains(e.target as Node)
      ) {
        setOpenSharePostId(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [openSharePostId]);

  // Keyboard navigation for expandable photo lightbox
  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightbox(null);
      } else if (e.key === 'ArrowRight' && lightbox.photos.length > 1) {
        setLightbox((prev) =>
          prev
            ? { ...prev, index: (prev.index + 1) % prev.photos.length }
            : null
        );
      } else if (e.key === 'ArrowLeft' && lightbox.photos.length > 1) {
        setLightbox((prev) =>
          prev
            ? {
                ...prev,
                index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
              }
            : null
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  useEffect(() => {
    return () => {
      if (heartBurstTimerRef.current) window.clearTimeout(heartBurstTimerRef.current);
      if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    };
  }, []);

  const handleToggleLike = async (postId: string) => {
    // Optimistic UI update
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== postId) return p;
        const nextLiked = !p.likedByMe;
        return {
          ...p,
          likedByMe: nextLiked,
          likesCount: Math.max(0, p.likesCount + (nextLiked ? 1 : -1)),
        };
      })
    );
    try {
      const res = await apiFetch<{ post: MediaPost }>(`/api/posts/${postId}/like`, {
        method: 'POST',
      });
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
    } catch {
      loadPosts();
    }
  };

  const handleAddComment = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    const content = (commentDrafts[postId] || '').trim();
    if (!content || commentBusy[postId]) return;
    setCommentBusy((prev) => ({ ...prev, [postId]: true }));
    try {
      const res = await apiFetch<{ post: MediaPost }>(`/api/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    } catch {
      // Handled gracefully
    } finally {
      setCommentBusy((prev) => ({ ...prev, [postId]: false }));
    }
  };

  const setTemporaryShareFeedback = (postId: string, text: string) => {
    setShareFeedback((prev) => ({ ...prev, [postId]: text }));
    window.setTimeout(() => {
      setShareFeedback((prev) => {
        if (prev[postId] !== text) return prev;
        const next = { ...prev };
        delete next[postId];
        return next;
      });
    }, 2400);
  };

  const handleCopyShareLink = async (post: MediaPost) => {
    setShareBusyPostId(post.id);
    const shareText = `${post.author.fullName}: ${post.caption || 'Check out this post on AURIX'}\n${window.location.origin}/?post=${post.id}`;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
    } catch {
      // Clipboard may be unavailable in restricted frames
    }
    try {
      const res = await apiFetch<{ post: MediaPost }>(`/api/posts/${post.id}/share`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? res.post : p)));
      setTemporaryShareFeedback(post.id, 'Copied!');
    } catch {
      // Handled gracefully
    } finally {
      setShareBusyPostId(null);
      setOpenSharePostId(null);
    }
  };

  const handleShareToConversation = async (post: MediaPost, conversationId: string, title: string) => {
    setShareBusyPostId(post.id);
    try {
      const res = await apiFetch<{ post: MediaPost }>(`/api/posts/${post.id}/share`, {
        method: 'POST',
        body: JSON.stringify({ conversationId }),
      });
      setPosts((prev) => prev.map((p) => (p.id === post.id ? res.post : p)));
      setTemporaryShareFeedback(post.id, `Shared to ${title}`);
    } catch {
      // Handled gracefully
    } finally {
      setShareBusyPostId(null);
      setOpenSharePostId(null);
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await apiFetch(`/api/posts/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      if (lightbox?.post.id === postId) setLightbox(null);
    } catch {
      // Handled gracefully
    }
  };

  const openPhotoLightbox = (post: MediaPost, photos: PostMediaItem[], index: number) => {
    if (photos.length === 0) return;
    setLightbox({
      post,
      photos,
      index: Math.max(0, Math.min(index, photos.length - 1)),
    });
  };

  const triggerDoubleTapLike = (post: MediaPost) => {
    if (heartBurstTimerRef.current) {
      window.clearTimeout(heartBurstTimerRef.current);
    }
    setHeartBurstPostId(post.id);
    heartBurstTimerRef.current = window.setTimeout(() => {
      setHeartBurstPostId((curr) => (curr === post.id ? null : curr));
    }, 750);

    const latest = posts.find((p) => p.id === post.id) || post;
    if (!latest.likedByMe) {
      handleToggleLike(post.id);
    }
  };

  const handlePhotoTap = (
    e: React.MouseEvent<HTMLButtonElement>,
    post: MediaPost,
    photos: PostMediaItem[],
    index: number
  ) => {
    // Keyboard Enter/Space activation has detail === 0 -> expand immediately
    if (e.detail === 0) {
      openPhotoLightbox(post, photos, index);
      return;
    }

    const now = Date.now();
    const prevTap = lastTapRef.current;
    if (prevTap && prevTap.postId === post.id && now - prevTap.ts < 270) {
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      lastTapRef.current = null;
      triggerDoubleTapLike(post);
      return;
    }

    lastTapRef.current = { postId: post.id, ts: now };
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapTimerRef.current = null;
      openPhotoLightbox(post, photos, index);
    }, 235);
  };

  const renderHeartBurst = (postId: string) => {
    if (heartBurstPostId !== postId) return null;
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
      >
        <div className="relative flex items-center justify-center">
          <Heart className="w-24 h-24 text-white/40 fill-red-500/40 animate-ping absolute" />
          <Heart className="w-20 h-20 text-white fill-red-500 drop-shadow-[0_8px_24px_rgba(220,38,38,0.65)] scale-110 transition-transform duration-200" />
        </div>
      </div>
    );
  };

  const renderPostMedia = (post: MediaPost) => {
    const items: PostMediaItem[] =
      post.mediaItems && post.mediaItems.length > 0
        ? post.mediaItems
        : post.mediaUrl
        ? [{ type: post.mediaType === 'video' ? 'video' : 'photo', url: post.mediaUrl }]
        : [];

    if (items.length === 0) return null;

    const videos = items.filter((m) => m.type === 'video');
    const photos = items.filter((m) => m.type === 'photo');

    if (videos.length > 0 && photos.length === 0) {
      return (
        <div
          onDoubleClick={() => triggerDoubleTapLike(post)}
          className="bg-slate-950 relative aspect-[4/3] w-full overflow-hidden flex items-center justify-center touch-manipulation"
        >
          <video
            src={videos[0].url}
            controls
            playsInline
            preload="metadata"
            className="w-full h-full object-contain bg-black"
          />
          {renderHeartBurst(post.id)}
        </div>
      );
    }

    if (photos.length === 1) {
      return (
        <div className="bg-slate-950 relative aspect-[4/3] w-full overflow-hidden select-none">
          <button
            type="button"
            onClick={(e) => handlePhotoTap(e, post, photos, 0)}
            className="w-full h-full block focus:outline-none group touch-manipulation"
            aria-label={`Tap to expand or double-tap to like photo by ${post.author.fullName}`}
          >
            <img
              src={photos[0].url}
              alt={post.caption || `Photo by ${post.author.fullName}`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
            />
          </button>
          {renderHeartBurst(post.id)}
        </div>
      );
    }

    if (photos.length === 2) {
      return (
        <div className="relative grid grid-cols-2 gap-1 bg-slate-200 dark:bg-slate-900 aspect-[4/3] w-full overflow-hidden select-none">
          {photos.map((photo, idx) => (
            <button
              key={`${post.id}_ph_${idx}`}
              type="button"
              onClick={(e) => handlePhotoTap(e, post, photos, idx)}
              className="relative w-full h-full overflow-hidden focus:outline-none group bg-slate-950 touch-manipulation"
              aria-label={`Expand photo ${idx + 1} of ${photos.length}`}
            >
              <img
                src={photo.url}
                alt={post.caption || `Photo ${idx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
            </button>
          ))}
          {renderHeartBurst(post.id)}
        </div>
      );
    }

    if (photos.length === 3) {
      return (
        <div className="relative grid grid-cols-2 grid-rows-2 gap-1 bg-slate-200 dark:bg-slate-900 aspect-[4/3] w-full overflow-hidden select-none">
          <button
            type="button"
            onClick={(e) => handlePhotoTap(e, post, photos, 0)}
            className="row-span-2 relative w-full h-full overflow-hidden focus:outline-none group bg-slate-950 touch-manipulation"
            aria-label={`Expand photo 1 of 3`}
          >
            <img
              src={photos[0].url}
              alt={post.caption || 'Photo 1'}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
          </button>
          {photos.slice(1, 3).map((photo, idx) => (
            <button
              key={`${post.id}_ph_${idx + 1}`}
              type="button"
              onClick={(e) => handlePhotoTap(e, post, photos, idx + 1)}
              className="relative w-full h-full overflow-hidden focus:outline-none group bg-slate-950 touch-manipulation"
              aria-label={`Expand photo ${idx + 2} of 3`}
            >
              <img
                src={photo.url}
                alt={post.caption || `Photo ${idx + 2}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
            </button>
          ))}
          {renderHeartBurst(post.id)}
        </div>
      );
    }

    // 4 or more photos: responsive 2x2 grid with +N indicator on tile 4
    const visiblePhotos = photos.slice(0, 4);
    const extraCount = photos.length - 4;

    return (
      <div className="relative grid grid-cols-2 gap-1 bg-slate-200 dark:bg-slate-900 w-full overflow-hidden select-none">
        {visiblePhotos.map((photo, idx) => {
          const isOverlayTile = idx === 3 && extraCount > 0;
          return (
            <button
              key={`${post.id}_ph_${idx}`}
              type="button"
              onClick={(e) => handlePhotoTap(e, post, photos, idx)}
              className="relative aspect-[4/3] w-full overflow-hidden focus:outline-none group bg-slate-950 touch-manipulation"
              aria-label={`Expand photo ${idx + 1} of ${photos.length}`}
            >
              <img
                src={photo.url}
                alt={post.caption || `Photo ${idx + 1}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
              {isOverlayTile && (
                <div className="absolute inset-0 bg-black/55 backdrop-blur-[1px] flex items-center justify-center">
                  <span className="font-mono-num text-xl font-bold text-white">
                    +{extraCount}
                  </span>
                </div>
              )}
            </button>
          );
        })}
        {renderHeartBurst(post.id)}
      </div>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto aurix-scroll p-4 sm:p-6 lg:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2.5">
              <Film className="w-6 h-6 text-red-600 dark:text-red-400" />
              <span>Posts</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Share photo stories, multi-image galleries, and short videos across AURIX.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'photos', label: 'Photos' },
                  { id: 'videos', label: 'Videos' },
                  { id: 'mine', label: 'My Posts' },
                ] as { id: PostFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    filter === tab.id
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-2 shadow-sm shadow-red-600/20 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Create Post</span>
            </button>
          </div>
        </div>

        {/* Quick Post Prompt + Search Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          {user && (
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="lg:col-span-7 px-4 py-2.5 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 hover:border-red-500/60 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar
                  name={user.fullName}
                  src={user.avatarUrl}
                  countryCode={user.countryCode}
                  isOnline
                  size="sm"
                />
                <span className="text-sm text-slate-500 dark:text-slate-400 truncate">
                  Share a photo gallery, video, or update, {user.fullName.split(' ')[0]}...
                </span>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-semibold shrink-0 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Post</span>
              </span>
            </button>
          )}

          <div className="lg:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search captions, creators, or locations..."
              aria-label="Search posts"
              className="w-full h-11 pl-10 pr-9 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 focus:border-red-600 text-sm focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {/* Feed Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-96 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 animate-pulse"
              />
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="p-10 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto">
              <ImageIcon className="w-6 h-6" />
            </div>
            <h2 className="font-display text-base font-bold">
              {filter === 'videos'
                ? 'No video posts yet'
                : filter === 'photos'
                ? 'No photo posts yet'
                : 'No posts matched'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Publish a post with text, a multi-photo grid, or a short video clip.
            </p>
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>Create Post</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
            {posts.map((post) => {
              const authorCountry = getCountry(post.countryCode || post.author.countryCode);
              const presence = getEffectivePresence(
                post.author.id,
                post.author.isOnline,
                post.author.lastSeen,
                presenceByUserId
              );
              const isOwn = post.userId === user?.id;
              const commentsExpanded = Boolean(openComments[post.id]);
              const shareMenuOpen = openSharePostId === post.id;
              const { label: audienceLabel, Icon: AudienceIcon } = getAudienceMeta(post.audience);
              const photoCount = (post.mediaItems || []).filter((m) => m.type === 'photo').length;

              return (
                <article
                  key={post.id}
                  className="rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800/90 overflow-visible shadow-xs flex flex-col"
                >
                  {/* Author Header */}
                  <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/70">
                    <button
                      type="button"
                      onClick={() => onInspectProfile(post.author)}
                      className="flex items-center gap-2.5 min-w-0 text-left group"
                    >
                      <Avatar
                        name={post.author.fullName}
                        src={post.author.avatarUrl}
                        countryCode={post.author.countryCode}
                        isOnline={presence.isOnline}
                        showFlag
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-semibold truncate group-hover:text-red-600 dark:group-hover:text-red-400 transition-colors">
                            {post.author.fullName}
                          </span>
                          {post.author.verified && (
                            <UserCheck className="w-3.5 h-3.5 text-red-500 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                          <span>{formatRelativeTime(post.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 shrink-0">
                            <AudienceIcon className="w-3 h-3" />
                            <span>{audienceLabel}</span>
                          </span>
                          {(post.locationLabel || authorCountry) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-0.5 truncate">
                                <MapPin className="w-3 h-3 shrink-0" />
                                <span className="truncate">
                                  {post.locationLabel || authorCountry?.name}
                                </span>
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {post.mediaType !== 'text' && (
                        <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                          {post.mediaType === 'video' ? (
                            <>
                              <Film className="w-3 h-3 text-red-500" />
                              <span>Video</span>
                            </>
                          ) : (
                            <>
                              <ImageIcon className="w-3 h-3 text-red-500" />
                              <span>{photoCount > 1 ? `${photoCount} Photos` : 'Photo'}</span>
                            </>
                          )}
                        </span>
                      )}

                      {isOwn && (
                        <button
                          type="button"
                          onClick={() => handleDeletePost(post.id)}
                          title="Delete post"
                          aria-label="Delete post"
                          className="w-8 h-8 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-slate-400 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Responsive Media Grid / Video */}
                  {renderPostMedia(post)}

                  {/* Body & Like / Comment / Share Controls */}
                  <div className="p-4 space-y-3 relative">
                    {post.caption && (
                      <div
                        onDoubleClick={() => triggerDoubleTapLike(post)}
                        title="Double-tap to like"
                        className="relative cursor-pointer select-none touch-manipulation"
                      >
                        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                          {post.caption}
                        </p>
                        {post.mediaItems.length === 0 && !post.mediaUrl && renderHeartBurst(post.id)}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                      <div className="flex items-center gap-2">
                        {/* Like Button */}
                        <button
                          type="button"
                          onClick={() => handleToggleLike(post.id)}
                          aria-pressed={post.likedByMe}
                          aria-label={`Like post (${post.likesCount})`}
                          className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            post.likedByMe
                              ? 'bg-red-50 dark:bg-red-950/45 border-red-500/60 text-red-600 dark:text-red-400'
                              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              post.likedByMe
                                ? 'fill-red-600 text-red-600 dark:fill-red-400 dark:text-red-400'
                                : ''
                            }`}
                          />
                          <span className="font-mono-num">{post.likesCount}</span>
                        </button>

                        {/* Comment Button */}
                        <button
                          type="button"
                          onClick={() =>
                            setOpenComments((prev) => ({
                              ...prev,
                              [post.id]: !prev[post.id],
                            }))
                          }
                          aria-expanded={commentsExpanded}
                          aria-label={`Comment on post (${post.commentsCount})`}
                          className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            commentsExpanded
                              ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                              : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <MessageCircle className="w-4 h-4" />
                          <span className="font-mono-num">{post.commentsCount}</span>
                        </button>

                        {/* Share Button + Menu */}
                        <div
                          className="relative"
                          ref={shareMenuOpen ? shareMenuContainerRef : undefined}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setOpenSharePostId((curr) =>
                                curr === post.id ? null : post.id
                              )
                            }
                            aria-expanded={shareMenuOpen}
                            aria-label={`Share post (${post.sharesCount})`}
                            className={`h-9 px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                              shareMenuOpen || shareFeedback[post.id]
                                ? 'bg-red-50 dark:bg-red-950/40 border-red-500/50 text-red-600 dark:text-red-400'
                                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            {shareFeedback[post.id] ? (
                              <Check className="w-4 h-4" />
                            ) : (
                              <Share2 className="w-4 h-4" />
                            )}
                            <span className="font-mono-num">{post.sharesCount || 0}</span>
                            {shareFeedback[post.id] && (
                              <span className="text-[11px] truncate max-w-[110px]">
                                {shareFeedback[post.id]}
                              </span>
                            )}
                          </button>

                          {shareMenuOpen && (
                            <div className="absolute left-0 bottom-11 z-40 w-64 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 shadow-2xl p-2 space-y-1.5">
                              <button
                                type="button"
                                disabled={shareBusyPostId === post.id}
                                onClick={() => handleCopyShareLink(post)}
                                className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-xs font-medium text-left transition-colors"
                              >
                                <Copy className="w-3.5 h-3.5 text-red-500 shrink-0" />
                                <span>Copy post link &amp; share</span>
                              </button>

                              {conversations.length > 0 && (
                                <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                    Share to Chat
                                  </div>
                                  <div className="max-h-40 overflow-y-auto aurix-scroll space-y-0.5">
                                    {conversations.slice(0, 8).map((conv) => (
                                      <button
                                        key={conv.id}
                                        type="button"
                                        disabled={shareBusyPostId === post.id}
                                        onClick={() =>
                                          handleShareToConversation(post, conv.id, conv.title)
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs text-left transition-colors"
                                      >
                                        <span className="truncate font-medium">
                                          {conv.title}
                                        </span>
                                        <Send className="w-3 h-3 text-slate-400 shrink-0" />
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {!isOwn ? (
                        <button
                          type="button"
                          onClick={() => onOpenDirectMessage(post.author.id)}
                          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-red-500/60 hover:text-red-600 dark:hover:text-red-400 text-xs font-medium flex items-center gap-1.5 text-slate-600 dark:text-slate-300 transition-colors"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Message</span>
                        </button>
                      ) : shareFeedback[post.id]?.startsWith('Shared to ') && conversations.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => {
                            const target = conversations.find((c) =>
                              shareFeedback[post.id].endsWith(c.title)
                            );
                            if (target) onOpenConversation(target);
                          }}
                          className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-red-500/60 text-xs font-medium text-red-600 dark:text-red-400"
                        >
                          Open Chat
                        </button>
                      ) : null}
                    </div>

                    {/* Comments Drawer */}
                    {commentsExpanded && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                        {post.comments.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            No comments yet. Be the first to reply.
                          </p>
                        ) : (
                          <div className="max-h-44 overflow-y-auto aurix-scroll space-y-2 pr-1">
                            {post.comments.map((c) => (
                              <div key={c.id} className="flex items-start gap-2 text-xs">
                                <Avatar
                                  name={c.author.fullName}
                                  src={c.author.avatarUrl}
                                  countryCode={c.author.countryCode}
                                  size="xs"
                                />
                                <div className="flex-1 min-w-0 rounded-xl bg-slate-50 dark:bg-slate-900/80 px-2.5 py-1.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                      {c.author.fullName}
                                    </span>
                                    <span className="text-[10px] text-slate-400 shrink-0">
                                      {formatRelativeTime(c.createdAt)}
                                    </span>
                                  </div>
                                  <p className="text-slate-600 dark:text-slate-300 mt-0.5 break-words [overflow-wrap:anywhere]">
                                    {c.content}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <form
                          onSubmit={(e) => handleAddComment(e, post.id)}
                          className="flex items-center gap-2 pt-1"
                        >
                          <input
                            type="text"
                            value={commentDrafts[post.id] || ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({
                                ...prev,
                                [post.id]: e.target.value,
                              }))
                            }
                            placeholder="Write a comment..."
                            className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-transparent focus:border-red-600 text-xs focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!(commentDrafts[post.id] || '').trim() || commentBusy[post.id]}
                            aria-label="Send comment"
                            className="w-9 h-9 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white flex items-center justify-center shrink-0"
                          >
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Dedicated Create Post Modal */}
      <CreatePostModal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onPostCreated={(createdPost) => {
          setPosts((prev) => [createdPost, ...prev.filter((p) => p.id !== createdPost.id)]);
        }}
      />

      {/* Expandable Multi-Photo Lightbox Modal */}
      {lightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Expanded photo viewer"
            className="max-w-4xl w-full bg-white dark:bg-[#0F1624] rounded-2xl overflow-hidden border border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar
                  name={lightbox.post.author.fullName}
                  src={lightbox.post.author.avatarUrl}
                  countryCode={lightbox.post.author.countryCode}
                  size="xs"
                />
                <span className="text-sm font-semibold truncate">
                  {lightbox.post.author.fullName}
                </span>
                {lightbox.photos.length > 1 && (
                  <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                    {lightbox.index + 1} / {lightbox.photos.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Close photo viewer"
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              onDoubleClick={() => triggerDoubleTapLike(lightbox.post)}
              className="relative bg-black flex items-center justify-center h-[68vh] touch-manipulation select-none"
            >
              <img
                src={lightbox.photos[lightbox.index]?.url}
                alt={lightbox.post.caption || `Photo ${lightbox.index + 1}`}
                referrerPolicy="no-referrer"
                className="max-h-full max-w-full object-contain select-none"
              />
              {renderHeartBurst(lightbox.post.id)}

              {lightbox.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index - 1 + prev.photos.length) % prev.photos.length,
                            }
                          : null
                      )
                    }
                    aria-label="Previous photo"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? { ...prev, index: (prev.index + 1) % prev.photos.length }
                          : null
                      )
                    }
                    aria-label="Next photo"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center transition-colors"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            {lightbox.post.caption && (
              <div className="px-4 py-3 text-sm text-slate-700 dark:text-slate-200 border-t border-slate-100 dark:border-slate-800">
                {lightbox.post.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
