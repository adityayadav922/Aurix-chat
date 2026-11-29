import React, { useState } from 'react';
import { ArrowRight, Globe2, KeyRound, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { ALL_COUNTRIES } from '../data/countries';
import { WORLD_LANGUAGES } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

type Mode = 'signin' | 'register' | 'recover';

export const AuthScreen: React.FC = () => {
  const { loginDemo, loginWithCredentials, registerAccount, theme, setTheme } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needsTwoFactor, setNeedsTwoFactor] = useState(false);

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [countryCode, setCountryCode] = useState('JP');
  const [nativeLanguage, setNativeLanguage] = useState('en');

  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [issuedRecoveryCode, setIssuedRecoveryCode] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await loginWithCredentials(
        email,
        password,
        needsTwoFactor ? twoFactorCode : undefined
      );
      if (res.requiresTwoFactor) {
        setNeedsTwoFactor(true);
      }
    } catch (err: any) {
      setError(err.message || 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await registerAccount({
        email,
        password,
        username,
        fullName,
        countryCode,
        nativeLanguage,
      });
      setIssuedRecoveryCode(res.recoveryCode);
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; newRecoveryCode: string }>('/api/auth/recover', {
        method: 'POST',
        body: JSON.stringify({ email, recoveryCode, newPassword }),
      });
      setNotice(
        `Password updated. Save your new recovery code: ${res.newRecoveryCode}`
      );
      setMode('signin');
    } catch (err: any) {
      setError(err.message || 'Recovery failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = async (account: 'aria' | 'mateo') => {
    setError(null);
    setBusy(true);
    try {
      await loginDemo(account);
    } catch (err: any) {
      setError(err.message || 'Could not launch profile');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070B12] text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Left Brand & Editorial Showcase */}
      <div className="lg:w-1/2 relative overflow-hidden bg-slate-900 text-white p-8 lg:p-14 flex flex-col justify-between min-h-[300px] lg:min-h-screen">
        <img
          src="/src/assets/images/cover_global_horizon.jpg"
          alt="Global city horizon at dusk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#070B12] via-[#070B12]/70 to-slate-900/50" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/globe_aurix_center_clean_7fe0e047.png"
              alt="AURIX Chat emblem"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover border border-white/15"
            />
            <span className="font-display text-xl font-bold tracking-tight whitespace-nowrap">
              AURIX Chat
            </span>
          </div>

          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-white/15 bg-white/10 hover:bg-white/20 transition-colors whitespace-nowrap"
          >
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>

        <div className="relative z-10 my-10 max-w-xl">
          <p className="text-xs font-medium tracking-wide text-red-300 mb-3">
            195 Sovereign Countries · Real-Time Translation · Encrypted Calls
          </p>
          <h1
            className="font-display text-3xl lg:text-5xl font-bold tracking-tight leading-[1.12] mb-5"
            style={{ textWrap: 'balance' }}
          >
            Communicate across every border without language barriers.
          </h1>
          <p className="text-slate-300 text-base leading-relaxed max-w-lg">
            Explore live country discovery rooms, share 24-hour Notes with music, host encrypted
            voice and video conferences, and translate conversations instantly.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-6 pt-6 border-t border-white/15 max-w-lg">
          <div>
            <div className="font-mono-num text-2xl font-semibold text-white">195</div>
            <div className="text-xs text-slate-300 mt-1">Country Rooms</div>
          </div>
          <div>
            <div className="font-mono-num text-2xl font-semibold text-white">30+</div>
            <div className="text-xs text-slate-300 mt-1">AI Languages</div>
          </div>
          <div>
            <div className="font-mono-num text-2xl font-semibold text-white">E2EE</div>
            <div className="text-xs text-slate-300 mt-1">Private Chats</div>
          </div>
        </div>
      </div>

      {/* Right Authentication & Quick Access Panel */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md space-y-6">
          {issuedRecoveryCode && (
            <div className="p-4 rounded-xl border border-teal-500/40 bg-teal-500/10 text-sm">
              <div className="font-semibold text-teal-600 dark:text-teal-300 mb-1">
                Save Your Recovery Code
              </div>
              <p className="text-slate-600 dark:text-slate-300 text-xs mb-2">
                Store this code safely to recover your account if you forget your password:
              </p>
              <code className="font-mono-num text-base font-bold tracking-wider block">
                {issuedRecoveryCode}
              </code>
            </div>
          )}

          {/* Segmented Mode Switcher */}
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'signin'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('recover');
                setError(null);
              }}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                mode === 'recover'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Recovery
            </button>
          </div>

          {error && (
            <div className="p-3 rounded-xl border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-300 text-sm">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-xl border border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300 text-sm">
              {notice}
            </div>
          )}

          {mode === 'signin' && (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Welcome back to AURIX
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Sign in with your email, or test instantly with a live global profile below.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Email Address
                  </span>
                  <div className="mt-1 relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Password
                  </span>
                  <div className="mt-1 relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      className="w-full h-11 pl-10 pr-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>
                </label>

                {needsTwoFactor && (
                  <label className="block">
                    <span className="text-xs font-medium text-red-600 dark:text-red-400">
                      Two-Factor Authenticator Code (6 digits)
                    </span>
                    <div className="mt-1 relative">
                      <ShieldCheck className="w-4 h-4 text-red-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        maxLength={6}
                        value={twoFactorCode}
                        onChange={(e) => setTwoFactorCode(e.target.value)}
                        placeholder="000000"
                        className="w-full h-11 pl-10 pr-4 rounded-xl bg-white dark:bg-slate-900 border border-red-500/40 text-sm font-mono-num tracking-widest focus:outline-none focus:ring-2 focus:ring-red-600"
                      />
                    </div>
                  </label>
                )}
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <span>{busy ? 'Signing in...' : needsTwoFactor ? 'Verify 2FA & Sign In' : 'Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Join AURIX Worldwide
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Choose your country manually — we never access or expose GPS coordinates.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Full Name
                  </span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Username
                  </span>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="alex.rivera"
                    className="mt-1 w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Email Address
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@domain.com"
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Password (min 8 chars)
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Selected Country
                  </span>
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="mt-1 w-full h-10 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                  >
                    {ALL_COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.flag} {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Preferred Language
                  </span>
                  <select
                    value={nativeLanguage}
                    onChange={(e) => setNativeLanguage(e.target.value)}
                    className="mt-1 w-full h-10 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                  >
                    {WORLD_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.name} ({l.nativeName})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <span>{busy ? 'Creating Account...' : 'Create AURIX Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'recover' && (
            <form onSubmit={handleRecover} className="space-y-4">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  Account Recovery
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Enter your email and saved 12-character recovery code to reset your password.
                </p>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Email Address
                </span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Recovery Code
                </span>
                <div className="mt-1 relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                    placeholder="A1B2C3D4E5F6"
                    className="w-full h-10 pl-10 pr-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm font-mono-num uppercase"
                  />
                </div>
              </label>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  New Password
                </span>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1 w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm"
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-11 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold"
              >
                {busy ? 'Resetting...' : 'Reset Password'}
              </button>
            </form>
          )}

          {/* Instant Demo Profiles */}
          <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium flex items-center gap-1.5">
                <Globe2 className="w-3.5 h-3.5 text-red-500" />
                Instant Live Profiles
              </span>
              <span>Synced via SQLite & WebSockets</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('aria')}
                className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-red-500/60 transition-colors text-left"
              >
                <img
                  src="/src/assets/images/avatar_aria_chen.jpg"
                  alt="Aria Chen"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate flex items-center gap-1">
                    Aria Chen <UserCheck className="w-3 h-3 text-red-500 shrink-0" />
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    🇯🇵 Japan · Design
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('mateo')}
                className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-red-500/60 transition-colors text-left"
              >
                <img
                  src="/src/assets/images/avatar_mateo_silva.jpg"
                  alt="Mateo Silva"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate flex items-center gap-1">
                    Mateo Silva <UserCheck className="w-3 h-3 text-red-500 shrink-0" />
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    🇧🇷 Brazil · Music
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
