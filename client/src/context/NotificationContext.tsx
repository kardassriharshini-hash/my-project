import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { NotificationItem } from '../types';
import { api } from '../lib/api';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from '../lib/notifications';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

interface NotificationContextValue {
  notifications: NotificationItem[];
  unreadCount: number;
  permission: NotificationPermission | 'unsupported';
  enableBrowserNotifications: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const toast = useToast();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    getBrowserNotificationPermission()
  );
  const seenIdsRef = useRef<Set<string>>(new Set());
  const initialLoadRef = useRef(true);

  const refreshNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await api.get<{ notifications: NotificationItem[]; unreadCount: number }>('/notifications?limit=30');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);

      if (initialLoadRef.current) {
        data.notifications.forEach((n) => seenIdsRef.current.add(n.id));
        initialLoadRef.current = false;
      } else {
        // Trigger browser notifications & toast only for genuinely new unread items
        const newItems = data.notifications.filter((n) => !n.isRead && !seenIdsRef.current.has(n.id));
        for (const n of newItems) {
          seenIdsRef.current.add(n.id);
          const isUrgent = n.type === 'REMINDER_OVERDUE' || n.type === 'REMINDER_DUE';
          toast.showToast(isUrgent ? 'warning' : 'info', n.title, n.message);
          showBrowserNotification(n.title, n.message, n.id, n.linkUrl || '/reminders');
        }
      }
    } catch {
      // silent polling failure
    }
  }, [user, toast]);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      seenIdsRef.current.clear();
      initialLoadRef.current = true;
      return;
    }
    void refreshNotifications();
    const timer = window.setInterval(() => {
      void refreshNotifications();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [user, refreshNotifications]);

  const enableBrowserNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      toast.success('Browser notifications enabled', 'You will be alerted when follow-ups are approaching or overdue.');
      showBrowserNotification('CALL REMINDER Alerts Active', 'You will receive timely follow-up call notifications.', 'cr-welcome');
    } else if (result === 'denied') {
      toast.warning('Notifications blocked', 'Enable notifications in your browser site settings to receive call alerts.');
    }
  };

  const markAsRead = async (id: string) => {
    await api.post(`/notifications/${id}/read`);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const markAllAsRead = async () => {
    await api.post('/notifications/read-all');
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        permission,
        enableBrowserNotifications,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotifications must be used inside NotificationProvider');
  return ctx;
}
