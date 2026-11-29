import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Image as ImageIcon,
  RotateCcw,
  Send,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';

interface GalleryCameraModalProps {
  conversationTitle: string;
  onClose: () => void;
  onSendPhoto: (blob: Blob, filename: string, caption: string) => Promise<void>;
}

export const GalleryCameraModal: React.FC<GalleryCameraModalProps> = ({
  conversationTitle,
  onClose,
  onSendPhoto,
}) => {
  const [mode, setMode] = useState<'camera' | 'library'>('camera');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoFilename, setPhotoFilename] = useState<string>('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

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

  const clearPreview = useCallback(() => {
    setPhotoBlob(null);
    setPhotoFilename('');
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setSendError(null);
  }, []);

  // Start / restart live camera stream when in camera mode without a previewed photo
  useEffect(() => {
    if (mode !== 'camera' || previewUrl) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setCameraReady(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera API is unavailable in this browser. You can upload or capture a photo below.');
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
          setCameraError(
            'Camera access was blocked or no camera was detected. Allow camera permission or choose a photo from your device.'
          );
        }
      });

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [mode, facingMode, previewUrl, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
      clearPreview();
    };
  }, [stopCamera, clearPreview]);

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
        const url = URL.createObjectURL(blob);
        setPhotoBlob(blob);
        setPhotoFilename(`photo_${Date.now()}.jpg`);
        setPreviewUrl(url);
        stopCamera();
      },
      'image/jpeg',
      0.92
    );
  };

  const handleFileChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setSendError('Please select a valid image file.');
      return;
    }
    clearPreview();
    setPhotoBlob(file);
    setPhotoFilename(file.name || `photo_${Date.now()}.jpg`);
    setPreviewUrl(URL.createObjectURL(file));
    e.target.value = '';
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoBlob || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await onSendPhoto(photoBlob, photoFilename || `photo_${Date.now()}.jpg`, caption.trim());
      stopCamera();
      clearPreview();
      onClose();
    } catch (err: any) {
      setSendError(err?.message || 'Could not send photo.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label="Gallery and Camera Photo Capture"
        className="w-full max-w-lg bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <ImageIcon className="w-5 h-5 text-red-500 shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-sm sm:text-base font-bold truncate">
                Gallery & Camera
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Share a photo to {conversationTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close gallery"
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher when no photo is staged */}
        {!previewUrl && (
          <div className="px-5 pt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode('camera')}
              className={`flex-1 h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                mode === 'camera'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Camera className="w-4 h-4" />
              <span>Take Photo</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('library')}
              className={`flex-1 h-9 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                mode === 'library'
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Upload className="w-4 h-4" />
              <span>Photo Library</span>
            </button>
          </div>
        )}

        <input
          ref={libraryInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChosen}
          className="hidden"
        />
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChosen}
          className="hidden"
        />

        {/* Body */}
        <div className="p-5 overflow-y-auto aurix-scroll space-y-4">
          {sendError && (
            <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300">
              {sendError}
            </div>
          )}

          {previewUrl ? (
            <form onSubmit={handleSend} className="space-y-4">
              <div className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                <img
                  src={previewUrl}
                  alt="Captured preview"
                  className="max-h-[320px] w-full object-contain"
                />
              </div>

              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Add a caption (optional)..."
                className="w-full h-10 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:border-red-600 text-sm focus:outline-none"
              />

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={clearPreview}
                  className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Retake / Change</span>
                </button>

                <button
                  type="submit"
                  disabled={sending}
                  className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Sending Photo...' : 'Send Photo'}</span>
                </button>
              </div>
            </form>
          ) : mode === 'camera' ? (
            <div className="space-y-3">
              <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 aspect-[4/3] flex items-center justify-center">
                {cameraError ? (
                  <div className="p-6 text-center space-y-3 max-w-sm">
                    <Camera className="w-9 h-9 text-slate-500 mx-auto" />
                    <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => nativeCameraInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>Device Camera</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => libraryInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose Image</span>
                      </button>
                    </div>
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
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-xs text-slate-300">
                        Starting camera...
                      </div>
                    )}
                  </>
                )}
              </div>

              {!cameraError && (
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                    }
                    className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <SwitchCamera className="w-4 h-4" />
                    <span>Flip Camera</span>
                  </button>

                  <button
                    type="button"
                    disabled={!cameraReady}
                    onClick={handleCapturePhoto}
                    className="h-11 px-6 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-red-600/20"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Take Photo</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="p-8 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-center space-y-3">
              <ImageIcon className="w-10 h-10 text-red-500 mx-auto" />
              <div>
                <p className="text-sm font-semibold">Select a photo from your device</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Supports PNG, JPG, GIF, and WebP images.
                </p>
              </div>
              <button
                type="button"
                onClick={() => libraryInputRef.current?.click()}
                className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Browse Gallery</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
