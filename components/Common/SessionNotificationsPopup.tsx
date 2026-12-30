'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import Dialog from '@/components/Common/Dialog';
import NotificationCard from '@/components/Common/NotificationCard';
import { useRealtimeSessions } from '@/hooks/useRealtimeSessions';
import type { SessionNotification } from '@/lib/notification-sessions';

export default function SessionNotificationsPopup({
  apiEndpoint,
  viewAllHref,
}: {
  apiEndpoint: string;
  viewAllHref: string;
}) {
  const [items, setItems] = useState<SessionNotification[]>([]);
  const [visible, setVisible] = useState(false);
  const [accountId, setAccountId] = useState<string>();
  const titleId = useId();
  const descriptionId = useId();
  const viewer = apiEndpoint.includes('/tutor/') ? 'tutor' : 'student';
  const basePath = viewAllHref.replace('/notifications', '');
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(apiEndpoint, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) return;
      const payload: SessionNotification[] = await response.json();
      setItems(current =>
        payload.filter(
          n => !n.isRead || current.some(existing => existing.id === n.id)
        )
      );
    } catch {
      /* The full notification centre offers an explicit retry. */
    }
  }, [apiEndpoint]);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const meResponse = await fetch('/api/auth/me', {
          credentials: 'include',
        });
        if (!meResponse.ok) return;
        const me = await meResponse.json();
        if (!me?.id || cancelled) return;
        setAccountId(me.id);
        const key = `sika:notif-popup-shown:${me.id}`;
        if (sessionStorage.getItem(key) === '1') return;
        const response = await fetch(apiEndpoint, {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!response.ok || cancelled) return;
        const payload: SessionNotification[] = await response.json();
        if (cancelled) return;
        sessionStorage.setItem(key, '1');
        const unread = payload.filter(n => !n.isRead);
        setItems(unread);
        setVisible(unread.length > 0);
      } catch {
        /* Do not suppress a future attempt when loading fails. */
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [apiEndpoint]);
  useRealtimeSessions({
    userId: accountId,
    role: viewer,
    enabled: visible,
    onChange: () => {
      void refresh();
    },
  });
  const pending = items.filter(n => n.canRespond).length;
  const unread = items.filter(n => !n.isRead).length;
  return (
    <Dialog
      isOpen={visible}
      onClose={() => setVisible(false)}
      labelledBy={titleId}
      describedBy={descriptionId}
      className="max-w-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="sika-eyebrow">Votre espace</p>
          <h2
            id={titleId}
            className="mt-2 text-2xl font-bold text-black dark:text-white"
          >
            {pending
              ? `${pending} demande${pending > 1 ? 's' : ''} à confirmer`
              : unread
                ? `${unread} nouvelle${unread > 1 ? 's' : ''} notification${unread > 1 ? 's' : ''}`
                : 'Tout est à jour'}
          </h2>
          <p
            id={descriptionId}
            className="text-waterloo dark:text-manatee mt-2 text-sm"
          >
            {viewer === 'tutor'
              ? 'Répondez aux demandes de séance directement ici.'
              : 'Retrouvez le statut de vos séances et les dernières informations.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setVisible(false)}
          aria-label="Fermer les notifications"
          className="border-stroke dark:border-strokedark flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-xl text-black dark:text-white"
        >
          ×
        </button>
      </div>
      <div className="my-5 max-h-[55vh] space-y-3 overflow-y-auto">
        {[...items]
          .sort((a, b) => Number(!!b.canRespond) - Number(!!a.canRespond))
          .slice(0, 5)
          .map(n => (
            <NotificationCard
              key={n.id}
              notification={n}
              viewer={viewer}
              basePath={basePath}
            />
          ))}
      </div>
      <div className="border-stroke dark:border-strokedark flex flex-wrap justify-end gap-3 border-t pt-4">
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="border-stroke dark:border-strokedark min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold text-black dark:text-white"
        >
          Fermer
        </button>
        <Link
          href={viewAllHref}
          onClick={() => setVisible(false)}
          className="bg-primary min-h-11 rounded-lg px-4 py-3 text-sm font-semibold text-white"
        >
          Voir toutes les notifications
        </Link>
      </div>
    </Dialog>
  );
}
