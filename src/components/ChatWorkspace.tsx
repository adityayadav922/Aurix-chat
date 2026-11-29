import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  Globe2,
  Image as ImageIcon,
  Languages,
  Lock,
  MessageSquarePlus,
  Paperclip,
  Phone,
  Pin,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react';
import { AURIX_STICKERS } from '../data/catalog';
import { getCountry } from '../data/countries';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { apiFetch, uploadFile } from '../lib/api';
import { formatLastSeen, getEffectivePresence } from '../lib/presence';
import type { ChatFolder, Conversation, Message, PublicUser, QuickReplyResult } from '../types/aurix';
import { Avatar } from './Avatar';
import { CallHistoryView } from './CallHistoryView';
import { ChatExportPanel } from './ChatExportPanel';
import { GalleryCameraModal } from './GalleryCameraModal';
import { MessageBubble } from './MessageBubble';
import { NewChatModal } from './NewChatModal';
import { VoiceRecorder } from './VoiceRecorder';

interface ChatWorkspaceProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (convId: string | null) => void;
  onRefreshConversations: () => void;
  onStartCall: (conv: Conversation, mode: 'voice' | 'video' | 'group_video') => void;
  onInspectProfile: (person: PublicUser) => void;
}

const FOLDERS: { id: ChatFolder; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'direct', label: 'Direct' },
  { id: 'groups', label: 'Groups' },
  { id: 'channels', label: 'Channels' },
  { id: 'countries', label: 'Countries' },
  { id: 'archived', label: 'Archived' },
];

export const ChatWorkspace: React.FC<ChatWorkspaceProps> = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  onRefreshConversations,
  onStartCall,
  onInspectProfile,
}) => {
  const { user, updateUserLocal } = useAuth();
  const {
    addListener,
    subscribeRoom,
    unsubscribeRoom,
    sendTyping,
    sendMarkRead,
    typingByConv,
    presenceByUserId,
  } = useSocket();

  const [sidebarView, setSidebarView] = useState<'chats' | 'calls'>('chats');
  const [folder, setFolder] = useState<ChatFolder>('all');
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [globalResults, setGlobalResults] = useState<Message[]>([]);
  const [newChatOpen, setNewChatOpen] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [composerText, setComposerText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editingMsg, setEditingMsg] = useState<Message | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<Message | null>(null);
  const [reportingMsg, setReportingMsg] = useState<Message | null>(null);
  const [reportReason, setReportReason] = useState('Spam or Scam');
  const [reportDetails, setReportDetails] = useState('');

  const [inChatSearchOpen, setInChatSearchOpen] = useState(false);
  const [inChatSearch, setInChatSearch] = useState('');
  const [stickerOpen, setStickerOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [safetyModalOpen, setSafetyModalOpen] = useState(false);
  const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
  const [disappearingMenuOpen, setDisappearingMenuOpen] = useState(false);
  const [voiceRecorderActive, setVoiceRecorderActive] = useState(false);

  const [quickReplies, setQuickReplies] = useState<QuickReplyResult | null>(null);
  const [loadingQuickReplies, setLoadingQuickReplies] = useState(false);
  const [quickRepliesError, setQuickRepliesError] = useState<string | null>(null);
  const [dismissedQuickReplyMsgId, setDismissedQuickReplyMsgId] = useState<string | null>(null);
  const lastQuickReplyMsgIdRef = useRef<string | null>(null);

  const [sendError, setSendError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<number | null>(null);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) || null,
    [conversations, activeConversationId]
  );

  // Filter conversations by folder & search
  const filteredConversations = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (folder === 'archived') {
        if (!c.archived) return false;
      } else {
        if (c.archived) return false;
        if (folder === 'unread' && c.unreadCount === 0) return false;
        if (folder === 'direct' && c.type !== 'direct') return false;
        if (folder === 'groups' && c.type !== 'group') return false;
        if (folder === 'channels' && c.type !== 'community' && c.type !== 'broadcast') return false;
        if (folder === 'countries' && c.type !== 'country') return false;
      }

      if (q) {
        const matchTitle = c.title.toLowerCase().includes(q);
        const matchLast = c.lastMessage?.content?.toLowerCase().includes(q);
        return matchTitle || Boolean(matchLast);
      }
      return true;
    });
  }, [conversations, folder, sidebarSearch]);

  // Global message search when typing in sidebar
  useEffect(() => {
    if (sidebarSearch.trim().length < 2) {
      setGlobalResults([]);
      return;
    }
    const timer = window.setTimeout(() => {
      apiFetch<{ results: Message[] }>(
        `/api/messages/search?q=${encodeURIComponent(sidebarSearch.trim())}`
      )
        .then((res) => setGlobalResults(res.results))
        .catch(() => {});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [sidebarSearch]);

  const loadMessages = useCallback(async (convId: string) => {
    setLoadingMessages(true);
    setSendError(null);
    try {
      const res = await apiFetch<{ messages: Message[] }>(
        `/api/conversations/${convId}/messages`
      );
      setMessages(res.messages);
      onRefreshConversations();
    } catch (err: any) {
      setSendError(err?.message || 'Could not load messages.');
    } finally {
      setLoadingMessages(false);
    }
  }, [onRefreshConversations]);

  useEffect(() => {
    setQuickReplies(null);
    setQuickRepliesError(null);
    setDismissedQuickReplyMsgId(null);
    lastQuickReplyMsgIdRef.current = null;

    if (!activeConversationId) {
      setMessages([]);
      return;
    }
    subscribeRoom(activeConversationId);
    loadMessages(activeConversationId);

    return () => {
      sendTyping(activeConversationId, false);
      unsubscribeRoom(activeConversationId);
    };
  }, [activeConversationId, loadMessages, sendTyping, subscribeRoom, unsubscribeRoom]);

  // Real-time WebSocket message & read-receipt events
  useEffect(() => {
    const remove = addListener((ev) => {
      if (ev.type === 'message:new' && ev.message) {
        if (ev.conversationId === activeConversationId) {
          setMessages((prev) =>
            prev.some((m) => m.id === ev.message.id) ? prev : [...prev, ev.message]
          );
          if (ev.message.senderId !== user?.id) {
            sendMarkRead(ev.conversationId);
          }
        }
        onRefreshConversations();
      } else if (ev.type === 'message:updated' && ev.message) {
        if (ev.conversationId === activeConversationId) {
          setMessages((prev) =>
            prev.map((m) => (m.id === ev.message.id ? ev.message : m))
          );
        }
        onRefreshConversations();
      } else if (ev.type === 'conversation:read' && ev.conversationId && ev.userId && ev.readAt) {
        if (ev.conversationId === activeConversationId && ev.userId !== user?.id) {
          setMessages((prev) =>
            prev.map((m) => {
              if (m.createdAt <= ev.readAt && m.senderId !== ev.userId) {
                const existing = m.readBy || [];
                if (existing.includes(ev.userId)) {
                  return m.isRead ? m : { ...m, isRead: true };
                }
                return {
                  ...m,
                  readBy: [...existing, ev.userId],
                  isRead: true,
                };
              }
              return m;
            })
          );
        }
        onRefreshConversations();
      } else if (ev.type === 'message:expired') {
        if (ev.conversationId === activeConversationId) {
          setMessages((prev) => prev.filter((m) => m.id !== ev.messageId));
        }
        onRefreshConversations();
      } else if (ev.type === 'conversation:updated') {
        onRefreshConversations();
      }
    });
    return remove;
  }, [addListener, activeConversationId, onRefreshConversations, sendMarkRead, user?.id]);

  const activeTypingCount = activeConversationId
    ? typingByConv[activeConversationId]?.length || 0
    : 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end', inline: 'nearest' });
  }, [messages.length, activeConversationId, activeTypingCount]);

  const displayedMessages = useMemo(() => {
    if (!inChatSearch.trim()) return messages;
    const q = inChatSearch.trim().toLowerCase();
    return messages.filter((m) => m.content.toLowerCase().includes(q));
  }, [messages, inChatSearch]);

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.pinned && !m.deletedForEveryone),
    [messages]
  );

  const handleTypingChange = (val: string) => {
    setComposerText(val);
    if (!activeConversationId) return;
    if (typingTimeoutRef.current) window.clearTimeout(typingTimeoutRef.current);
    if (!val.trim()) {
      sendTyping(activeConversationId, false);
      return;
    }
    sendTyping(activeConversationId, true);
    typingTimeoutRef.current = window.setTimeout(() => {
      sendTyping(activeConversationId, false);
    }, 1800);
  };

  const fetchQuickReplies = useCallback(
    async (convId: string, force = false) => {
      if (!convId) return;
      setLoadingQuickReplies(true);
      setQuickRepliesError(null);
      if (force) setDismissedQuickReplyMsgId(null);
      try {
        const res = await apiFetch<QuickReplyResult>(`/api/conversations/${convId}/quick-replies`, {
          method: 'POST',
        });
        setQuickReplies(res);
      } catch (err: any) {
        setQuickReplies(null);
        setQuickRepliesError(err?.message || 'Could not generate AI quick replies.');
      } finally {
        setLoadingQuickReplies(false);
      }
    },
    []
  );

  // Auto-generate Gemini Quick Replies when latest visible message is incoming
  useEffect(() => {
    if (!activeConversationId || loadingMessages || messages.length === 0) return;
    const canReplyHere =
      activeConv?.type !== 'broadcast' ||
      activeConv.members.some((m) => m.userId === user?.id && m.role === 'admin');
    if (!canReplyHere) return;

    const latest = [...messages].reverse().find((m) => !m.deletedForEveryone && m.type !== 'call_event');
    if (!latest || latest.senderId === user?.id) {
      return;
    }
    if (
      latest.id === lastQuickReplyMsgIdRef.current ||
      latest.id === dismissedQuickReplyMsgId
    ) {
      return;
    }
    lastQuickReplyMsgIdRef.current = latest.id;
    fetchQuickReplies(activeConversationId);
  }, [
    activeConversationId,
    activeConv,
    loadingMessages,
    messages,
    user?.id,
    dismissedQuickReplyMsgId,
    fetchQuickReplies,
  ]);

  const sendTextMessage = async (textToSend: string) => {
    if (!activeConversationId || !textToSend.trim()) return;
    setSendError(null);
    const res = await apiFetch<{ message: Message }>(
      `/api/conversations/${activeConversationId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({
          type: 'text',
          content: textToSend.trim(),
          replyToId: replyTo?.id,
        }),
      }
    );
    setMessages((prev) =>
      prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
    );
    setComposerText('');
    setReplyTo(null);
    setQuickReplies(null);
    sendTyping(activeConversationId, false);
    onRefreshConversations();
  };

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversationId || !composerText.trim()) return;
    setSendError(null);

    try {
      if (editingMsg) {
        const res = await apiFetch<{ message: Message }>(`/api/messages/${editingMsg.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ content: composerText.trim() }),
        });
        setMessages((prev) => prev.map((m) => (m.id === res.message.id ? res.message : m)));
        setEditingMsg(null);
        setComposerText('');
        return;
      }

      await sendTextMessage(composerText);
    } catch (err: any) {
      setSendError(err.message || 'Could not send message');
    }
  };

  const handleTapQuickReply = async (replyText: string) => {
    try {
      await sendTextMessage(replyText);
    } catch (err: any) {
      setSendError(err?.message || 'Could not send quick reply.');
    }
  };

  const handleSendSticker = async (glyph: string, label: string) => {
    if (!activeConversationId) return;
    setStickerOpen(false);
    try {
      const res = await apiFetch<{ message: Message }>(
        `/api/conversations/${activeConversationId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: 'sticker',
            content: glyph,
            mediaName: label,
            replyToId: replyTo?.id,
          }),
        }
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setReplyTo(null);
      onRefreshConversations();
    } catch (err: any) {
      setSendError(err.message);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConversationId) return;
    setUploading(true);
    setSendError(null);
    try {
      const uploaded = await uploadFile(file);
      const msgType = uploaded.mimetype.startsWith('image/')
        ? 'image'
        : uploaded.mimetype.startsWith('video/')
        ? 'video'
        : uploaded.mimetype.startsWith('audio/')
        ? 'voice'
        : 'document';

      const res = await apiFetch<{ message: Message }>(
        `/api/conversations/${activeConversationId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: msgType,
            content: '',
            mediaUrl: uploaded.url,
            mediaName: uploaded.name,
            mediaSize: uploaded.size,
            replyToId: replyTo?.id,
          }),
        }
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setReplyTo(null);
      onRefreshConversations();
    } catch (err: any) {
      setSendError(err.message || 'File upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendVoiceClip = async (
    audioBlob: Blob,
    durationSec: number,
    filename: string
  ) => {
    if (!activeConversationId) return;
    setSendError(null);
    setUploading(true);
    try {
      const uploaded = await uploadFile(audioBlob, filename);
      const res = await apiFetch<{ message: Message }>(
        `/api/conversations/${activeConversationId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: 'voice',
            content: '',
            mediaUrl: uploaded.url,
            mediaName: 'Voice message',
            mediaSize: uploaded.size,
            durationSec: Math.max(1, durationSec),
            replyToId: replyTo?.id,
          }),
        }
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setReplyTo(null);
      onRefreshConversations();
    } catch (err: any) {
      setSendError(err?.message || 'Could not send voice clip.');
      throw err;
    } finally {
      setUploading(false);
    }
  };

  const handleSendGalleryPhoto = async (
    blob: Blob,
    filename: string,
    caption: string
  ) => {
    if (!activeConversationId) return;
    setSendError(null);
    setUploading(true);
    try {
      const uploaded = await uploadFile(blob, filename);
      const res = await apiFetch<{ message: Message }>(
        `/api/conversations/${activeConversationId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            type: 'image',
            content: caption,
            mediaUrl: uploaded.url,
            mediaName: uploaded.name || filename,
            mediaSize: uploaded.size,
            replyToId: replyTo?.id,
          }),
        }
      );
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      setReplyTo(null);
      onRefreshConversations();
    } catch (err: any) {
      setSendError(err?.message || 'Could not send photo.');
      throw err;
    } finally {
      setUploading(false);
    }
  };

  const handleReact = async (msgId: string, emoji: string) => {
    try {
      const res = await apiFetch<{ message: Message }>(`/api/messages/${msgId}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      setMessages((prev) => prev.map((m) => (m.id === msgId ? res.message : m)));
    } catch (err: any) {
      setSendError(err?.message || 'Could not update reaction.');
    }
  };

  const handleDelete = async (msg: Message, forEveryone: boolean) => {
    try {
      await apiFetch(`/api/messages/${msg.id}?forEveryone=${forEveryone}`, {
        method: 'DELETE',
      });
      if (forEveryone) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? { ...m, deletedForEveryone: true, content: 'This message was deleted' }
              : m
          )
        );
      } else {
        setMessages((prev) => prev.filter((m) => m.id !== msg.id));
      }
    } catch (err: any) {
      setSendError(err?.message || 'Could not delete message.');
    }
  };

  const handleTogglePin = async (msg: Message) => {
    try {
      const res = await apiFetch<{ message: Message }>(`/api/messages/${msg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ pinned: !msg.pinned }),
      });
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? res.message : m)));
    } catch (err: any) {
      setSendError(err?.message || 'Could not pin message.');
    }
  };

  const handleForwardTo = async (targetConvId: string) => {
    if (!forwardingMsg) return;
    try {
      await apiFetch(`/api/conversations/${targetConvId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          type: forwardingMsg.type,
          content: forwardingMsg.content,
          mediaUrl: forwardingMsg.mediaUrl,
          mediaName: forwardingMsg.mediaName,
          mediaSize: forwardingMsg.mediaSize,
          durationSec: forwardingMsg.durationSec,
          forwardedFromId: forwardingMsg.id,
        }),
      });
      setForwardingMsg(null);
      onSelectConversation(targetConvId);
    } catch (err: any) {
      setSendError(err?.message || 'Could not forward message.');
    }
  };

  const handleToggleAutoTranslate = async () => {
    if (!user) return;
    try {
      const res = await apiFetch<{ user: any }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ autoTranslate: !user.autoTranslate }),
      });
      updateUserLocal(res.user);
    } catch (err: any) {
      setSendError(err?.message || 'Could not update translation preference.');
    }
  };

  const handleSetDisappearing = async (seconds: number) => {
    if (!activeConv) return;
    setDisappearingMenuOpen(false);
    try {
      await apiFetch(`/api/conversations/${activeConv.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ disappearingSeconds: seconds }),
      });
      onRefreshConversations();
    } catch (err: any) {
      setSendError(err?.message || 'Could not update disappearing timer.');
    }
  };

  const handleToggleConvSetting = async (patch: { muted?: boolean; archived?: boolean }) => {
    if (!activeConv) return;
    try {
      await apiFetch(`/api/conversations/${activeConv.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onRefreshConversations();
    } catch (err: any) {
      setSendError(err?.message || 'Could not update conversation settings.');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingMsg) return;
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: reportingMsg.senderId,
          targetMessageId: reportingMsg.id,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      setReportingMsg(null);
      setReportDetails('');
    } catch (err: any) {
      setSendError(err?.message || 'Could not submit report.');
    }
  };

  const activeTyping = activeConversationId ? typingByConv[activeConversationId] || [] : [];
  const otherMember =
    activeConv?.type === 'direct'
      ? activeConv.members.find((m) => m.userId !== user?.id)?.user
      : undefined;
  const otherMemberPresence = otherMember
    ? getEffectivePresence(
        otherMember.id,
        otherMember.isOnline,
        otherMember.lastSeen,
        presenceByUserId
      )
    : null;
  const convCountry = getCountry(activeConv?.countryCode);
  const canPost =
    activeConv?.type !== 'broadcast' ||
    activeConv.members.some((m) => m.userId === user?.id && m.role === 'admin');

  return (
    <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden relative">
      {/* Left Conversation List Pane */}
      <aside
        className={`${
          activeConversationId ? 'hidden lg:flex' : 'flex'
        } w-full lg:w-[340px] xl:w-[370px] flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B111C] min-h-0 relative`}
      >
        <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
          {/* Chats | Call History Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setSidebarView('chats')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                sidebarView === 'chats'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>Chats</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarView('calls')}
              className={`h-8 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                sidebarView === 'calls'
                  ? 'bg-white dark:bg-slate-800 text-red-600 dark:text-red-400 shadow-xs'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call History</span>
            </button>
          </div>

          {sidebarView === 'chats' && (
            <>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="Search chats, rooms, or messages..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-transparent focus:border-red-600 text-sm focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {FOLDERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFolder(f.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                      folder === f.id
                        ? 'bg-red-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {sidebarView === 'calls' ? (
          <div className="flex-1 overflow-y-auto aurix-scroll p-3">
            <CallHistoryView
              compact
              onOpenConversationById={(convId) => {
                setSidebarView('chats');
                onSelectConversation(convId);
              }}
              onStartCallByConversationId={(convId, mode) => {
                const conv = conversations.find((c) => c.id === convId);
                if (conv) onStartCall(conv, mode);
              }}
            />
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto aurix-scroll divide-y divide-slate-100 dark:divide-slate-800/60">
          {filteredConversations.map((conv) => {
            const isSelected = conv.id === activeConversationId;
            const other =
              conv.type === 'direct'
                ? conv.members.find((m) => m.userId !== user?.id)?.user
                : undefined;
            const c = getCountry(conv.countryCode);
            const typingList = typingByConv[conv.id] || [];
            const otherPresence = other
              ? getEffectivePresence(other.id, other.isOnline, other.lastSeen, presenceByUserId)
              : null;

            return (
              <div
                key={conv.id}
                className={`group flex items-center gap-3 px-3.5 py-3 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-red-50/80 dark:bg-red-950/35'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-900/60'
                }`}
                onClick={() => onSelectConversation(conv.id)}
              >
                {conv.type === 'country' && c ? (
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-2xl shrink-0">
                    {c.flag}
                  </div>
                ) : (
                  <Avatar
                    name={conv.title}
                    src={conv.avatarUrl || other?.avatarUrl}
                    countryCode={conv.countryCode}
                    isOnline={otherPresence?.isOnline}
                    showFlag={conv.type === 'direct'}
                    size="md"
                  />
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-semibold truncate">{conv.title}</span>
                      {otherPresence?.isOnline && (
                        <span
                          className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 shrink-0"
                          title="Online now"
                        >
                          · Online
                        </span>
                      )}
                      {conv.type === 'broadcast' && (
                        <Radio className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      )}
                      {conv.type === 'community' && (
                        <Globe2 className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                      )}
                      {conv.type === 'group' && (
                        <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                    </div>
                    <span className="text-[11px] font-mono-num text-slate-400 shrink-0">
                      {conv.lastMessage
                        ? new Date(conv.lastMessage.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : ''}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                      {typingList.length > 0 ? (
                        <span className="text-teal-600 dark:text-teal-400 font-medium">
                          {typingList[0].fullName.split(' ')[0]} is typing...
                        </span>
                      ) : conv.lastMessage ? (
                        <>
                          {conv.lastMessage.senderId === user?.id && !conv.lastMessage.deletedForEveryone && (
                            conv.lastMessage.isRead || (conv.lastMessage.readBy && conv.lastMessage.readBy.length > 0) ? (
                              <CheckCheck className="w-3.5 h-3.5 text-teal-500 shrink-0" aria-label="Read" />
                            ) : (
                              <Check className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-label="Sent" />
                            )
                          )}
                          <span className="truncate">
                            {conv.lastMessage.deletedForEveryone
                              ? 'Message deleted'
                              : conv.lastMessage.type === 'voice'
                              ? 'Voice message'
                              : conv.lastMessage.type === 'image'
                              ? 'Photo'
                              : conv.lastMessage.type === 'video'
                              ? 'Video'
                              : conv.lastMessage.type === 'document'
                              ? `File: ${conv.lastMessage.mediaName}`
                              : conv.lastMessage.content}
                          </span>
                        </>
                      ) : (
                        conv.description || 'Start the conversation'
                      )}
                    </p>

                    <div className="flex items-center gap-1 shrink-0">
                      {conv.muted && <BellOff className="w-3 h-3 text-slate-400" />}
                      {conv.unreadCount > 0 && (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-600 text-white text-[11px] font-mono-num font-semibold flex items-center justify-center">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  title={conv.archived ? 'Unarchive' : 'Archive chat'}
                  onClick={(e) => {
                    e.stopPropagation();
                    apiFetch(`/api/conversations/${conv.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ archived: !conv.archived }),
                    })
                      .then(onRefreshConversations)
                      .catch((err: any) => setSendError(err?.message || 'Could not update chat.'));
                  }}
                  className="opacity-0 group-hover:opacity-100 w-7 h-7 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center text-slate-400"
                >
                  <Archive className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}

          {globalResults.length > 0 && (
            <div className="p-3 bg-slate-50 dark:bg-slate-900/50 space-y-2">
              <div className="text-[11px] font-semibold text-slate-500">
                Matching Messages ({globalResults.length})
              </div>
              {globalResults.slice(0, 6).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectConversation(m.conversationId)}
                  className="w-full p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left text-xs hover:border-red-500"
                >
                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                    {m.sender?.fullName}
                  </div>
                  <div className="text-slate-500 truncate">{m.content}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        )}

        {/* Floating New-Chat Button */}
        {sidebarView === 'chats' && (
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            title="New Chat, Group, or Channel"
            className="absolute bottom-5 right-5 w-12 h-12 rounded-2xl bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/25 flex items-center justify-center transition-transform hover:scale-105"
          >
            <MessageSquarePlus className="w-5 h-5" />
          </button>
        )}
      </aside>

      {/* Center Active Chat Viewport */}
      {activeConv ? (
        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-slate-50 dark:bg-[#070B12]">
          {/* Chat Header */}
          <header className="h-16 px-2.5 sm:px-5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B111C] flex items-center justify-between gap-2 sm:gap-3 shrink-0 min-w-0">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onSelectConversation(null)}
                className="lg:hidden w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center shrink-0"
                aria-label="Back to chats"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => otherMember && onInspectProfile(otherMember)}
                className="flex items-center gap-3 min-w-0 text-left"
              >
                {activeConv.type === 'country' && convCountry ? (
                  <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-2xl shrink-0">
                    {convCountry.flag}
                  </div>
                ) : (
                  <Avatar
                    name={activeConv.title}
                    src={activeConv.avatarUrl || otherMember?.avatarUrl}
                    countryCode={activeConv.countryCode}
                    isOnline={otherMemberPresence?.isOnline}
                    showFlag={activeConv.type === 'direct'}
                    size="sm"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="font-display text-sm sm:text-base font-bold truncate">
                      {activeConv.title}
                    </h2>
                    {activeConv.encrypted && (
                      <Lock className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeTyping.length > 0 ? (
                      <span className="text-teal-600 dark:text-teal-400 font-medium">
                        {activeTyping.length === 1
                          ? `${activeTyping[0].fullName.split(' ')[0]} · Typing...`
                          : `${activeTyping.map((t) => t.fullName.split(' ')[0]).join(', ')} · Typing...`}
                      </span>
                    ) : activeConv.type === 'direct' ? (
                      otherMemberPresence?.isOnline ? (
                        <span className="inline-flex items-center gap-1.5 text-teal-600 dark:text-teal-400 font-medium">
                          <span className="w-1.5 h-1.5 rounded-full bg-teal-500 shrink-0" />
                          <span>Online</span>
                        </span>
                      ) : (
                        <span>{formatLastSeen(otherMemberPresence?.lastSeen)}</span>
                      )
                    ) : (
                      `${activeConv.members.length} participants · ${activeConv.type}`
                    )}
                  </div>
                </div>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleAutoTranslate}
                title={user?.autoTranslate ? 'Auto-Translate ON' : 'Auto-Translate OFF'}
                className={`h-9 px-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  user?.autoTranslate
                    ? 'border-red-500 bg-red-500/10 text-red-600 dark:text-red-400'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Languages className="w-4 h-4" />
                <span className="hidden xl:inline">
                  {user?.autoTranslate ? 'Auto-Translate On' : 'Translate'}
                </span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDisappearingMenuOpen((v) => !v)}
                  title="Disappearing messages timer"
                  className={`h-9 px-2.5 rounded-xl border text-xs font-medium flex items-center gap-1 ${
                    activeConv.disappearingSeconds > 0
                      ? 'border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  {activeConv.disappearingSeconds > 0 && (
                    <span className="font-mono-num text-[11px]">
                      {activeConv.disappearingSeconds >= 3600
                        ? `${Math.round(activeConv.disappearingSeconds / 3600)}h`
                        : activeConv.disappearingSeconds >= 60
                        ? `${Math.round(activeConv.disappearingSeconds / 60)}m`
                        : `${activeConv.disappearingSeconds}s`}
                    </span>
                  )}
                </button>

                {disappearingMenuOpen && (
                  <div className="absolute right-0 top-11 z-30 w-44 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl py-1 text-xs">
                    <div className="px-3 py-1.5 font-semibold text-slate-500 border-b border-slate-100 dark:border-slate-800">
                      Disappearing Timer
                    </div>
                    {[
                      { label: 'Off', sec: 0 },
                      { label: '30 seconds', sec: 30 },
                      { label: '5 minutes', sec: 300 },
                      { label: '24 hours', sec: 86400 },
                    ].map((opt) => (
                      <button
                        key={opt.sec}
                        type="button"
                        onClick={() => handleSetDisappearing(opt.sec)}
                        className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between"
                      >
                        <span>{opt.label}</span>
                        {activeConv.disappearingSeconds === opt.sec && (
                          <Check className="w-3.5 h-3.5 text-red-500" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setInChatSearchOpen((v) => !v)}
                title="Search inside chat"
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Search className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setSafetyModalOpen(true)}
                title="Encryption & Safety Verification"
                className="hidden sm:flex w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 items-center justify-center text-teal-600 dark:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ShieldCheck className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setChatSettingsOpen(true)}
                title="Chat Settings & Export History"
                aria-label="Chat settings and export history"
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onStartCall(activeConv, 'voice')}
                title="Start Voice Call"
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Phone className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  onStartCall(
                    activeConv,
                    activeConv.type === 'direct' ? 'video' : 'group_video'
                  )
                }
                title="Start Video Call / Conference"
                className="w-9 h-9 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center"
              >
                <Video className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* In-chat Search Bar */}
          {inChatSearchOpen && (
            <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B111C] flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={inChatSearch}
                onChange={(e) => setInChatSearch(e.target.value)}
                placeholder="Search messages in this conversation..."
                autoFocus
                className="flex-1 bg-transparent text-sm focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  setInChatSearch('');
                  setInChatSearchOpen(false);
                }}
                className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                Close
              </button>
            </div>
          )}

          {/* Pinned Messages Banner */}
          {pinnedMessages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const target = pinnedMessages[pinnedMessages.length - 1];
                document
                  .getElementById(`msg-${target.id}`)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
              }}
              className="w-full min-w-0 px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-amber-50/70 dark:bg-amber-950/20 flex items-center justify-between gap-2 text-xs text-left hover:bg-amber-100/60 dark:hover:bg-amber-950/30 transition-colors shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Pin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span className="font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                  Pinned ({pinnedMessages.length}):
                </span>
                <span className="truncate text-slate-700 dark:text-slate-200">
                  {pinnedMessages[pinnedMessages.length - 1].content}
                </span>
              </div>
              <span className="text-[11px] text-amber-600 dark:text-amber-400 shrink-0">
                Jump
              </span>
            </button>
          )}

          {/* Messages Feed */}
          <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden aurix-scroll p-3 sm:p-5 space-y-3">
            {loadingMessages ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-14 w-2/3 rounded-2xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse"
                  />
                ))}
              </div>
            ) : displayedMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <Lock className="w-8 h-8 text-slate-400 mb-2" />
                <p className="text-sm font-medium">
                  {inChatSearch ? 'No matching messages found' : 'No messages yet — say hello!'}
                </p>
              </div>
            ) : (
              displayedMessages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  isOwn={msg.senderId === user?.id}
                  currentUserId={user?.id}
                  preferredLanguage={user?.preferredLanguage || 'en'}
                  autoTranslate={Boolean(user?.autoTranslate)}
                  onReply={(m) => {
                    setEditingMsg(null);
                    setReplyTo(m);
                  }}
                  onForward={(m) => setForwardingMsg(m)}
                  onEdit={(m) => {
                    setReplyTo(null);
                    setEditingMsg(m);
                    setComposerText(m.content);
                  }}
                  onDelete={handleDelete}
                  onTogglePin={handleTogglePin}
                  onReact={handleReact}
                  onReport={(m) => setReportingMsg(m)}
                  onJumpToMessage={(id) =>
                    document
                      .getElementById(`msg-${id}`)
                      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
                  }
                />
              ))
            )}

            {/* Real-Time Typing Indicator Bubble in Chat Feed */}
            {activeTyping.length > 0 && (
              <div
                aria-live="polite"
                className="flex items-center gap-2 pt-1 min-w-0"
              >
                <div className="inline-flex items-center gap-2 max-w-full px-3.5 py-2 rounded-2xl rounded-bl-md bg-white dark:bg-[#131C2E] border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 shadow-xs">
                  <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-bounce" />
                  </span>
                  <span className="font-medium truncate">
                    {activeTyping.length === 1
                      ? `${activeTyping[0].fullName.split(' ')[0]} · Typing...`
                      : `${activeTyping.map((t) => t.fullName.split(' ')[0]).join(', ')} · Typing...`}
                  </span>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Composer Area */}
          {canPost ? (
            <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B111C] p-2.5 sm:p-4 space-y-2 relative min-w-0 shrink-0">
              {sendError && (
                <div className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300 flex items-center justify-between gap-2 min-w-0">
                  <span className="min-w-0 break-words">{sendError}</span>
                  <button type="button" onClick={() => setSendError(null)} className="shrink-0">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {(replyTo || editingMsg) && (
                <div className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs min-w-0">
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-red-600 dark:text-red-400 block truncate">
                      {editingMsg ? 'Editing message' : `Replying to ${replyTo?.sender?.fullName}`}
                    </span>
                    <div className="truncate text-slate-500">
                      {editingMsg ? editingMsg.content : replyTo?.content || replyTo?.type}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTo(null);
                      setEditingMsg(null);
                      if (editingMsg) setComposerText('');
                    }}
                    className="p-1 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {stickerOpen && (
                <div className="absolute bottom-20 left-4 z-30 w-72 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold">AURIX Stickers</span>
                    <button type="button" onClick={() => setStickerOpen(false)}>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {AURIX_STICKERS.map((stk) => (
                      <button
                        key={stk.id}
                        type="button"
                        onClick={() => handleSendSticker(stk.glyph, stk.label)}
                        className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center gap-0.5"
                      >
                        <span className="text-2xl">{stk.glyph}</span>
                        <span className="text-[10px] text-slate-500 truncate w-full text-center">
                          {stk.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Gemini AI Quick Replies Strip */}
              {!voiceRecorderActive && !editingMsg && (loadingQuickReplies || quickReplies || quickRepliesError) && (
                <div className="flex items-center gap-1.5 flex-wrap pt-0.5 min-w-0">
                  {loadingQuickReplies ? (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <Sparkles className="w-3.5 h-3.5 text-red-500 animate-pulse shrink-0" />
                      <span>Generating smart replies...</span>
                    </div>
                  ) : quickRepliesError ? (
                    <div className="flex items-center justify-between gap-2 w-full px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-700 dark:text-amber-300">
                      <span className="truncate">{quickRepliesError}</span>
                      <button
                        type="button"
                        onClick={() => setQuickRepliesError(null)}
                        aria-label="Dismiss quick reply error"
                        className="shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : quickReplies ? (
                    <>
                      <span
                        title={`Detected sentiment: ${quickReplies.sentiment}`}
                        className="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>{quickReplies.sentiment}</span>
                      </span>

                      {quickReplies.replies.map((replyText, idx) => (
                        <button
                          key={`${quickReplies.basedOnMessageId}_${idx}`}
                          type="button"
                          onClick={() => handleTapQuickReply(replyText)}
                          className="px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-red-500/60 hover:bg-red-50 dark:hover:bg-red-950/35 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors max-w-full truncate"
                        >
                          {replyText}
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => activeConversationId && fetchQuickReplies(activeConversationId, true)}
                        title="Refresh quick replies"
                        aria-label="Refresh quick replies"
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setDismissedQuickReplyMsgId(quickReplies.basedOnMessageId);
                          setQuickReplies(null);
                        }}
                        title="Hide quick replies"
                        aria-label="Hide quick replies"
                        className="w-7 h-7 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </>
                  ) : null}
                </div>
              )}

              <form onSubmit={handleSendText} className="flex items-center gap-1.5 sm:gap-2 w-full min-w-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.csv,.zip"
                  onChange={handleFileUpload}
                  className="hidden"
                />

                {!voiceRecorderActive && (
                  <>
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      title="Attach photo, video, or document"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => {
                        setStickerOpen(false);
                        setGalleryOpen(true);
                      }}
                      title="Gallery & Camera"
                      aria-label="Gallery"
                      className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-red-50 dark:hover:bg-red-950/35 hover:border-red-500/50 hover:text-red-600 dark:hover:text-red-400 flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 text-xs font-medium shrink-0 transition-colors"
                    >
                      <ImageIcon className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">Gallery</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStickerOpen((v) => !v)}
                      title="Stickers"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0"
                    >
                      <Smile className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={loadingQuickReplies || messages.length === 0}
                      onClick={() => activeConversationId && fetchQuickReplies(activeConversationId, true)}
                      title="Suggest AI Quick Replies"
                      aria-label="Suggest quick replies"
                      className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-red-50 dark:hover:bg-red-950/35 hover:border-red-500/50 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-40 flex items-center justify-center text-slate-500 shrink-0 transition-colors"
                    >
                      <Sparkles className="w-4 h-4" />
                    </button>

                    <input
                      type="text"
                      value={composerText}
                      onChange={(e) => handleTypingChange(e.target.value)}
                      onBlur={() => {
                        if (activeConversationId) sendTyping(activeConversationId, false);
                      }}
                      placeholder={
                        uploading
                          ? 'Uploading attachment...'
                          : `Message ${activeConv.title}...`
                      }
                      className="flex-1 min-w-0 h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-transparent focus:border-red-600 text-sm focus:outline-none"
                    />
                  </>
                )}

                {composerText.trim() && !voiceRecorderActive ? (
                  <button
                    type="submit"
                    disabled={!composerText.trim()}
                    aria-label="Send message"
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shrink-0 disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                ) : (
                  <VoiceRecorder
                    key={activeConversationId || 'none'}
                    disabled={uploading}
                    onActiveChange={setVoiceRecorderActive}
                    onSend={handleSendVoiceClip}
                    onError={(msg) => setSendError(msg)}
                  />
                )}
              </form>
            </div>
          ) : (
            <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B111C] p-3 text-center text-xs text-slate-500">
              Broadcast Channel · Only channel admins can publish posts. You can react and translate messages.
            </div>
          )}
        </main>
      ) : (
        <main className="hidden lg:flex flex-1 flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-[#070B12]">
          <img
            src="/assets/aistudio/globe_aurix_center_clean_7fe0e047.png"
            alt="AURIX Chat"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover mb-4 border border-slate-200 dark:border-slate-800"
          />
          <h2 className="font-display text-xl font-bold">Select a conversation</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-1 mb-5">
            Choose a chat from the left, select any of the 195 countries above to meet online
            people, or start a new conversation.
          </p>
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center gap-2"
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>Start New Conversation</span>
          </button>
        </main>
      )}

      {/* New Chat / Group / Channel Modal */}
      {newChatOpen && (
        <NewChatModal
          onClose={() => setNewChatOpen(false)}
          onConversationCreated={(conv) => {
            onRefreshConversations();
            onSelectConversation(conv.id);
          }}
        />
      )}

      {/* Gallery & Camera Photo Capture Modal */}
      {galleryOpen && activeConv && (
        <GalleryCameraModal
          conversationTitle={activeConv.title}
          onClose={() => setGalleryOpen(false)}
          onSendPhoto={handleSendGalleryPhoto}
        />
      )}

      {/* Forward Message Modal */}
      {forwardingMsg && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold">Forward Message To</h3>
              <button type="button" onClick={() => setForwardingMsg(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto aurix-scroll space-y-1.5">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => handleForwardTo(c.id)}
                  className="w-full p-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between text-left text-sm"
                >
                  <span className="truncate font-medium">{c.title}</span>
                  <span className="text-xs text-red-600 dark:text-red-400">Send</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Encryption Safety Fingerprint Modal */}
      {safetyModalOpen && activeConv && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-500" />
                <h3 className="font-display text-base font-bold">Encryption & Safety</h3>
              </div>
              <button type="button" onClick={() => setSafetyModalOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Messages and calls in this conversation are protected with encrypted transport and
              verified session keys. Compare this safety number with your contact to verify identity:
            </p>
            <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center font-mono-num text-base font-bold tracking-widest">
              {activeConv.safetyNumber}
            </div>
            <button
              type="button"
              onClick={() => setSafetyModalOpen(false)}
              className="w-full h-10 rounded-xl bg-red-600 text-white text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Chat Settings & Export History Modal */}
      {chatSettingsOpen && activeConv && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto aurix-scroll bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2 min-w-0">
                <SlidersHorizontal className="w-5 h-5 text-red-500 shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold truncate">Chat Settings</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {activeConv.title} · {activeConv.type}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChatSettingsOpen(false)}
                aria-label="Close chat settings"
                className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Conversation Controls */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Conversation Preferences
              </h4>

              <div className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800/80">
                <div>
                  <div className="text-sm font-medium">Disappearing Messages</div>
                  <div className="text-xs text-slate-500">
                    Automatically expire new messages after a set duration.
                  </div>
                </div>
                <select
                  value={activeConv.disappearingSeconds}
                  onChange={(e) => handleSetDisappearing(Number(e.target.value))}
                  aria-label="Disappearing messages timer"
                  className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium"
                >
                  <option value={0}>Off</option>
                  <option value={30}>30 seconds</option>
                  <option value={300}>5 minutes</option>
                  <option value={86400}>24 hours</option>
                </select>
              </div>

              <label className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800/80 cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Mute Notifications</div>
                  <div className="text-xs text-slate-500">
                    Silence message alerts for this conversation.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={activeConv.muted}
                  onChange={(e) => handleToggleConvSetting({ muted: e.target.checked })}
                  className="w-4 h-4 accent-red-600"
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800/80 cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Archive Chat</div>
                  <div className="text-xs text-slate-500">
                    Move this conversation to your Archived folder.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={activeConv.archived}
                  onChange={(e) => handleToggleConvSetting({ archived: e.target.checked })}
                  className="w-4 h-4 accent-red-600"
                />
              </label>

              <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
                <div>
                  <div className="text-sm font-medium">Auto-Translate Messages</div>
                  <div className="text-xs text-slate-500">
                    Automatically translate incoming messages into your language.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(user?.autoTranslate)}
                  onChange={handleToggleAutoTranslate}
                  className="w-4 h-4 accent-red-600"
                />
              </label>
            </div>

            {/* Export Conversation History */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Export Conversation History
              </h4>
              <ChatExportPanel
                conversationId={activeConv.id}
                conversationTitle={activeConv.title}
                compact
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setChatSettingsOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Message Modal */}
      {reportingMsg && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Report Message</h3>
              <button type="button" onClick={() => setReportingMsg(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
            >
              <option>Spam or Scam</option>
              <option>Harassment or Abuse</option>
              <option>Impersonation</option>
              <option>Inappropriate Content</option>
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Optional context for moderation review..."
              className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingMsg(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium border border-slate-200 dark:border-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 text-white"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
