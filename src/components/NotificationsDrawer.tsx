import React from 'react';
import { Bell, Check, X } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { NotificationItem } from '../types/aurix';
import { Avatar } from './Avatar';

interface NotificationsDrawerProps {
  notifications: NotificationItem[];
  onClose: () => void;
  onRefresh: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  notifications,
  onClose,
  onRefresh,
}) => {
  const [notifPermission, setNotifPermission] = React.useState<string>(() => {
    try {
      return typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported';
    } catch {
      return 'unsupported';
    }
  });

  const markAllRead = async () => {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      onRefresh();
    } catch {
      // Handled gracefully
    }
  };

  const respondFriendRequest = async (fromId: string, action: 'accept' | 'decline') => {
    try {
      await apiFetch(`/api/friend-requests/${fromId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      onRefresh();
    } catch {
      // Handled gracefully
    }
  };

  const enableBrowserPush = async () => {
    try {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const result = await Notification.requestPermission();
        setNotifPermission(result);
      }
    } catch {
      setNotifPermission('denied');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md h-full bg-white dark:bg-[#0B111C] border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-red-600 dark:text-red-400" />
            <h2 className="font-display text-base font-bold">Notifications</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markAllRead}
              className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
            >
              Mark all read
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {notifPermission === 'default' && (
          <div className="p-3 bg-red-50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900/50 flex items-center justify-between gap-2 text-xs">
            <span>Enable desktop/mobile push alerts for incoming messages & calls?</span>
            <button
              type="button"
              onClick={enableBrowserPush}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold shrink-0"
            >
              Enable
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto aurix-scroll divide-y divide-slate-100 dark:divide-slate-800/70">
          {notifications.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              You are all caught up.
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start gap-3 ${
                  !n.read ? 'bg-red-50/50 dark:bg-red-950/20' : ''
                }`}
              >
                <Avatar
                  name={n.actor?.fullName || 'AURIX'}
                  src={n.actor?.avatarUrl}
                  countryCode={n.actor?.countryCode}
                  showFlag
                  size="sm"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{n.title}</span>
                    <span className="text-[10px] font-mono-num text-slate-400">
                      {new Date(n.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {n.body}
                  </p>
                  {n.type === 'friend_request' && n.actorId && !n.read && (
                    <div className="flex items-center gap-2 pt-1.5">
                      <button
                        type="button"
                        onClick={() => respondFriendRequest(n.actorId!, 'accept')}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => respondFriendRequest(n.actorId!, 'decline')}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                      >
                        Decline
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
