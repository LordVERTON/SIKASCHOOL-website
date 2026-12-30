'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeSessions } from '@/hooks/useRealtimeSessions';
import { notifySessionUpdate } from '@/lib/session-events';
import type { SessionNotification } from '@/lib/notification-sessions';
import NotificationCard from '@/components/Common/NotificationCard';

type Filter = 'all' | 'unread' | 'pending';
export default function NotificationCentre({
  viewer,
  basePath,
}: {
  viewer: 'tutor' | 'student';
  basePath: string;
}) {
  const { user, loading: authLoading } = useAuth();
  const endpoint =
    viewer === 'tutor'
      ? '/api/tutor/notifications'
      : '/api/student/notifications';
  const [items, setItems] = useState<SessionNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    if (!user?.id) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setRefreshing(true);
    try {
      const response = await fetch(endpoint, {
        credentials: 'include',
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!response.ok)
        throw new Error(
          'Impossible d’actualiser les notifications. Réessayez.'
        );
      setItems(await response.json());
      setError(null);
    } catch (reason) {
      if (!controller.signal.aborted)
        setError(
          reason instanceof Error
            ? reason.message
            : 'La connexion est indisponible.'
        );
    } finally {
      if (request.current === controller) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [endpoint, user?.id]);
  useEffect(() => {
    if (!authLoading) void load();
    return () => request.current?.abort();
  }, [authLoading, load]);
  useRealtimeSessions({
    userId: user?.id,
    role: viewer,
    enabled: !!user && !authLoading,
    onChange: () => {
      void load();
    },
  });
  const unread = items.filter(n => !n.isRead).length;
  const pending = items.filter(n =>
    viewer === 'tutor' ? n.canRespond : n.session?.status === 'PENDING'
  ).length;
  const visible = useMemo(
    () =>
      items
        .filter(
          n =>
            filter === 'all' ||
            (filter === 'unread'
              ? !n.isRead
              : viewer === 'tutor'
                ? n.canRespond
                : n.session?.status === 'PENDING')
        )
        .sort(
          (a, b) =>
            Number(!!b.canRespond) - Number(!!a.canRespond) ||
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ),
    [items, filter, viewer]
  );
  const markRead = async (id?: string) => {
    if (!id) setMarkingAll(true);
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          id
            ? { notificationId: id, markAsRead: true }
            : { markAllAsRead: true }
        ),
      });
      if (!response.ok)
        throw new Error('Le marquage n’a pas pu être enregistré. Réessayez.');
      setItems(current =>
        current.map(n => (!id || n.id === id ? { ...n, isRead: true } : n))
      );
      setError(null);
      notifySessionUpdate();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'La connexion est indisponible.'
      );
    } finally {
      setMarkingAll(false);
    }
  };
  const tabs: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: 'Toutes', count: items.length },
    {
      value: 'pending',
      label: viewer === 'tutor' ? 'À confirmer' : 'En attente',
      count: pending,
    },
    { value: 'unread', label: 'Non lues', count: unread },
  ];
  return (
    <main className="mx-auto max-w-4xl px-1 pt-2 pb-20 sm:px-5 lg:pt-12">
      <header className="border-stroke dark:border-strokedark dark:bg-blacksection rounded-3xl border bg-white p-5 sm:p-7">
        <p className="text-primary text-sm font-semibold">
          {viewer === 'tutor'
            ? 'Vos demandes et votre planning'
            : basePath === '/family'
              ? 'Le suivi de votre enfant'
              : 'Le suivi de vos séances'}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold text-black dark:text-white">
            Notifications
          </h1>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void load()}
            className="border-stroke text-primary dark:border-strokedark min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-60"
          >
            {refreshing ? 'Actualisation…' : 'Actualiser'}
          </button>
        </div>
        <p
          className="text-waterloo dark:text-manatee mt-3 text-sm"
          aria-live="polite"
        >
          {viewer === 'tutor'
            ? `${pending} demande${pending > 1 ? 's' : ''} à confirmer · `
            : ''}
          {unread} notification{unread > 1 ? 's' : ''} non lue
          {unread > 1 ? 's' : ''}. Les statuts suivent votre calendrier.
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Filtrer les notifications"
          >
            {tabs.map(tab => (
              <button
                key={tab.value}
                type="button"
                aria-pressed={filter === tab.value}
                onClick={() => setFilter(tab.value)}
                className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold ${filter === tab.value ? 'bg-primary text-white' : 'bg-primary/5 text-primary hover:bg-primary/10'}`}
              >
                {tab.label} <span className="ml-1 opacity-80">{tab.count}</span>
              </button>
            ))}
          </div>
          {unread > 0 && (
            <button
              type="button"
              disabled={markingAll}
              onClick={() => void markRead()}
              className="text-waterloo dark:text-manatee min-h-11 text-sm font-medium underline-offset-4 hover:underline"
            >
              {markingAll ? 'Enregistrement…' : 'Tout marquer comme lu'}
            </button>
          )}
        </div>
      </header>
      {error && (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-500/10 dark:text-red-200"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="min-h-11 font-semibold underline"
          >
            Réessayer
          </button>
        </div>
      )}
      <section
        className="mt-5 space-y-4"
        aria-label="Liste des notifications"
        aria-busy={loading}
      >
        {loading ? (
          <p
            role="status"
            className="text-waterloo dark:text-manatee p-6 text-sm"
          >
            Chargement des notifications…
          </p>
        ) : visible.length === 0 ? (
          <div className="border-stroke dark:border-strokedark dark:bg-blacksection rounded-2xl border border-dashed bg-white p-8 text-center">
            <h2 className="font-semibold text-black dark:text-white">
              {filter === 'pending'
                ? 'Aucune demande en attente'
                : filter === 'unread'
                  ? 'Vous êtes à jour'
                  : 'Aucune notification pour le moment'}
            </h2>
            <p className="text-waterloo dark:text-manatee mt-2 text-sm">
              {filter === 'pending'
                ? 'Les séances déjà traitées restent disponibles dans votre calendrier.'
                : 'Les nouvelles informations sur vos séances apparaîtront ici.'}
            </p>
          </div>
        ) : (
          visible.map(n => (
            <NotificationCard
              key={n.id}
              notification={n}
              viewer={viewer}
              basePath={basePath}
              onRead={id => {
                void markRead(id);
              }}
            />
          ))
        )}
      </section>
    </main>
  );
}
