'use client';
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeSessions } from '@/hooks/useRealtimeSessions';
import SessionStatusBadge from '@/components/Common/SessionStatusBadge';
import SessionDetailsDialog, {
  type SessionPreview,
} from '@/components/Common/SessionDetailsDialog';
import { notifySessionUpdate } from '@/lib/session-events';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import CreateSessionModal from '@/components/Student/CreateSessionModal';

type UpcomingSession = {
  id: string;
  course: string;
  type: string;
  tutor: string;
  date: string;
  time: string;
  duration: number;
  meetingUrl: string;
  status: string;
};

type StudentSession = {
  id: string;
  started_at: string;
  course: string;
  type: string;
  tutor: string;
  duration: number;
  status: string;
};

type StudentSessionsResponse = {
  sessions?: StudentSession[];
};

const shortcuts = [
  {
    href: '/student/calendar',
    label: 'Réserver',
    detail: 'Planifier une séance',
  },
  {
    href: '/student/calendar',
    label: 'Calendrier',
    detail: 'Voir le planning',
  },
  { href: '/student/messages', label: 'Messages', detail: 'Écrire au tuteur' },
];

export default function StudentHome() {
  const pathname = usePathname();
  const { user, loading: authLoading } = useAuth();
  const [selectedSession, setSelectedSession] = useState<SessionPreview | null>(
    null
  );
  const request = useRef<AbortController | null>(null);
  const [upcomingSessions, setUpcomingSessions] = useState<UpcomingSession[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateSession, setShowCreateSession] = useState(false);
  const [assignedTutors, setAssignedTutors] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const isFamily = pathname?.startsWith('/family');
  const basePath = isFamily ? '/family' : '/student';

  const loadUpcomingSessions = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      setError(null);
      const start = new Date();
      start.setHours(0, 0, 0, 0);

      const response = await fetch(
        `/api/student/sessions?start=${encodeURIComponent(start.toISOString())}`,
        {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        }
      );

      if (!response.ok) {
        throw new Error('Impossible de charger les prochaines séances.');
      }

      const data = (await response.json()) as StudentSessionsResponse;
      const now = new Date();
      const upcoming = (data.sessions ?? [])
        .filter(session => {
          const sessionDate = new Date(session.started_at);
          const hasUpcomingStatus =
            session.status === 'SCHEDULED' ||
            session.status === 'PENDING' ||
            session.status === 'IN_PROGRESS';

          return (
            hasUpcomingStatus &&
            (session.status === 'IN_PROGRESS' || sessionDate >= now)
          );
        })
        .sort(
          (a, b) =>
            new Date(a.started_at).getTime() - new Date(b.started_at).getTime()
        )
        .slice(0, 5)
        .map(session => {
          const startedAt = new Date(session.started_at);

          return {
            id: session.id,
            course: session.course || 'Cours',
            type: session.type || 'INDIVIDUAL',
            tutor: session.tutor || 'Tuteur',
            date: startedAt.toLocaleDateString('fr-FR'),
            time: startedAt.toLocaleTimeString('fr-FR', {
              hour: '2-digit',
              minute: '2-digit',
            }),
            duration: session.duration || 60,
            meetingUrl: `/live/${session.id}`,
            status: session.status,
          };
        });

      if (controller.signal.aborted) return;
      setUpcomingSessions(upcoming);
      setSelectedSession(current => {
        const updated = data.sessions?.find(s => s.id === current?.id);
        return current && updated
          ? { ...current, status: updated.status }
          : current;
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Erreur de chargement.');
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);
  useEffect(() => {
    void loadUpcomingSessions();
    return () => request.current?.abort();
  }, [loadUpcomingSessions]);
  useRealtimeSessions({
    userId: user?.id,
    role: 'student',
    enabled: !!user && !authLoading,
    onChange: () => {
      void loadUpcomingSessions();
    },
  });

  useEffect(() => {
    if (!showCreateSession || assignedTutors.length > 0) return;

    const loadTutors = async () => {
      const response = await fetch('/api/student/assigned-tutors', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (response.ok) {
        const data = await response.json();
        setAssignedTutors(
          (data.tutors || []).map((tutor: any) => ({
            id: tutor.id,
            name: tutor.name,
          }))
        );
      }
    };

    void loadTutors();
  }, [assignedTutors.length, showCreateSession]);

  return (
    <main className="pb-20 lg:pb-25 xl:pb-30">
      <div className="max-w-c-1315 mx-auto px-1 md:px-8 xl:px-0">
        <section className="dark:bg-blacksection lg:border-stroke lg:dark:border-strokedark rounded-[28px] bg-white px-5 py-6 shadow-[0_16px_40px_rgba(15,23,42,0.06)] sm:px-7 lg:rounded-lg lg:border lg:p-8">
          <p className="text-primary text-sm font-medium">
            {isFamily ? 'Espace famille' : 'Espace étudiant'}
          </p>
          <h1 className="mt-3 text-3xl leading-tight font-bold text-black lg:text-4xl dark:text-white">
            Votre semaine, simplement.
          </h1>
          <p className="text-waterloo dark:text-manatee mt-3 max-w-2xl text-base">
            Retrouvez vos séances, vos tuteurs et les actions utiles sans
            surcharge.
          </p>

          <div className="mt-6 hidden gap-3 sm:grid sm:grid-cols-3">
            {shortcuts.map(item =>
              item.label === 'Réserver' ? (
                <button
                  key={`${item.label}-${item.href}`}
                  type="button"
                  onClick={() => setShowCreateSession(true)}
                  className="border-stroke hover:border-primary/40 hover:bg-primary/5 dark:border-strokedark rounded-2xl border bg-[#f7f8fb] p-4 text-left transition lg:rounded-lg dark:bg-black"
                >
                  <span className="text-base font-semibold text-black dark:text-white">
                    {item.label}
                  </span>
                  <span className="text-waterloo dark:text-manatee mt-1 block text-sm">
                    {item.detail}
                  </span>
                </button>
              ) : (
                <Link
                  key={`${item.label}-${item.href}`}
                  href={item.href.replace('/student', basePath)}
                  className="border-stroke hover:border-primary/40 hover:bg-primary/5 dark:border-strokedark rounded-2xl border bg-[#f7f8fb] p-4 transition lg:rounded-lg dark:bg-black"
                >
                  <span className="text-base font-semibold text-black dark:text-white">
                    {item.label}
                  </span>
                  <span className="text-waterloo dark:text-manatee mt-1 block text-sm">
                    {item.detail}
                  </span>
                </Link>
              )
            )}
          </div>
        </section>

        <section className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="dark:bg-blacksection lg:border-stroke lg:dark:border-strokedark rounded-[24px] bg-white p-5 shadow-[0_14px_34px_rgba(15,23,42,0.05)] lg:rounded-lg lg:border lg:p-7">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-semibold text-black dark:text-white">
                Prochaines séances
              </h2>
              <Link
                href={`${basePath}/calendar`}
                className="text-primary shrink-0 text-sm font-medium"
              >
                Voir tout
              </Link>
            </div>

            <div className="mt-5 space-y-3">
              {loading && (
                <>
                  {[0, 1, 2].map(item => (
                    <div
                      key={item}
                      className="border-stroke dark:border-strokedark h-24 animate-pulse rounded-2xl border bg-[#f7f8fb] dark:bg-black"
                    />
                  ))}
                </>
              )}

              {!loading && error && (
                <div className="border-stroke text-waterloo dark:border-strokedark dark:text-manatee rounded-2xl border border-dashed p-5 text-sm">
                  {error}{' '}
                  <button
                    type="button"
                    onClick={() => void loadUpcomingSessions()}
                    className="text-primary min-h-11 font-semibold underline"
                  >
                    Réessayer
                  </button>
                </div>
              )}

              {!loading && !error && upcomingSessions.length === 0 && (
                <div className="border-stroke text-waterloo dark:border-strokedark dark:text-manatee rounded-2xl border border-dashed p-5 text-sm">
                  Aucune séance affichée ici pour le moment. Utilisez Réserver
                  pour demander un créneau.
                </div>
              )}

              {!loading &&
                !error &&
                upcomingSessions.map(session => (
                  <div
                    key={session.id}
                    className="border-stroke dark:border-strokedark flex flex-col flex-wrap gap-4 rounded-2xl border bg-[#f7f8fb] p-4 sm:flex-row sm:items-center dark:bg-black"
                  >
                    <div className="bg-primary/10 text-primary flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-2xl">
                      <span className="text-sm font-bold">{session.time}</span>
                      <span className="text-[11px] font-medium">
                        {session.duration}min
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-black dark:text-white">
                          {session.course || 'Cours'}
                        </h3>
                        <SessionStatusBadge status={session.status} />
                      </div>
                      <p className="text-waterloo dark:text-manatee mt-1 text-sm">
                        avec {session.tutor || 'Tuteur'} · {session.date}
                      </p>
                    </div>

                    {session.status === 'PENDING' && (
                      <p className="text-sm text-amber-800 dark:text-amber-200">
                        Demande envoyée. Votre tuteur doit encore confirmer le
                        créneau.
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSession({
                          id: session.id,
                          subject: session.course,
                          date: session.date,
                          time: session.time,
                          duration: session.duration,
                          status: session.status,
                          counterpart: session.tutor,
                        })
                      }
                      className="border-stroke text-primary dark:border-strokedark min-h-11 shrink-0 rounded-lg border px-4 py-2 text-sm font-semibold"
                    >
                      Voir la séance
                    </button>
                    {(session.status === 'SCHEDULED' ||
                      session.status === 'IN_PROGRESS') && (
                      <Link
                        href={session.meetingUrl || `/live/${session.id}`}
                        className="bg-primary rounded-lg px-4 py-2 text-center text-sm font-semibold text-white transition hover:opacity-90"
                      >
                        Rejoindre
                      </Link>
                    )}
                  </div>
                ))}
            </div>
          </div>

          <div className="dark:bg-blacksection lg:border-stroke lg:dark:border-strokedark rounded-[24px] bg-white p-5 shadow-[0_14px_34px_rgba(15,23,42,0.05)] lg:rounded-lg lg:border lg:p-7">
            <h2 className="text-xl font-semibold text-black dark:text-white">
              Accès rapide
            </h2>
            <div className="mt-5 space-y-3">
              <Link
                href={`${basePath}/tutors`}
                className="bg-primary/10 text-primary block rounded-2xl px-4 py-3 text-sm font-semibold"
              >
                Mes tuteurs
              </Link>
              {isFamily && (
                <Link
                  href={`${basePath}/paiements`}
                  className="block rounded-2xl bg-gray-100 px-4 py-3 text-sm font-semibold text-black dark:bg-gray-800 dark:text-white"
                >
                  Paiements
                </Link>
              )}
              <Link
                href={`${basePath}/profile`}
                className="block rounded-2xl bg-gray-100 px-4 py-3 text-sm font-semibold text-black dark:bg-gray-800 dark:text-white"
              >
                Profil
              </Link>
            </div>
          </div>
        </section>
      </div>

      <SessionDetailsDialog
        session={selectedSession}
        viewer="student"
        basePath={basePath}
        onClose={() => setSelectedSession(null)}
        onStatusChange={() => {
          void loadUpcomingSessions();
        }}
      />
      {showCreateSession && (
        <CreateSessionModal
          tutors={assignedTutors}
          onClose={() => setShowCreateSession(false)}
          onSuccess={() => {
            setShowCreateSession(false);
            notifySessionUpdate();
            void loadUpcomingSessions();
          }}
        />
      )}
    </main>
  );
}
