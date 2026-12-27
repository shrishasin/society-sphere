import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { apiFetch, getStoredToken, setStoredToken } from '../lib/api';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '/';

export type AuthRole = 'ADMIN' | 'SECURITY' | 'RESIDENT';

export interface AuthUser {
  id: string;
  societyId: string;
  flatId: string | null;
  name: string;
  email: string;
  mobile: string;
  role: AuthRole;
  residentType: string | null;
  active: boolean;
  directoryOptIn?: boolean;
  directoryShowName?: boolean;
  directoryShowFlat?: boolean;
  directoryShowAvatar?: boolean;
  directoryContactPref?: string;
  flat?: {
    id: string;
    flatNumber: string;
    building: string;
    wing: string;
    floor: number;
    occupancyStatus: string;
  } | null;
  guardProfile?: {
    id: string;
    badgeNumber: string;
    shiftType: string;
    shiftTiming: string;
    gateAssigned: string;
  } | null;
  society?: {
    id: string;
    name: string;
    address: string;
    city: string;
    reraId: string;
  };
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  eventType: string;
  read: boolean;
  createdAt: string;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'danger';
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (identifier: string, password: string, selectedRole?: AuthRole) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  socket: Socket | null;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiFetch<{ notifications: AppNotification[] }>('/api/shared/notifications');
      setNotifications(data.notifications);
    } catch {
      // Ignore if logged out
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: AuthUser }>('/api/auth/me');
      setUser(data.user);
      await loadNotifications();
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [loadNotifications]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Connect Socket.IO when authenticated
  useEffect(() => {
    const token = getStoredToken();
    if (!user || !token) {
      if (socket) {
        socket.disconnect();
        setSocket(null);
      }
      return;
    }

    const s = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    s.on('notification', (notif: AppNotification) => {
      setNotifications((prev) => [notif, ...prev]);
      pushToast({
        title: notif.title,
        description: notif.body,
        variant: notif.eventType.includes('EMERGENCY') ? 'danger' : 'info',
      });
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(notif.title, { body: notif.body });
      }
    });

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [user?.id]);

  const login = async (identifier: string, password: string, selectedRole?: AuthRole) => {
    const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, selectedRole }),
    });
    setStoredToken(data.token);
    setUser(data.user);
    await loadNotifications();

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    pushToast({
      title: `Signed in as ${data.user.name}`,
      description: `${data.user.role} Portal • ${data.user.society?.name || 'SocietySphere'}`,
      variant: 'success',
    });
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setStoredToken(null);
    setUser(null);
    setNotifications([]);
    if (socket) {
      socket.disconnect();
      setSocket(null);
    }
  };

  const markNotificationRead = async (id: string) => {
    await apiFetch(`/api/shared/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  };

  const markAllNotificationsRead = async () => {
    await apiFetch('/api/shared/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        logout,
        refreshSession,
        notifications,
        unreadCount,
        markNotificationRead,
        markAllNotificationsRead,
        toasts,
        pushToast,
        dismissToast,
        socket,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
