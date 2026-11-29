import React, { useEffect, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Download,
  Film,
  Globe2,
  KeyRound,
  Languages,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  Phone,
  Shield,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import { INTEREST_OPTIONS, WORLD_LANGUAGES } from '../data/catalog';
import { ALL_COUNTRIES } from '../data/countries';
import { useAuth } from '../context/AuthContext';
import { apiFetch, uploadFile } from '../lib/api';
import type { AuthUser, Conversation, PublicUser, ReportItem } from '../types/aurix';
import { Avatar } from './Avatar';
import { CallHistoryView } from './CallHistoryView';
import { ChatExportPanel } from './ChatExportPanel';
import { UserPostHistory } from './UserPostHistory';

interface ProfileSettingsViewProps {
  onStartCallByConversationId?: (
    conversationId: string,
    mode: 'voice' | 'video' | 'group_video'
  ) => void;
  onOpenConversationById?: (conversationId: string) => void;
}

export const ProfileSettingsView: React.FC<ProfileSettingsViewProps> = ({
  onStartCallByConversationId,
  onOpenConversationById,
}) => {
  const { user, theme, setTheme, updateUserLocal, logout } = useAuth();
  const [section, setSection] = useState<
    'profile' | 'posts' | 'calls' | 'privacy' | 'language' | 'chats' | 'security'
  >('profile');

  // Profile form state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [username, setUsername] = useState(user?.username || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [countryCode, setCountryCode] = useState(user?.countryCode || 'US');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [coverUrl, setCoverUrl] = useState(user?.coverUrl || '');
  const [nativeLanguage, setNativeLanguage] = useState(user?.nativeLanguage || 'en');
  const [learningLanguages, setLearningLanguages] = useState<string[]>(user?.learningLanguages || []);
  const [interests, setInterests] = useState<string[]>(user?.interests || []);
  const [website, setWebsite] = useState(user?.socialLinks?.website || '');
  const [xHandle, setXHandle] = useState(user?.socialLinks?.x || '');

  // Privacy state
  const [privacy, setPrivacy] = useState(
    user?.privacy || {
      showCountry: true,
      allowDiscovery: true,
      whoCanMessage: 'everyone' as const,
      whoCanSeeOnline: 'everyone' as const,
      whoCanSendFriendRequests: 'everyone' as const,
    }
  );

  // Language state
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferredLanguage || 'en');
  const [autoTranslate, setAutoTranslate] = useState(Boolean(user?.autoTranslate));

  // Security state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [totpSetup, setTotpSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<PublicUser[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedExportConvId, setSelectedExportConvId] = useState<string>('');

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (user?.privacy) {
      setPrivacy(user.privacy);
    }
  }, [user?.privacy]);

  useEffect(() => {
    if (section === 'security') {
      apiFetch<{ users: PublicUser[] }>('/api/blocks')
        .then((r) => setBlockedUsers(r.users))
        .catch(() => {});
      apiFetch<{ reports: ReportItem[] }>('/api/reports')
        .then((r) => setReports(r.reports))
        .catch(() => {});
    } else if (section === 'chats') {
      apiFetch<{ conversations: Conversation[] }>('/api/conversations')
        .then((r) => {
          const list = r.conversations || [];
          setConversations(list);
          if (list.length > 0) {
            setSelectedExportConvId((prev) =>
              prev && list.some((c) => c.id === prev) ? prev : list[0].id
            );
          }
        })
        .catch(() => {});
    }
  }, [section]);

  if (!user) return null;

  const saveProfile = async (overrides: Record<string, unknown> = {}) => {
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          username,
          bio,
          countryCode,
          avatarUrl,
          coverUrl,
          nativeLanguage,
          learningLanguages,
          interests,
          socialLinks: { website, x: xHandle },
          preferredLanguage,
          autoTranslate,
          privacy,
          ...overrides,
        }),
      });
      updateUserLocal(res.user);
      setStatusMsg('Settings saved.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const up = await uploadFile(file);
      if (target === 'avatar') {
        setAvatarUrl(up.url);
        await saveProfile({ avatarUrl: up.url });
      } else {
        setCoverUrl(up.url);
        await saveProfile({ coverUrl: up.url });
      }
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const toggleInterest = (item: string) => {
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const toggleLearningLang = (code: string) => {
    setLearningLanguages((prev) =>
      prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]
    );
  };

  const sendOtp = async () => {
    setErrorMsg(null);
    const res = await apiFetch<{ message: string }>('/api/auth/otp/send', { method: 'POST' });
    setOtpSent(true);
    setStatusMsg(res.message);
  };

  const verifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ code: otpCode }),
      });
      updateUserLocal(res.user);
      setOtpSent(false);
      setOtpCode('');
      setStatusMsg('Email verified and verification badge activated.');
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const setup2FA = async () => {
    const res = await apiFetch<{ secret: string; otpauthUri: string }>('/api/auth/2fa/setup', {
      method: 'POST',
    });
    setTotpSetup(res);
  };

  const verify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode }),
      });
      updateUserLocal(res.user);
      setTotpSetup(null);
      setTotpCode('');
      setStatusMsg('Two-factor authentication is now enabled.');
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const disable2FA = async () => {
    const res = await apiFetch<{ user: AuthUser }>('/api/auth/2fa/disable', { method: 'POST' });
    updateUserLocal(res.user);
    setStatusMsg('Two-factor authentication disabled.');
  };

  const regenerateRecovery = async () => {
    const res = await apiFetch<{ recoveryCode: string }>('/api/auth/recovery-code/regenerate', {
      method: 'POST',
    });
    setNewRecoveryCode(res.recoveryCode);
  };

  const unblockUser = async (id: string) => {
    await apiFetch(`/api/users/${id}/block`, { method: 'DELETE' });
    setBlockedUsers((prev) => prev.filter((u) => u.id !== id));
  };

  return (
    <div className="flex-1 overflow-y-auto aurix-scroll p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight">
              Profile, Privacy & Security
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Customize your global identity, country discovery visibility, translation preferences, and security.
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 text-xs font-semibold flex items-center gap-2 self-start"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
          {[
            { id: 'profile', label: 'Profile & Identity', icon: UserCheck },
            { id: 'posts', label: 'Post History', icon: Film },
            { id: 'calls', label: 'Call History', icon: Phone },
            { id: 'privacy', label: 'Privacy & Discovery', icon: Globe2 },
            { id: 'language', label: 'Language & Theme', icon: Languages },
            { id: 'chats', label: 'Chat Settings & Export', icon: MessageSquare },
            { id: 'security', label: 'Security & Moderation', icon: ShieldCheck },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSection(t.id as any);
                  setStatusMsg(null);
                  setErrorMsg(null);
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  section === t.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {statusMsg && (
          <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/30 text-teal-700 dark:text-teal-300 text-xs font-medium">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-300 text-xs font-medium">
            {errorMsg}
          </div>
        )}

        {/* SECTION 1: PROFILE */}
        {section === 'profile' && (
          <div className="space-y-6 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Cover Image */}
            <div className="relative h-40 bg-slate-900">
              <img
                src={coverUrl || '/src/assets/images/cover_global_horizon.jpg'}
                alt="Profile cover"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <label className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/60 hover:bg-black/80 text-white text-xs font-medium cursor-pointer flex items-center gap-1.5">
                <Camera className="w-3.5 h-3.5" />
                <span>Change Cover</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleImageUpload(e, 'cover')}
                  className="hidden"
                />
              </label>
            </div>

            <div className="px-6 pb-6 space-y-5">
              <div className="flex items-end justify-between -mt-10 relative z-10">
                <div className="relative">
                  <Avatar name={fullName || user.fullName} src={avatarUrl} size="xl" />
                  <label className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-red-600 text-white flex items-center justify-center cursor-pointer ring-2 ring-white dark:ring-[#0F1624]">
                    <Camera className="w-3.5 h-3.5" />
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, 'avatar')}
                      className="hidden"
                    />
                  </label>
                </div>

                {user.verified && (
                  <span className="text-xs font-medium text-red-600 dark:text-red-400 flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Verified Account</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-slate-500">Full Name</span>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-500">Username</span>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-xs font-medium text-slate-500">Biography</span>
                  <textarea
                    rows={2}
                    maxLength={280}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    className="mt-1 w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-500">
                    Selected Country (Manual — Never GPS)
                  </span>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    {ALL_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-500">Native Language</span>
                  <select
                    value={nativeLanguage}
                    onChange={(e) => setNativeLanguage(e.target.value)}
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  >
                    {WORLD_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name} ({l.nativeName})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-500">Website URL</span>
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-500">Social Handle</span>
                  <input
                    type="text"
                    value={xHandle}
                    onChange={(e) => setXHandle(e.target.value)}
                    placeholder="@username"
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                  />
                </label>
              </div>

              <div>
                <span className="text-xs font-medium text-slate-500 block mb-2">
                  Languages You Are Learning
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {WORLD_LANGUAGES.slice(0, 14).map((l) => {
                    const active = learningLanguages.includes(l.code);
                    return (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => toggleLearningLang(l.code)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {l.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="text-xs font-medium text-slate-500 block mb-2">Interests</span>
                <div className="flex flex-wrap gap-1.5">
                  {INTEREST_OPTIONS.map((item) => {
                    const active = interests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleInterest(item)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-teal-600 text-white border-teal-600'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => saveProfile()}
                className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                {saving ? 'Saving...' : 'Save Profile Changes'}
              </button>
            </div>
          </div>
        )}

        {/* Inline Post History preview right under Profile & Identity */}
        {section === 'profile' && (
          <div className="p-6 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Film className="w-5 h-5 text-red-500" />
                <div>
                  <h2 className="font-display text-base font-bold">Your Post History</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Photos, videos, and updates you have shared on AURIX.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSection('posts')}
                className="text-xs font-semibold text-red-600 dark:text-red-400 hover:underline"
              >
                View Full History
              </button>
            </div>
            <UserPostHistory userId={user.id} isSelf compact />
          </div>
        )}

        {/* SECTION 1B: FULL POST HISTORY */}
        {section === 'posts' && (
          <div className="p-6 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <Film className="w-5 h-5 text-red-500" />
              <div>
                <h2 className="font-display text-base font-bold">Post History</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage and review every photo, multi-photo gallery, and video you have posted.
                </p>
              </div>
            </div>
            <UserPostHistory userId={user.id} isSelf />
          </div>
        )}

        {/* SECTION 1C: CALL HISTORY */}
        {section === 'calls' && (
          <div className="p-6 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-2">
              <Phone className="w-5 h-5 text-red-500" />
              <div>
                <h2 className="font-display text-base font-bold">Call History</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Log of past voice, video, and group calls including caller details, timestamps, and durations.
                </p>
              </div>
            </div>
            <CallHistoryView
              onStartCallByConversationId={onStartCallByConversationId}
              onOpenConversationById={onOpenConversationById}
            />
          </div>
        )}

        {/* SECTION 2: PRIVACY */}
        {section === 'privacy' && (
          <div className="p-6 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="p-3.5 rounded-xl bg-teal-500/10 border border-teal-500/25 text-xs text-teal-700 dark:text-teal-300">
              Location Privacy Guarantee: AURIX never accesses your GPS coordinates or reveals your
              precise location. Country discovery strictly uses your manually chosen country.
            </div>

            <label className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-sm font-semibold">Show My Selected Country</div>
                <div className="text-xs text-slate-500">
                  Display your chosen country flag on your profile and messages.
                </div>
              </div>
              <input
                type="checkbox"
                checked={privacy.showCountry}
                onChange={(e) => setPrivacy({ ...privacy, showCountry: e.target.checked })}
                className="w-5 h-5 accent-red-600"
              />
            </label>

            <label className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-sm font-semibold">Appear in Country & Worldwide Discovery</div>
                <div className="text-xs text-slate-500">
                  Allow people browsing your selected country to discover your profile while online.
                </div>
              </div>
              <input
                type="checkbox"
                checked={privacy.allowDiscovery}
                onChange={(e) => setPrivacy({ ...privacy, allowDiscovery: e.target.checked })}
                className="w-5 h-5 accent-red-600"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
              <label className="block">
                <span className="text-xs font-medium text-slate-500">Who Can Message Me</span>
                <select
                  value={privacy.whoCanMessage}
                  onChange={(e) =>
                    setPrivacy({ ...privacy, whoCanMessage: e.target.value as any })
                  }
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                >
                  <option value="everyone">Everyone</option>
                  <option value="friends">Friends Only</option>
                  <option value="nobody">Nobody</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-500">Who Can See Online Status</span>
                <select
                  value={privacy.whoCanSeeOnline}
                  onChange={(e) =>
                    setPrivacy({ ...privacy, whoCanSeeOnline: e.target.value as any })
                  }
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                >
                  <option value="everyone">Everyone</option>
                  <option value="friends">Friends Only</option>
                  <option value="nobody">Nobody</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-500">Who Can Send Friend Requests</span>
                <select
                  value={privacy.whoCanSendFriendRequests}
                  onChange={(e) =>
                    setPrivacy({ ...privacy, whoCanSendFriendRequests: e.target.value as any })
                  }
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                >
                  <option value="everyone">Everyone</option>
                  <option value="friends_of_friends">Friends of Friends</option>
                  <option value="nobody">Nobody</option>
                </select>
              </label>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => saveProfile()}
              className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
            >
              {saving ? 'Saving...' : 'Save Privacy Controls'}
            </button>
          </div>
        )}

        {/* SECTION 3: LANGUAGE & THEME */}
        {section === 'language' && (
          <div className="p-6 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-sm font-semibold">Interface Appearance</div>
                <div className="text-xs text-slate-500">
                  Switch seamlessly between Light Mode and Dark Mode.
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${
                    theme === 'light'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 ${
                    theme === 'dark'
                      ? 'bg-slate-800 text-white shadow-xs'
                      : 'text-slate-500'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>
            </div>

            <label className="block">
              <span className="text-xs font-medium text-slate-500">
                Preferred Translation Language
              </span>
              <select
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
              >
                {WORLD_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center justify-between gap-4 py-2">
              <div>
                <div className="text-sm font-semibold">Automatic Real-Time Message Translation</div>
                <div className="text-xs text-slate-500">
                  Automatically translate incoming messages into your preferred language.
                </div>
              </div>
              <input
                type="checkbox"
                checked={autoTranslate}
                onChange={(e) => setAutoTranslate(e.target.checked)}
                className="w-5 h-5 accent-red-600"
              />
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => saveProfile()}
              className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
            >
              {saving ? 'Saving...' : 'Save Language Preferences'}
            </button>
          </div>
        )}

        {/* SECTION 4: CHAT SETTINGS & HISTORY EXPORT */}
        {section === 'chats' && (
          <div className="space-y-5">
            <div className="p-6 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex items-center gap-2">
                <Download className="w-5 h-5 text-red-500" />
                <div>
                  <h2 className="font-display text-base font-bold">
                    Export Conversation History
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Download any conversation as structured JSON or readable plain text with UTC timestamps and formatted messages.
                  </p>
                </div>
              </div>

              {conversations.length === 0 ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                  No conversations available to export yet.
                </div>
              ) : (
                <>
                  <label className="block">
                    <span className="text-xs font-medium text-slate-500">
                      Select Conversation
                    </span>
                    <select
                      value={selectedExportConvId}
                      onChange={(e) => setSelectedExportConvId(e.target.value)}
                      className="mt-1 w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                    >
                      {conversations.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} ({c.type})
                        </option>
                      ))}
                    </select>
                  </label>

                  {selectedExportConvId && (
                    <ChatExportPanel
                      conversationId={selectedExportConvId}
                      conversationTitle={
                        conversations.find((c) => c.id === selectedExportConvId)?.title ||
                        'Conversation'
                      }
                    />
                  )}
                </>
              )}
            </div>

            <div className="p-6 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
              <h2 className="font-display text-base font-bold">Default Chat Preferences</h2>
              <label className="flex items-center justify-between gap-4 py-1">
                <div>
                  <div className="text-sm font-semibold">Automatic Real-Time Message Translation</div>
                  <div className="text-xs text-slate-500">
                    Automatically translate incoming chat messages into your preferred language.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoTranslate}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setAutoTranslate(next);
                    saveProfile({ autoTranslate: next });
                  }}
                  className="w-5 h-5 accent-red-600"
                />
              </label>
            </div>
          </div>
        )}

        {/* SECTION 5: SECURITY & MODERATION */}
        {section === 'security' && (
          <div className="space-y-5">
            {/* Email OTP Verification */}
            <div className="p-5 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold flex items-center gap-2">
                    <Shield className="w-4 h-4 text-red-500" />
                    <span>Email & Account Verification (OTP)</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {user.email} · {user.emailVerified ? 'Verified' : 'Unverified'}
                  </div>
                </div>
                {!user.emailVerified && (
                  <button
                    type="button"
                    onClick={sendOtp}
                    className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
                  >
                    Send OTP Code
                  </button>
                )}
              </div>

              {otpSent && (
                <form onSubmit={verifyOtp} className="flex items-center gap-2 pt-2">
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit OTP from Notifications"
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-mono-num"
                  />
                  <button
                    type="submit"
                    className="h-10 px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold"
                  >
                    Verify OTP
                  </button>
                </form>
              )}
            </div>

            {/* Two-Factor Authentication */}
            <div className="p-5 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold flex items-center gap-2">
                    <Lock className="w-4 h-4 text-teal-500" />
                    <span>Two-Factor Authentication (TOTP Authenticator)</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {user.twoFactorEnabled
                      ? 'Enabled — 6-digit authenticator code required on sign-in.'
                      : 'Add an extra layer of account protection.'}
                  </div>
                </div>
                {user.twoFactorEnabled ? (
                  <button
                    type="button"
                    onClick={disable2FA}
                    className="px-3.5 py-2 rounded-xl border border-red-500/40 text-red-600 dark:text-red-400 text-xs font-semibold"
                  >
                    Disable 2FA
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={setup2FA}
                    className="px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold"
                  >
                    Enable 2FA
                  </button>
                )}
              </div>

              {totpSetup && (
                <form onSubmit={verify2FA} className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    Add this secret key to Google Authenticator, 1Password, or Authy, then enter
                    the 6-digit code below:
                  </div>
                  <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 font-mono-num text-sm font-bold tracking-wider">
                    {totpSetup.secret}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={totpCode}
                      onChange={(e) => setTotpCode(e.target.value)}
                      placeholder="6-digit authenticator code"
                      className="flex-1 h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-mono-num"
                    />
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold"
                    >
                      Activate 2FA
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Recovery Code */}
            <div className="p-5 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-500" />
                    <span>Account Recovery Code</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Generate a fresh single-use recovery code for password resets.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={regenerateRecovery}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Generate New Code
                </button>
              </div>
              {newRecoveryCode && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 font-mono-num text-sm font-bold tracking-wider">
                  {newRecoveryCode}
                </div>
              )}
            </div>

            {/* Blocked Users & Moderation Reports */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="font-display text-sm font-bold">
                  Blocked Users ({blockedUsers.length})
                </h3>
                {blockedUsers.length === 0 ? (
                  <p className="text-xs text-slate-500">You have not blocked anyone.</p>
                ) : (
                  <div className="space-y-2">
                    {blockedUsers.map((bu) => (
                      <div key={bu.id} className="flex items-center justify-between text-xs">
                        <span className="font-medium">{bu.fullName} (@{bu.username})</span>
                        <button
                          type="button"
                          onClick={() => unblockUser(bu.id)}
                          className="text-red-600 dark:text-red-400 font-semibold"
                        >
                          Unblock
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5 bg-white dark:bg-[#0F1624] rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                <h3 className="font-display text-sm font-bold">
                  Submitted Reports ({reports.length})
                </h3>
                {reports.length === 0 ? (
                  <p className="text-xs text-slate-500">No moderation reports submitted.</p>
                ) : (
                  <div className="space-y-2">
                    {reports.map((r) => (
                      <div
                        key={r.id}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs"
                      >
                        <div className="font-semibold">
                          @{r.targetUsername || 'user'} · {r.reason}
                        </div>
                        <div className="text-slate-500 mt-0.5">Status: {r.status}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
