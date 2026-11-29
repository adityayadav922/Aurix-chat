import React, { useCallback, useEffect, useState } from 'react';
import {
  Film,
  Globe2,
  Heart,
  Image as ImageIcon,
  Lock,
  MapPin,
  MessageCircle,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { apiFetch } from '../lib/api';
import type { MediaPost, PostAudience } from '../types/aurix';

interface UserPostHistoryProps {
  userId: string;
  isSelf?: boolean;
  compact?: boolean;
}

type HistoryFilter = 'all' | 'photos' | 'videos';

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
  return new Date(ts).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

function getAudienceIcon(audience: PostAudience) {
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

export const UserPostHistory: React.FC<UserPostHistoryProps> = ({
  userId,
  isSelf = false,
  compact = false,
}) => {
  const { addListener } = useSocket();
  const [posts, setPosts] = useState<MediaPost[]>([]);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [loading, setLoading] = useState(true);
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; caption: string } | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ userId, filter });
      const res = await apiFetch<{ posts: MediaPost[] }>(`/api/posts?${params.toString()}`);
      setPosts(res.posts || []);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [userId, filter]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  useEffect(() => {
    const remove = addListener((ev) => {
      if (ev.type === 'posts:updated') {
        loadPosts();
      }
    });
    return remove;
  }, [addListener, loadPosts]);

  const handleDelete = async (postId: string) => {
    try {
      await apiFetch(`/api/posts/${postId}`, { method: 'DELETE' });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch {
      // Handled gracefully
    }
  };

  const totalLikes = posts.reduce((acc, p) => acc + p.likesCount, 0);
  const totalComments = posts.reduce((acc, p) => acc + p.commentsCount, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'all', label: 'All Posts' },
              { id: 'photos', label: 'Photos' },
              { id: 'videos', label: 'Videos' },
            ] as { id: HistoryFilter; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                filter === t.id
                  ? 'bg-red-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num flex items-center gap-2">
          <span>{posts.length} posts</span>
          <span aria-hidden="true">·</span>
          <span>{totalLikes} likes</span>
          {!compact && (
            <>
              <span aria-hidden="true">·</span>
              <span>{totalComments} comments</span>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl bg-slate-100 dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-center space-y-1">
          <ImageIcon className="w-6 h-6 text-slate-400 mx-auto" />
          <div className="text-xs font-semibold">No post history yet</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {isSelf
              ? 'Posts you publish in the Posts feed will appear here.'
              : 'This member has no visible posts yet.'}
          </p>
        </div>
      ) : (
        <div
          className={`space-y-2.5 ${
            compact ? 'max-h-56 overflow-y-auto aurix-scroll pr-1' : ''
          }`}
        >
          {posts.map((post) => {
            const firstPhoto = post.mediaItems.find((m) => m.type === 'photo');
            const firstVideo = post.mediaItems.find((m) => m.type === 'video');
            const photoCount = post.mediaItems.filter((m) => m.type === 'photo').length;
            const { label: audLabel, Icon: AudIcon } = getAudienceIcon(post.audience);

            return (
              <div
                key={post.id}
                className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-start gap-3"
              >
                {firstPhoto ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewPhoto({ url: firstPhoto.url, caption: post.caption })
                    }
                    className="relative w-16 h-16 rounded-lg overflow-hidden bg-slate-950 shrink-0 group"
                    aria-label="Preview post photo"
                  >
                    <img
                      src={firstPhoto.url}
                      alt={post.caption || 'Post thumbnail'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    {photoCount > 1 && (
                      <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/75 text-white text-[9px] font-mono-num font-bold">
                        +{photoCount - 1}
                      </span>
                    )}
                  </button>
                ) : firstVideo ? (
                  <div className="w-16 h-16 rounded-lg bg-slate-950 border border-slate-800 flex items-center justify-center text-red-400 shrink-0">
                    <Film className="w-6 h-6" />
                  </div>
                ) : null}

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                      <span>{formatRelativeTime(post.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <AudIcon className="w-3 h-3" />
                        <span>{audLabel}</span>
                      </span>
                      {post.locationLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{post.locationLabel}</span>
                        </>
                      )}
                    </div>

                    {isSelf && (
                      <button
                        type="button"
                        onClick={() => handleDelete(post.id)}
                        title="Delete post"
                        aria-label="Delete post"
                        className="text-slate-400 hover:text-red-600 dark:hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2 break-words">
                    {post.caption || (firstVideo ? 'Video post' : 'Photo post')}
                  </p>

                  <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono-num pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Heart
                        className={`w-3 h-3 ${
                          post.likedByMe ? 'fill-red-500 text-red-500' : ''
                        }`}
                      />
                      <span>{post.likesCount}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3 h-3" />
                      <span>{post.commentsCount}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Share2 className="w-3 h-3" />
                      <span>{post.sharesCount || 0}</span>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="max-w-lg w-full bg-white dark:bg-[#0F1624] rounded-2xl overflow-hidden border border-slate-800 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="text-xs font-semibold">Post Photo</span>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                aria-label="Close photo preview"
                className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[60vh]">
              <img
                src={previewPhoto.url}
                alt={previewPhoto.caption || 'Post photo'}
                referrerPolicy="no-referrer"
                className="max-h-[60vh] w-full object-contain"
              />
            </div>
            {previewPhoto.caption && (
              <div className="px-4 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                {previewPhoto.caption}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
