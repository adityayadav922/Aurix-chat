import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Compass,
  Film,
  Globe2,
  MessageSquare,
  Moon,
  PhoneIncoming,
  Settings,
  Sun,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { CallOverlay } from './components/CallOverlay';
import { ChatWorkspace } from './components/ChatWorkspace';
import { CountryDiscoveryView } from './components/CountryDiscoveryView';
import { CountryNavStrip } from './components/CountryNavStrip';
import { GlobalHeaderSearch } from './components/GlobalHeaderSearch';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { PostsView } from './components/PostsView';
import { ProfileSettingsView } from './components/ProfileSettingsView';
import { PublicProfileModal } from './components/PublicProfileModal';
import { WorldwideDiscoveryView } from './components/WorldwideDiscoveryView';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider, useSocket } from './context/SocketContext';
import { apiFetch } from './lib/api';
import type {
  ActiveCall,
  AuthUser,
  Conversation,
  NotificationItem,
  PublicUser,
} from './types/aurix';

type MainTab = 'chats' | 'posts' | 'country' | 'worldwide' | 'settings';

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMessage: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected UI error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 dark:bg-[#070B12] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 space-y-4 text-center shadow-xl">
            <h1 className="font-display text-lg font-bold">AURIX Chat recovered from an error</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AurixShell: React.FC = () => {
  const { user, loading, theme, setTheme, updateUserLocal } = useAuth();
  const {
    countryOnlineCounts,
    setInitialCounts,
    addListener,
    sendEvent,
  } = useSocket();

  const [activeTab, setActiveTab] = useState<MainTab>('chats');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string | null>(null);
  const [recentCountries, setRecentCountries] = useState<string[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [inspectedUser, setInspectedUser] = useState<PublicUser | null>(null);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [incomingCall, setIncomingCall] = useState<ActiveCall | null>(null);
  const statusMenuRef = useRef<HTMLDivElement>(null);

  const loadWorkspaceData = useCallback(async () => {
    if (!user) return;
    try {
      const [countriesRes, convRes, notifRes] = await Promise.all([
        apiFetch<{ counts: Record<string, number>; recentCountries: string[] }>(
          '/api/countries/online'
        ),
        apiFetch<{ conversations: Conversation[] }>('/api/conversations'),
        apiFetch<{ notifications: NotificationItem[] }>('/api/notifications'),
      ]);
      setInitialCounts(countriesRes.counts);
      setRecentCountries(countriesRes.recentCountries);
      setConversations(convRes.conversations);
      setNotifications(notifRes.notifications);
    } catch {
      // Handled gracefully
    }
  }, [user, setInitialCounts]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    if (!statusMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (statusMenuRef.current && !statusMenuRef.current.contains(e.target as Node)) {
        setStatusMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setStatusMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [statusMenuOpen]);

  const refreshConversations = useCallback(async () => {
    if (!user) return;
    const res = await apiFetch<{ conversations: Conversation[] }>('/api/conversations').catch(
      () => null
    );
    if (res) setConversations(res.conversations);
  }, [user]);

  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications').catch(
      () => null
    );
    if (res) setNotifications(res.notifications);
  }, [user]);

  const handleChangeOnlineVisibility = async (
    whoCanSeeOnline: 'everyone' | 'friends' | 'nobody'
  ) => {
    if (!user || updatingStatus) return;
    setUpdatingStatus(true);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          privacy: {
            ...user.privacy,
            whoCanSeeOnline,
          },
        }),
      });
      updateUserLocal(res.user);
      setStatusMenuOpen(false);
    } catch {
      // Handled gracefully
    } finally {
      setUpdatingStatus(false);
    }
  };

  // Listen for real-time WebSocket updates
  useEffect(() => {
    const remove = addListener((ev) => {
      if (ev.type === 'notification:new') {
        refreshNotifications();
      } else if (ev.type === 'message:new' && ev.message?.senderId !== user?.id) {
        try {
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            new Notification(ev.message.sender?.fullName || 'AURIX Chat', {
              body: ev.message.content || 'Sent an attachment',
            });
          }
        } catch {
          // Ignore browser notification errors in restricted iframes
        }
      } else if (ev.type === 'call:invite' && ev.fromUserId !== user?.id) {
        setIncomingCall({
          callId: ev.callId,
          conversationId: ev.conversationId,
          mode: ev.mode || 'video',
          initiatorId: ev.fromUserId,
          title: ev.title || 'Incoming Call',
          status: 'ringing',
          participants: ev.participants || [],
          startedAt: new Date().toISOString(),
        });
      } else if (ev.type === 'call:end' && activeCall?.callId === ev.callId) {
        setActiveCall(null);
      }
    });
    return remove;
  }, [addListener, user?.id, activeCall?.callId, refreshNotifications]);

  const handleSelectCountry = async (code: string) => {
    setSelectedCountryCode(code);
    setActiveTab('country');
    setRecentCountries((prev) => [code, ...prev.filter((c) => c !== code)].slice(0, 12));
  };

  const handleOpenDirectMessage = async (targetUserId: string) => {
    try {
      const res = await apiFetch<{ conversation: Conversation }>('/api/conversations/direct', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      await refreshConversations();
      setActiveConversationId(res.conversation.id);
      setActiveTab('chats');
    } catch {
      // Blocked or privacy restricted
    }
  };

  const handleOpenConversation = async (conv: Conversation) => {
    await refreshConversations();
    setActiveConversationId(conv.id);
    setActiveTab('chats');
  };

  const handleStartCall = (
    conv: Conversation,
    mode: 'voice' | 'video' | 'group_video'
  ) => {
    if (!user) return;
    const callId = `call_${Date.now()}`;
    const startedAt = new Date().toISOString();
    const participants = conv.members.map((m) => ({
      userId: m.userId,
      fullName: m.user.fullName,
      username: m.user.username,
      avatarUrl: m.user.avatarUrl,
      countryCode: m.user.countryCode,
      muted: false,
      videoEnabled: mode !== 'voice',
    }));

    const callObj: ActiveCall = {
      callId,
      conversationId: conv.id,
      mode,
      initiatorId: user.id,
      title: conv.title,
      status: 'active',
      participants,
      startedAt,
    };
    setActiveCall(callObj);
    sendEvent({
      type: 'call:invite',
      callId,
      conversationId: conv.id,
      mode,
      title: conv.title,
      participants,
    });
    apiFetch('/api/calls/log', {
      method: 'POST',
      body: JSON.stringify({
        callId,
        conversationId: conv.id,
        initiatorId: user.id,
        mode,
        status: 'ongoing',
        durationSec: 0,
        startedAt,
      }),
    }).catch(() => {});
  };

  const handleEndCall = async (durationSec: number) => {
    if (!activeCall) return;
    const call = activeCall;
    setActiveCall(null);
    sendEvent({
      type: 'call:end',
      callId: call.callId,
      conversationId: call.conversationId,
    });

    const endedAt = new Date().toISOString();
    await apiFetch('/api/calls/log', {
      method: 'POST',
      body: JSON.stringify({
        callId: call.callId,
        conversationId: call.conversationId,
        initiatorId: call.initiatorId,
        mode: call.mode,
        status: 'completed',
        durationSec,
        startedAt: call.startedAt,
        endedAt,
      }),
    }).catch(() => {});

    const label =
      call.mode === 'voice'
        ? 'Voice call ended'
        : call.mode === 'video'
        ? 'Video call ended'
        : 'Group video conference ended';
    await apiFetch(`/api/conversations/${call.conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        type: 'call_event',
        content: `${label} · ${durationSec}s`,
      }),
    }).catch(() => {});
    refreshConversations();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070B12] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading AURIX Chat...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const totalUnread = conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  const unreadNotifs = notifications.filter((n) => !n.read).length;

  return (
    <div className="h-screen flex flex-col bg-slate-50 dark:bg-[#070B12] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Clean 3-Zone Top Bar */}
      <header className="h-14 px-3 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B111C] flex items-center justify-between gap-3 sm:gap-4 shrink-0">
        {/* Zone 1: Brand Mark */}
        <button
          type="button"
          onClick={() => setActiveTab('chats')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <img
            src="/assets/aistudio/globe_aurix_center_clean_7fe0e047.png"
            alt="AURIX Chat"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
          />
          <span className="font-display text-base font-bold tracking-tight">
            AURIX Chat
          </span>
        </button>

        {/* Zone 2: Primary Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-5 text-sm font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('chats')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'chats'
                ? 'text-red-600 dark:text-red-400 font-semibold border-b-2 border-red-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Chats {totalUnread > 0 ? `(${totalUnread})` : ''}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'posts'
                ? 'text-red-600 dark:text-red-400 font-semibold border-b-2 border-red-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Posts
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('worldwide')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'worldwide'
                ? 'text-red-600 dark:text-red-400 font-semibold border-b-2 border-red-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Worldwide
          </button>
          <button
            type="button"
            onClick={() => {
              if (!selectedCountryCode) setSelectedCountryCode(user.countryCode || 'JP');
              setActiveTab('country');
            }}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'country'
                ? 'text-red-600 dark:text-red-400 font-semibold border-b-2 border-red-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Country Discovery
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`py-1 whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'settings'
                ? 'text-red-600 dark:text-red-400 font-semibold border-b-2 border-red-600'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Privacy & Profile
          </button>
        </nav>

        {/* Zone 3: Global Search + Right Actions */}
        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
          <GlobalHeaderSearch
            conversations={conversations}
            onlineCounts={countryOnlineCounts}
            recentCountries={recentCountries}
            onSelectCountry={handleSelectCountry}
            onSelectConversation={handleOpenConversation}
            onOpenDirectMessage={handleOpenDirectMessage}
            onInspectProfile={setInspectedUser}
          />
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            title="Notifications"
            className="relative w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Bell className="w-4 h-4" />
            {unreadNotifs > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono-num font-bold flex items-center justify-center">
                {unreadNotifs}
              </span>
            )}
          </button>

          <div className="relative" ref={statusMenuRef}>
            <button
              type="button"
              onClick={() => setStatusMenuOpen((v) => !v)}
              title="Change online status visibility"
              aria-label="Online status"
              aria-expanded={statusMenuOpen}
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 text-xs font-medium shrink-0 transition-colors"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  user.privacy.whoCanSeeOnline === 'nobody'
                    ? 'bg-slate-400'
                    : user.privacy.whoCanSeeOnline === 'friends'
                    ? 'bg-amber-500'
                    : 'bg-teal-500'
                }`}
              />
              <span className="hidden md:inline whitespace-nowrap">
                {user.privacy.whoCanSeeOnline === 'nobody'
                  ? 'Hidden'
                  : user.privacy.whoCanSeeOnline === 'friends'
                  ? 'Friends'
                  : 'Online'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
            </button>

            {statusMenuOpen && (
              <div className="absolute right-0 top-11 z-50 w-52 rounded-2xl bg-white dark:bg-[#0F1624] border border-slate-200 dark:border-slate-800 shadow-2xl p-1.5 text-xs">
                <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Online Status
                </div>
                {(
                  [
                    {
                      id: 'everyone',
                      label: 'Online',
                      desc: 'Visible to everyone',
                      dot: 'bg-teal-500',
                    },
                    {
                      id: 'friends',
                      label: 'Friends Only',
                      desc: 'Visible only to friends',
                      dot: 'bg-amber-500',
                    },
                    {
                      id: 'nobody',
                      label: 'Appear Offline',
                      desc: 'Hide online & last seen',
                      dot: 'bg-slate-400',
                    },
                  ] as const
                ).map((opt) => {
                  const active = user.privacy.whoCanSeeOnline === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={updatingStatus}
                      onClick={() => handleChangeOnlineVisibility(opt.id)}
                      className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                        active
                          ? 'bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-300'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.dot}`} />
                        <div className="min-w-0">
                          <div className="font-semibold truncate">{opt.label}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {opt.desc}
                          </div>
                        </div>
                      </div>
                      {active && <Check className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Avatar
              name={user.fullName}
              src={user.avatarUrl}
              countryCode={user.countryCode}
              isOnline={user.privacy.whoCanSeeOnline !== 'nobody'}
              size="xs"
            />
            <span className="hidden sm:inline text-xs font-semibold max-w-[110px] truncate">
              {(user.fullName || user.username || 'User').split(' ')[0]}
            </span>
          </button>
        </div>
      </header>

      {/* Top Country Navigation System (195 Countries) */}
      {(activeTab === 'chats' || activeTab === 'country') && (
        <CountryNavStrip
          selectedCountryCode={selectedCountryCode}
          recentCountries={recentCountries}
          onlineCounts={countryOnlineCounts}
          onSelectCountry={handleSelectCountry}
          onOpenWorldwide={() => setActiveTab('worldwide')}
        />
      )}

      {/* Active Workspace Viewport */}
      <div className="flex-1 flex min-h-0 overflow-hidden pb-14 lg:pb-0">
        {activeTab === 'chats' && (
          <ChatWorkspace
            conversations={conversations}
            activeConversationId={activeConversationId}
            onSelectConversation={setActiveConversationId}
            onRefreshConversations={refreshConversations}
            onStartCall={handleStartCall}
            onInspectProfile={setInspectedUser}
          />
        )}

        {activeTab === 'posts' && (
          <PostsView
            conversations={conversations}
            onOpenConversation={handleOpenConversation}
            onOpenDirectMessage={handleOpenDirectMessage}
            onInspectProfile={setInspectedUser}
          />
        )}

        {activeTab === 'country' && selectedCountryCode && (
          <CountryDiscoveryView
            countryCode={selectedCountryCode}
            liveOnlineCount={countryOnlineCounts[selectedCountryCode] || 0}
            onBack={() => setActiveTab('chats')}
            onOpenDirectMessage={handleOpenDirectMessage}
            onOpenCountryRoom={handleOpenConversation}
            onInspectProfile={setInspectedUser}
          />
        )}

        {activeTab === 'worldwide' && (
          <WorldwideDiscoveryView
            onOpenDirectMessage={handleOpenDirectMessage}
            onOpenConversation={handleOpenConversation}
            onInspectProfile={setInspectedUser}
          />
        )}

        {activeTab === 'settings' && (
          <ProfileSettingsView
            onOpenConversationById={(convId) => {
              setActiveConversationId(convId);
              setActiveTab('chats');
            }}
            onStartCallByConversationId={(convId, mode) => {
              const target = conversations.find((c) => c.id === convId);
              if (target) {
                handleStartCall(target, mode);
              }
            }}
          />
        )}
      </div>

      {/* Shared AURIX Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-[#0B111C]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center">
        <button
          type="button"
          onClick={() => setActiveTab('chats')}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            activeTab === 'chats' ? 'text-red-600 dark:text-red-400' : 'text-slate-500'
          }`}
        >
          <MessageSquare className="w-5 h-5" />
          <span>Chats</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('posts')}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            activeTab === 'posts' ? 'text-red-600 dark:text-red-400' : 'text-slate-500'
          }`}
        >
          <Film className="w-5 h-5" />
          <span>Posts</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!selectedCountryCode) setSelectedCountryCode(user.countryCode || 'JP');
            setActiveTab('country');
          }}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            activeTab === 'country' ? 'text-red-600 dark:text-red-400' : 'text-slate-500'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span>Countries</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('worldwide')}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            activeTab === 'worldwide' ? 'text-red-600 dark:text-red-400' : 'text-slate-500'
          }`}
        >
          <Globe2 className="w-5 h-5" />
          <span>Worldwide</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`flex flex-col items-center justify-center h-full text-[11px] font-medium ${
            activeTab === 'settings' ? 'text-red-600 dark:text-red-400' : 'text-slate-500'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span>Profile</span>
        </button>
      </nav>

      {/* Incoming Call Toast */}
      {incomingCall && !activeCall && (
        <div className="fixed top-16 right-4 z-50 w-80 p-4 rounded-2xl bg-slate-900 text-white border border-red-500/40 shadow-2xl space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 flex items-center justify-center">
              <PhoneIncoming className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs text-red-300">Incoming {incomingCall.mode} call</div>
              <div className="text-sm font-bold truncate">{incomingCall.title}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveCall({ ...incomingCall, status: 'active' });
                setIncomingCall(null);
              }}
              className="flex-1 h-9 rounded-xl bg-teal-600 hover:bg-teal-700 text-xs font-semibold"
            >
              Answer
            </button>
            <button
              type="button"
              onClick={() => {
                const declined = incomingCall;
                setIncomingCall(null);
                apiFetch('/api/calls/log', {
                  method: 'POST',
                  body: JSON.stringify({
                    callId: declined.callId,
                    conversationId: declined.conversationId,
                    initiatorId: declined.initiatorId,
                    mode: declined.mode,
                    status: 'declined',
                    durationSec: 0,
                    startedAt: declined.startedAt,
                    endedAt: new Date().toISOString(),
                  }),
                }).catch(() => {});
              }}
              className="flex-1 h-9 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-semibold"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Active Voice / Video Call Overlay */}
      {activeCall && <CallOverlay call={activeCall} onEndCall={handleEndCall} />}

      {/* Notifications Drawer */}
      {notifOpen && (
        <NotificationsDrawer
          notifications={notifications}
          onClose={() => setNotifOpen(false)}
          onRefresh={() => {
            refreshNotifications();
            loadWorkspaceData();
          }}
        />
      )}

      {/* Inspected User Profile Modal */}
      {inspectedUser && (
        <PublicProfileModal
          person={inspectedUser}
          onClose={() => setInspectedUser(null)}
          onMessage={handleOpenDirectMessage}
          onBlocked={() => loadWorkspaceData()}
        />
      )}
    </div>
  );
};

export default function App() {
  return (
    <RootErrorBoundary>
      <AuthProvider>
        <SocketProvider>
          <AurixShell />
        </SocketProvider>
      </AuthProvider>
    </RootErrorBoundary>
  );
}
