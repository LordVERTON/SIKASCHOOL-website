'use client';
import { getSessionStatusLabel as getStatusText } from '@/lib/status-labels';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Image from 'next/image';
import { formatMinutes } from '@/lib/time-utils';
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeSessions } from '@/hooks/useRealtimeSessions';

interface Session {
  id: string;
  type: string;
  level: string;
  date: string;
  time: string;
  duration: number;
  status: string;
  topics: string[];
  homework: string;
  tutor: string;
  tutorAvatar: string;
  studentRating: number;
  tutorRating: number;
  course: string;
}

export default function HistoryPage() {
  const pathname = usePathname();
  const spaceBase = pathname?.startsWith('/family') ? '/family' : '/student';
  const { user, loading: authLoading } = useAuth();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'completed' | 'pending'>('all');

  const fetchSessions = useCallback(async () => {
    try {
      const statusParam =
        filter === 'all'
          ? ''
          : filter === 'completed'
            ? 'COMPLETED'
            : 'IN_PROGRESS';
      const url = `/api/student/sessions${statusParam ? `?status=${statusParam}` : ''}`;
      const response = await fetch(url, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (response.ok) {
        const data = await response.json();
        setSessions(data.sessions || []);
      }
    } catch (error) {
      console.error('Error fetching sessions:', error);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    void fetchSessions();
  }, [fetchSessions]);

  useRealtimeSessions({
    userId: user?.id,
    role: 'student',
    enabled: !!user && !authLoading,
    onChange: () => {
      void fetchSessions();
    },
  });

  const filteredSessions = sessions.filter(session => {
    if (filter === 'all') return true;
    if (filter === 'completed') return session.status === 'COMPLETED';
    if (filter === 'pending') return session.status === 'IN_PROGRESS';
    return true;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return 'text-green-600 bg-green-100 dark:bg-green-900';
      case 'IN_PROGRESS':
        return 'text-blue-600 bg-blue-100 dark:bg-blue-900';
      case 'CANCELLED':
        return 'text-red-600 bg-red-100 dark:bg-red-900';
      default:
        return 'text-gray-600 bg-gray-100 dark:bg-gray-900';
    }
  };

  if (loading) {
    return (
      <main className="pt-15 pb-20 lg:pb-25 xl:pb-30">
        <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
          <div className="animate-pulse">
            <div className="mb-4 h-8 w-1/3 rounded bg-gray-200"></div>
            <div className="mb-8 h-4 w-1/2 rounded bg-gray-200"></div>
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-32 rounded-lg bg-gray-200"></div>
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="pt-15 pb-20 lg:pb-25 xl:pb-30">
      <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
        <div className="animate_top">
          <h1 className="xl:text-sectiontitle3 text-3xl font-bold text-black dark:text-white">
            Historique des séances
          </h1>
          <p className="text-para2 text-waterloo dark:text-manatee mt-4">
            Consultez toutes vos séances passées et en cours.
          </p>
        </div>

        {/* Filtres */}
        <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection mt-10 rounded-lg border bg-white p-7.5">
          <div className="flex flex-wrap gap-4">
            <button
              onClick={() => setFilter('all')}
              className={`rounded-lg px-4 py-2 transition ${
                filter === 'all'
                  ? 'bg-primary text-white'
                  : 'bg-gray-100 text-black hover:bg-gray-200 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700'
              }`}
            >
              Toutes ({sessions.length})
            </button>
            <button
              onClick={() => setFilter('completed')}
              className={`rounded-lg px-4 py-2 transition ${
                filter === 'completed'
                  ? 'bg-primary text-white'
                  : 'bg-gray-100 text-black hover:bg-gray-200 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700'
              }`}
            >
              Terminées ({sessions.filter(s => s.status === 'COMPLETED').length}
              )
            </button>
            <button
              onClick={() => setFilter('pending')}
              className={`rounded-lg px-4 py-2 transition ${
                filter === 'pending'
                  ? 'bg-primary text-white'
                  : 'bg-gray-100 text-black hover:bg-gray-200 dark:bg-gray-800 dark:text-white dark:hover:bg-gray-700'
              }`}
            >
              En cours (
              {sessions.filter(s => s.status === 'IN_PROGRESS').length})
            </button>
          </div>
        </div>

        {/* Liste des séances */}
        <div className="mt-10 space-y-6">
          {filteredSessions.length > 0 ? (
            filteredSessions.map(session => (
              <div
                key={session.id}
                className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5"
              >
                <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-4">
                    <Image
                      src={session.tutorAvatar || '/images/user/user-01.png'}
                      alt={session.tutor}
                      width={48}
                      height={48}
                      className="h-12 w-12 shrink-0 rounded-full object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-semibold text-black dark:text-white">
                        {session.course} - {session.type}
                      </h3>
                      <p className="text-waterloo dark:text-manatee">
                        avec {session.tutor} • {session.level}
                      </p>
                      <p className="text-waterloo dark:text-manatee text-sm">
                        {session.date} à {session.time} •{' '}
                        {formatMinutes(session.duration)}
                      </p>
                    </div>
                  </div>
                  <div className="sm:text-right">
                    <span
                      className={`inline-flex max-w-full rounded-full px-3 py-1 text-sm font-medium ${getStatusColor(session.status)}`}
                    >
                      {getStatusText(session.status)}
                    </span>
                  </div>
                </div>

                {session.topics.length > 0 && (
                  <div className="mb-4">
                    <h4 className="mb-2 text-sm font-medium text-black dark:text-white">
                      Sujets abordés:
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {session.topics.map((topic, idx) => (
                        <span
                          key={idx}
                          className="bg-primary/10 text-primary rounded-full px-3 py-1 text-sm"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {session.homework && (
                  <div className="mb-4">
                    <h4 className="mb-2 text-sm font-medium text-black dark:text-white">
                      Devoirs assignés:
                    </h4>
                    <p className="text-waterloo dark:text-manatee rounded-lg bg-gray-50 p-3 text-sm dark:bg-gray-800">
                      {session.homework}
                    </p>
                  </div>
                )}

                <div className="border-stroke dark:border-strokedark flex items-center justify-between border-t pt-4">
                  <div className="flex items-center space-x-4">
                    {session.studentRating && (
                      <div className="flex items-center">
                        <span className="text-waterloo dark:text-manatee mr-2 text-sm">
                          Votre note:
                        </span>
                        <div className="flex">
                          {[...Array(5)].map((_, i) => (
                            <span
                              key={i}
                              className={`text-sm ${
                                i < session.studentRating
                                  ? 'text-yellow-500'
                                  : 'text-gray-300'
                              }`}
                            >
                              ★
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {session.tutorRating && (
                      <div className="flex items-center">
                        <span className="text-waterloo dark:text-manatee mr-2 text-sm">
                          Note tuteur:
                        </span>
                        <div className="flex">
                          {[...Array(5)].map((_, i) => (
                            <span
                              key={i}
                              className={`text-sm ${
                                i < session.tutorRating
                                  ? 'text-yellow-500'
                                  : 'text-gray-300'
                              }`}
                            >
                              ★
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex space-x-2">
                    <Link
                      href={`${spaceBase}/calendar`}
                      className="border-stroke dark:border-strokedark rounded-lg border px-4 py-2 text-sm text-black transition hover:bg-gray-50 dark:text-white dark:hover:bg-gray-800"
                    >
                      Voir le calendrier
                    </Link>
                  </div>
                </div>
              </div>
            ))
          ) : (
            <div className="animate_top border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-7.5 text-center">
              <div className="py-12">
                <div className="mb-4 text-6xl">📚</div>
                <h3 className="mb-2 text-xl font-semibold text-black dark:text-white">
                  Aucune séance trouvée
                </h3>
                <p className="text-waterloo dark:text-manatee mb-6">
                  {filter === 'all'
                    ? "Vous n'avez pas encore de séances enregistrées."
                    : `Aucune séance ${filter === 'completed' ? 'terminée' : 'en cours'} trouvée.`}
                </p>
                <Link
                  href={`${spaceBase}/calendar`}
                  className="bg-primary inline-flex items-center rounded-lg px-6 py-3 text-white transition hover:opacity-90"
                >
                  Réserver une séance
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Retour au tableau de bord */}
        <div className="mt-10 text-center">
          <Link
            href={spaceBase}
            className="border-stroke inline-flex items-center rounded-lg border px-6 py-3 text-black transition hover:bg-gray-50 dark:text-white dark:hover:bg-gray-800"
          >
            ← Retour au tableau de bord
          </Link>
        </div>
      </div>
    </main>
  );
}
