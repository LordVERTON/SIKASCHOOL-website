'use client';

import { useCallback, useEffect, useRef } from 'react';
import {
  SESSION_UPDATE_EVENT,
  SESSION_UPDATE_CHANNEL,
} from '@/lib/session-events';
import { mercureUserTopic, useMercure } from '@/hooks/useMercure';

type Role = 'student' | 'tutor';

type UseRealtimeSessionsParams = {
  userId?: string;
  role: Role;
  enabled?: boolean;
  onChange: () => void;
};

/**
 * Synchronise en temps réel les écrans liés aux séances (sessions + notifications).
 */
export function useRealtimeSessions({
  userId,
  enabled = true,
  onChange,
}: UseRealtimeSessionsParams) {
  const onChangeRef = useRef(onChange);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const scheduleChange = useCallback(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      onChangeRef.current();
    }, 750);
  }, []);

  useEffect(() => {
    if (!enabled || !userId) return;
    const refresh = () => {
      if (document.visibilityState !== 'hidden') onChangeRef.current();
    };
    window.addEventListener(SESSION_UPDATE_EVENT, refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const interval = window.setInterval(refresh, 30_000);
    const channel =
      typeof BroadcastChannel !== 'undefined'
        ? new BroadcastChannel(SESSION_UPDATE_CHANNEL)
        : null;
    if (channel) channel.onmessage = refresh;
    return () => {
      window.removeEventListener(SESSION_UPDATE_EVENT, refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(interval);
      channel?.close();
    };
  }, [enabled, userId]);

  useMercure({
    enabled: enabled && !!userId,
    topics: [userId ? mercureUserTopic(userId) : null],
    onMessage: event => {
      try {
        const payload = JSON.parse(event.data) as { type?: string };
        if (payload.type === 'session' || payload.type === 'notification') {
          scheduleChange();
        }
      } catch {
        scheduleChange();
      }
    },
  });
}
