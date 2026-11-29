import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, setAuthToken } from '../lib/api';
import type { AuthUser } from '../types/aurix';

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  theme: 'light' | 'dark';
  setTheme: (next: 'light' | 'dark') => void;
  refreshUser: () => Promise<void>;
  loginDemo: (account?: 'aria' | 'mateo') => Promise<void>;
  loginWithCredentials: (
    email: string,
    password: string,
    twoFactorCode?: string
  ) => Promise<{ requiresTwoFactor?: boolean }>;
  registerAccount: (payload: {
    email: string;
    password: string;
    username: string;
    fullName: string;
    countryCode: string;
    nativeLanguage: string;
  }) => Promise<{ recoveryCode: string }>;
  logout: () => Promise<void>;
  updateUserLocal: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setThemeState] = useState<'light' | 'dark'>('dark');

  const applyTheme = useCallback((next: 'light' | 'dark') => {
    setThemeState(next);
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/me');
      setUser(res.user);
      applyTheme(res.user.themePreference || 'dark');
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [applyTheme]);

  useEffect(() => {
    applyTheme('dark');
    refreshUser();

    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener('aurix:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('aurix:unauthorized', handleUnauthorized);
    };
  }, [applyTheme, refreshUser]);

  const setTheme = useCallback(
    async (next: 'light' | 'dark') => {
      applyTheme(next);
      if (user) {
        try {
          const res = await apiFetch<{ user: AuthUser }>('/api/profile', {
            method: 'PUT',
            body: JSON.stringify({ themePreference: next }),
          });
          setUser(res.user);
        } catch {
          // Keep visual theme applied
        }
      }
    },
    [applyTheme, user]
  );

  const loginDemo = useCallback(
    async (account: 'aria' | 'mateo' = 'aria') => {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/demo', {
        method: 'POST',
        body: JSON.stringify({ account }),
      });
      setAuthToken(res.token);
      setUser(res.user);
      applyTheme(res.user.themePreference || 'dark');
    },
    [applyTheme]
  );

  const loginWithCredentials = useCallback(
    async (email: string, password: string, twoFactorCode?: string) => {
      const res = await apiFetch<{
        requiresTwoFactor?: boolean;
        token?: string;
        user?: AuthUser;
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, twoFactorCode }),
      });
      if (res.requiresTwoFactor) {
        return { requiresTwoFactor: true };
      }
      if (res.token) setAuthToken(res.token);
      if (res.user) {
        setUser(res.user);
        applyTheme(res.user.themePreference || 'dark');
      }
      return {};
    },
    [applyTheme]
  );

  const registerAccount = useCallback(
    async (payload: {
      email: string;
      password: string;
      username: string;
      fullName: string;
      countryCode: string;
      nativeLanguage: string;
    }) => {
      const res = await apiFetch<{
        token: string;
        user: AuthUser;
        recoveryCode: string;
      }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      setUser(res.user);
      applyTheme(res.user.themePreference || 'dark');
      return { recoveryCode: res.recoveryCode };
    },
    [applyTheme]
  );

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setUser(null);
  }, []);

  const updateUserLocal = useCallback(
    (next: AuthUser) => {
      setUser(next);
      applyTheme(next.themePreference || 'dark');
    },
    [applyTheme]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        theme,
        setTheme,
        refreshUser,
        loginDemo,
        loginWithCredentials,
        registerAccount,
        logout,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
