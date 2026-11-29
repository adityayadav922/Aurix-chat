import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Film,
  Globe2,
  Image as ImageIcon,
  Lock,
  MapPin,
  Plus,
  Send,
  SwitchCamera,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getCountry } from '../data/countries';
import { apiFetch, uploadFile } from '../lib/api';
import type { MediaPost, PostAudience } from '../types/aurix';
import { Avatar } from './Avatar';

interface CreatePostModalProps {
  open: boolean;
  onClose: () => void;
  onPostCreated: (post: MediaPost) => void;
}

interface StagedMedia {
  id: string;
  type: 'photo' | 'video';
  blob: Blob;
  name: string;
  previewUrl: string;
}

const AUDIENCE_OPTIONS: Array<{
  id: PostAudience;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'public', label: 'Public', desc: 'Anyone on AURIX', icon: Globe2 },
  { id: 'friends', label: 'Friends', desc: 'Your friends only', icon: Users },
  { id: 'country', label: 'My Country', desc: 'Local country feed', icon: MapPin },
  { id: 'private', label: 'Only Me', desc: 'Private to you', icon: Lock },
];

const MAX_PHOTOS = 6;

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  open,
  onClose,
  onPostCreated,
}) => {
  const { user } = useAuth();

  const [caption, setCaption] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [audience, setAudience] = useState<PostAudience>('public');
  const [stagedItems, setStagedItems] = useState<StagedMedia[]>([]);
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const stagedRef = useRef<StagedMedia[]>([]);
  stagedRef.current = stagedItems;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
  }, []);

  const clearAllStaged = useCallback(() => {
    setStagedItems((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  }, []);

  const handleClose = useCallback(() => {
    stopCamera();
    clearAllStaged();
    setCameraActive(false);
    setCameraError(null);
    setCaption('');
    setLocationLabel('');
    setAudience('public');
    setErrorMsg(null);
    onClose();
  }, [stopCamera, clearAllStaged, onClose]);

  useEffect(() => {
    if (!open || !cameraActive) {
      stopCamera();
      return;
    }
    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is unavailable here. Use Photo or Video upload instead.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current
            .play()
            .then(() => {
              if (!cancelled) setCameraReady(true);
            })
            .catch(() => {
              if (!cancelled) setCameraReady(true);
            });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Camera permission denied or no camera available.');
        }
      });

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, cameraActive, facingMode, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      stagedRef.current.forEach((it) => URL.revokeObjectURL(it.previewUrl));
    };
  }, [stopCamera]);

  if (!open || !user) return null;

  const hasVideo = stagedItems.some((m) => m.type === 'video');
  const photoCount = stagedItems.filter((m) => m.type === 'photo').length;
  const canAddMorePhotos = !hasVideo && photoCount < MAX_PHOTOS;
  const userCountry = getCountry(user.countryCode);

  const handleAddPhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    e.target.value = '';
    if (files.length === 0) return;
    setErrorMsg(null);

    setStagedItems((prev) => {
      const photosOnly = prev.filter((item) => {
        if (item.type === 'video') {
          URL.revokeObjectURL(item.previewUrl);
          return false;
        }
        return true;
      });
      const remaining = Math.max(0, MAX_PHOTOS - photosOnly.length);
      const next = files.slice(0, remaining).map((file, idx) => ({
        id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        type: 'photo' as const,
        blob: file,
        name: file.name || `photo_${Date.now()}_${idx}.jpg`,
        previewUrl: URL.createObjectURL(file),
      }));
      return [...photosOnly, ...next];
    });
  };

  const handleAddVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setErrorMsg('Please select a valid video file.');
      return;
    }
    setErrorMsg(null);
    clearAllStaged();
    setStagedItems([
      {
        id: `${Date.now()}_vid`,
        type: 'video',
        blob: file,
        name: file.name || `video_${Date.now()}.mp4`,
        previewUrl: URL.createObjectURL(file),
      },
    ]);
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (facingMode === 'user') {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setStagedItems((prev) => {
          const photosOnly = prev.filter((item) => {
            if (item.type === 'video') {
              URL.revokeObjectURL(item.previewUrl);
              return false;
            }
            return true;
          });
          if (photosOnly.length >= MAX_PHOTOS) return photosOnly;
          return [
            ...photosOnly,
            {
              id: `${Date.now()}_cam`,
              type: 'photo',
              blob,
              name: `camera_${Date.now()}.jpg`,
              previewUrl: URL.createObjectURL(blob),
            },
          ];
        });
        setCameraActive(false);
        stopCamera();
      },
      'image/jpeg',
      0.92
    );
  };

  const handleRemoveStaged = (id: string) => {
    setStagedItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((it) => it.id !== id);
    });
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishing) return;
    const cleanCaption = caption.trim();
    if (!cleanCaption && stagedItems.length === 0) {
      setErrorMsg('Write something or attach at least one photo or video.');
      return;
    }

    setPublishing(true);
    setErrorMsg(null);
    try {
      const uploadedItems: Array<{ type: 'photo' | 'video'; url: string }> = [];
      for (const item of stagedItems) {
        const uploaded = await uploadFile(item.blob, item.name);
        uploadedItems.push({ type: item.type, url: uploaded.url });
      }

      const res = await apiFetch<{ post: MediaPost }>('/api/posts', {
        method: 'POST',
        body: JSON.stringify({
          caption: cleanCaption,
          mediaItems: uploadedItems,
          audience,
          locationLabel: locationLabel.trim(),
          countryCode: user.countryCode,
        }),
      });
      onPostCreated(res.post);
      handleClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not publish post.');
    } finally {
      setPublishing(false);
    }
  };

  const canPublish = (caption.trim().length > 0 || stagedItems.length > 0) && !publishing;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create Post"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h2 className="font-display text-base font-bold">Create Post</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close create post modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleAddPhotos}
          className="hidden"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          onChange={handleAddVideo}
          className="hidden"
        />

        <form onSubmit={handlePublish} className="flex flex-col flex-1 min-h-0">
          <div className="p-5 overflow-y-auto aurix-scroll space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar
                  name={user.fullName}
                  src={user.avatarUrl}
                  countryCode={user.countryCode}
                  isOnline
                  showFlag
                  size="sm"
                />
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{user.fullName}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    @{user.username}
                    {userCountry ? ` · ${userCountry.name}` : ''}
                  </div>
                </div>
              </div>

              <div
                role="group"
                aria-label="Post audience"
                className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                {AUDIENCE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = audience === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAudience(opt.id)}
                      title={opt.desc}
                      aria-pressed={active}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-red-600 text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
                {errorMsg}
              </div>
            )}

            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder={`What's on your mind, ${user.fullName.split(' ')[0]}? Share a story, moment, or update...`}
              aria-label="Post text"
              className="w-full p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 focus:border-red-600 text-sm leading-relaxed focus:outline-none resize-none"
            />

            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="Add location (optional, e.g. Kyoto, Japan)"
                aria-label="Post location"
                className="w-full h-10 pl-10 pr-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 focus:border-red-600 text-xs focus:outline-none"
              />
            </div>

            {cameraActive && (
              <div className="space-y-2.5 p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <div className="relative rounded-xl overflow-hidden aspect-[4/3] bg-black flex items-center justify-center">
                  {cameraError ? (
                    <div className="p-5 text-center space-y-2.5 max-w-xs">
                      <Camera className="w-8 h-8 text-slate-500 mx-auto" />
                      <p className="text-xs text-slate-300">{cameraError}</p>
                      <button
                        type="button"
                        onClick={() => setCameraActive(false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-white"
                      >
                        Close Camera
                      </button>
                    </div>
                  ) : (
                    <>
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`w-full h-full object-cover ${
                          facingMode === 'user' ? '-scale-x-100' : ''
                        }`}
                      />
                      {!cameraReady && (
                        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/80 text-xs text-slate-300">
                          Starting camera...
                        </div>
                      )}
                    </>
                  )}
                </div>

                {!cameraError && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                      }
                      className="h-9 px-3 rounded-xl bg-slate-800 text-slate-200 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-700"
                    >
                      <SwitchCamera className="w-3.5 h-3.5" />
                      <span>Flip</span>
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCameraActive(false)}
                        className="h-9 px-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium hover:bg-slate-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!cameraReady}
                        onClick={handleCapturePhoto}
                        className="h-9 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Capture</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {hasVideo ? (
              <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800">
                <video
                  src={stagedItems[0].previewUrl}
                  controls
                  playsInline
                  className="max-h-64 w-full bg-black"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveStaged(stagedItems[0].id)}
                  aria-label="Remove video"
                  className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : stagedItems.length > 0 ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Attached photos ({photoCount}/{MAX_PHOTOS})
                  </span>
                  <button
                    type="button"
                    onClick={clearAllStaged}
                    className="text-red-600 dark:text-red-400 hover:underline font-medium"
                  >
                    Remove all
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {stagedItems.map((item) => (
                    <div
                      key={item.id}
                      className="relative aspect-square rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveStaged(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {canAddMorePhotos && (
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="aspect-square rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-red-500 hover:bg-red-50/40 dark:hover:bg-red-950/20 flex flex-col items-center justify-center gap-1 text-slate-500 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                    >
                      <Plus className="w-5 h-5" />
                      <span className="text-[11px] font-medium">Add Photo</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              !cameraActive && (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>Add media to your post</span>
                    <span>Up to {MAX_PHOTOS} photos or 1 video</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1624] hover:border-red-500 hover:bg-red-50/40 dark:hover:bg-red-950/20 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
                    >
                      <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center">
                        <ImageIcon className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-semibold">Photos</span>
                      <span className="text-[10px] text-slate-400">Multi-photo grid</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1624] hover:border-red-500 hover:bg-red-50/40 dark:hover:bg-red-950/20 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
                    >
                      <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center">
                        <Film className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-semibold">Video</span>
                      <span className="text-[10px] text-slate-400">MP4 / WebM</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCameraActive(true)}
                      className="p-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F1624] hover:border-red-500 hover:bg-red-50/40 dark:hover:bg-red-950/20 flex flex-col items-center justify-center gap-1.5 text-center transition-colors"
                    >
                      <div className="w-9 h-9 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center justify-center">
                        <Camera className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-semibold">Camera</span>
                      <span className="text-[10px] text-slate-400">Take a photo</span>
                    </button>
                  </div>
                </div>
              )
            )}
          </div>

          <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/60 dark:bg-[#0B111C]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={!canAddMorePhotos}
                onClick={() => photoInputRef.current?.click()}
                title="Attach photos"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-medium flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5 text-red-500" />
                <span>Photo</span>
              </button>
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                title="Attach video"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium flex items-center gap-1.5"
              >
                <Film className="w-3.5 h-3.5 text-red-500" />
                <span>Video</span>
              </button>
              <button
                type="button"
                disabled={hasVideo}
                onClick={() => setCameraActive((v) => !v)}
                title="Use camera"
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-xs font-medium hidden sm:flex items-center gap-1.5"
              >
                <Camera className="w-3.5 h-3.5 text-red-500" />
                <span>Camera</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={!canPublish}
              className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-sm shadow-red-600/20 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{publishing ? 'Publishing...' : 'Publish Post'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
