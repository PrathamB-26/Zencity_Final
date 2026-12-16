import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { notificationsApi } from '../services/api';

const NotificationContext = createContext(null);

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export function NotificationProvider({ children }) {
  const { user, token } = useAuth();
  const toast = useToast();
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [isConnected, setIsConnected] = useState(false);

  const retryCountRef = useRef(0);
  const reconnectTimeoutRef = useRef(null);
  const abortControllerRef = useRef(null);
  const isMountedRef = useRef(true);

  const fetchUnreadCount = useCallback(async () => {
    if (!user) return;
    try {
      const res = await notificationsApi.getUnreadCount();
      if (res.data?.success && isMountedRef.current) {
        setUnreadCount(res.data.unread_count);
      }
    } catch (_) {
      // Ignored in background polling/refresh
    }
  }, [user]);

  const refreshUnreadCount = useCallback(async () => {
    await fetchUnreadCount();
  }, [fetchUnreadCount]);

  const markAsRead = useCallback(async (id = null) => {
    try {
      await notificationsApi.markRead(id);
      if (id) {
        setNotifications((prev) =>
          prev.map((n) => (n.notification_id === id ? { ...n, is_read: true } : n))
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } else {
        setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        setUnreadCount(0);
      }
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  }, []);

  const handleIncomingNotification = useCallback(
    (notif) => {
      setNotifications((prev) => [notif, ...prev.slice(0, 49)]);
      setUnreadCount((prev) => prev + 1);
      if (toast && typeof toast.info === 'function') {
        const msg = notif.message || notif.title || 'New municipal update received';
        toast.info(msg);
      }
    },
    [toast]
  );

  const connectSSE = useCallback(() => {
    if (!token || !user) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const streamUrl = `${API_BASE_URL}/notifications/stream`;

    fetch(streamUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
      },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            // Auth invalid - do not reconnect
            setIsConnected(false);
            return;
          }
          throw new Error(`SSE stream HTTP error: ${response.status}`);
        }

        setIsConnected(true);
        retryCountRef.current = 0; // Reset backoff on successful connect

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (isMountedRef.current) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split('\n\n');
          buffer = parts.pop() || '';

          for (const chunk of parts) {
            if (!chunk.trim()) continue;
            const lines = chunk.split('\n');
            let dataStr = '';
            for (const line of lines) {
              if (line.startsWith('data:')) {
                dataStr += (dataStr ? '\n' : '') + line.substring(5).trim();
              }
            }
            if (dataStr) {
              try {
                const parsed = JSON.parse(dataStr);
                handleIncomingNotification(parsed);
              } catch (_) {
                // Ignore unparseable frames
              }
            }
          }
        }
        setIsConnected(false);
        scheduleReconnect();
      })
      .catch((_err) => {
        if (controller.signal.aborted) return;
        setIsConnected(false);
        scheduleReconnect();
      });

    function scheduleReconnect() {
      if (!isMountedRef.current || !token) return;
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);

      // Exponential backoff: 1s, 2s, 4s, 8s, up to 30s with ±20% jitter
      const baseDelay = Math.min(1000 * Math.pow(2, retryCountRef.current), 30000);
      const jitter = baseDelay * (0.8 + Math.random() * 0.4);
      retryCountRef.current += 1;

      reconnectTimeoutRef.current = setTimeout(() => {
        if (isMountedRef.current && token) {
          connectSSE();
        }
      }, jitter);
    }
  }, [token, user, handleIncomingNotification]);

  useEffect(() => {
    isMountedRef.current = true;
    if (user && token) {
      fetchUnreadCount();
      connectSSE();
    } else {
      setUnreadCount(0);
      setNotifications([]);
      setIsConnected(false);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && user && token) {
        fetchUnreadCount();
        if (!isConnected) {
          retryCountRef.current = 0;
          connectSSE();
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMountedRef.current = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [user, token, connectSSE, fetchUnreadCount, isConnected]);

  const value = {
    unreadCount,
    setUnreadCount,
    notifications,
    isConnected,
    refreshUnreadCount,
    markAsRead,
  };

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    return {
      unreadCount: 0,
      setUnreadCount: () => {},
      notifications: [],
      isConnected: false,
      refreshUnreadCount: async () => {},
      markAsRead: async () => {},
    };
  }
  return context;
}
