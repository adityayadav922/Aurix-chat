import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { getAuthToken } from '../lib/api';
import type { PresenceMap } from '../lib/presence';
import { useAuth } from './AuthContext';

export type SocketEventHandler = (event: any) => void;

interface SocketContextValue {
  connected: boolean;
  countryOnlineCounts: Record<string, number>;
  presenceByUserId: PresenceMap;
  typingByConv: Record<string, { userId: string; fullName: string }[]>;
  sendEvent: (payload: Record<string, unknown>) => void;
  subscribeRoom: (conversationId: string) => void;
  unsubscribeRoom: (conversationId: string) => void;
  sendTyping: (conversationId: string, isTyping: boolean) => void;
  sendMarkRead: (conversationId: string) => void;
  addListener: (fn: SocketEventHandler) => () => void;
  setInitialCounts: (counts: Record<string, number>) => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [countryOnlineCounts, setCountryOnlineCounts] = useState<Record<string, number>>({});
  const [presenceByUserId, setPresenceByUserId] = useState<PresenceMap>({});
  const [typingByConv, setTypingByConv] = useState<
    Record<string, { userId: string; fullName: string }[]>
  >({});

  const wsRef = useRef<WebSocket | null>(null);
  const listenersRef = useRef<Set<SocketEventHandler>>(new Set());
  const reconnectTimerRef = useRef<number | null>(null);
  const typingTimersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    if (!user) {
      wsRef.current?.close();
      wsRef.current = null;
      setConnected(false);
      setPresenceByUserId({});
      return;
    }

    let cancelled = false;
    let attempt = 0;

    const connect = () => {
      if (cancelled) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = getAuthToken();
      const qs = token ? `?token=${encodeURIComponent(token)}` : '';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws${qs}`);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        setConnected(true);
      };

      ws.onmessage = (msg) => {
        try {
          const data = JSON.parse(msg.data);
          if (data.type === 'countries:online' && data.counts) {
            setCountryOnlineCounts(data.counts);
          } else if (data.type === 'presence:update' && data.userId) {
            setPresenceByUserId((prev) => ({
              ...prev,
              [data.userId]: {
                isOnline: Boolean(data.isOnline),
                lastSeen: data.lastSeen ?? null,
              },
            }));
          } else if (data.type === 'typing' && data.conversationId) {
            const key = `${data.conversationId}:${data.userId}`;
            const existingTimer = typingTimersRef.current.get(key);
            if (existingTimer) {
              window.clearTimeout(existingTimer);
              typingTimersRef.current.delete(key);
            }

            setTypingByConv((prev) => {
              const current = prev[data.conversationId] || [];
              if (data.userId === user.id) return prev;
              if (data.isTyping) {
                if (current.some((t) => t.userId === data.userId)) return prev;
                return {
                  ...prev,
                  [data.conversationId]: [
                    ...current,
                    { userId: data.userId, fullName: data.fullName },
                  ],
                };
              } else {
                return {
                  ...prev,
                  [data.conversationId]: current.filter((t) => t.userId !== data.userId),
                };
              }
            });

            if (data.isTyping && data.userId !== user.id) {
              const ttl = window.setTimeout(() => {
                typingTimersRef.current.delete(key);
                setTypingByConv((prev) => ({
                  ...prev,
                  [data.conversationId]: (prev[data.conversationId] || []).filter(
                    (t) => t.userId !== data.userId
                  ),
                }));
              }, 4500);
              typingTimersRef.current.set(key, ttl);
            }
          } else if (data.type === 'message:new' && data.conversationId && data.message?.senderId) {
            const key = `${data.conversationId}:${data.message.senderId}`;
            const existingTimer = typingTimersRef.current.get(key);
            if (existingTimer) {
              window.clearTimeout(existingTimer);
              typingTimersRef.current.delete(key);
            }
            setTypingByConv((prev) => {
              const current = prev[data.conversationId];
              if (!current?.length) return prev;
              return {
                ...prev,
                [data.conversationId]: current.filter((t) => t.userId !== data.message.senderId),
              };
            });
          }

          for (const fn of listenersRef.current) {
            fn(data);
          }
        } catch {
          // Ignore invalid JSON frames
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (!cancelled) {
          const delay = Math.min(1000 * 2 ** attempt, 10000);
          attempt += 1;
          reconnectTimerRef.current = window.setTimeout(connect, delay);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      for (const timer of typingTimersRef.current.values()) {
        window.clearTimeout(timer);
      }
      typingTimersRef.current.clear();
      wsRef.current?.close();
    };
  }, [user]);

  const sendEvent = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const subscribeRoom = useCallback(
    (conversationId: string) => sendEvent({ type: 'room:subscribe', conversationId }),
    [sendEvent]
  );

  const unsubscribeRoom = useCallback(
    (conversationId: string) => sendEvent({ type: 'room:unsubscribe', conversationId }),
    [sendEvent]
  );

  const sendTyping = useCallback(
    (conversationId: string, isTyping: boolean) =>
      sendEvent({ type: 'typing', conversationId, isTyping }),
    [sendEvent]
  );

  const sendMarkRead = useCallback(
    (conversationId: string) => sendEvent({ type: 'conversation:read', conversationId }),
    [sendEvent]
  );

  const addListener = useCallback((fn: SocketEventHandler) => {
    listenersRef.current.add(fn);
    return () => {
      listenersRef.current.delete(fn);
    };
  }, []);

  const setInitialCounts = useCallback((counts: Record<string, number>) => {
    setCountryOnlineCounts((prev) => ({ ...counts, ...prev }));
  }, []);

  return (
    <SocketContext.Provider
      value={{
        connected,
        countryOnlineCounts,
        presenceByUserId,
        typingByConv,
        sendEvent,
        subscribeRoom,
        unsubscribeRoom,
        sendTyping,
        sendMarkRead,
        addListener,
        setInitialCounts,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export function useSocket(): SocketContextValue {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
