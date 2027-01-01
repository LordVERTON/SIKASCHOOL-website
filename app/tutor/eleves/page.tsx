'use client';
import { getSessionStatusLabel } from '@/lib/status-labels';
import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';

interface StudentLeadDetails {
  civility?: string;
  guardianFirstName?: string;
  guardianLastName?: string;
  email?: string;
  phone?: string;
  zip?: string;
  level?: string;
  subject?: string;
  goal?: string;
  goalOther?: string;
  goalSummary?: string;
  contest?: string;
  capturedAt?: string;
}

interface StudentData {
  id: string;
  nom: string;
  niveau: string;
  matiere: string;
  statut: string;
  dernier: string;
  avatar?: string;
  email: string;
  academic_goals: string;
  intake?: StudentLeadDetails | null;
  phone?: string;
  postalCode?: string;
}

interface StudentSessions {
  student: any;
  sessions: any[];
  sessionsByMonth: any;
  statistics: {
    totalSessions: number;
    completedSessions: number;
    totalHours: number;
    averageRating: number;
    lastSession: any;
  };
}

export default function TutorEleves() {
  const [rows, setRows] = useState<StudentData[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeOnly, setActiveOnly] = useState(true);
  const [activeTabByStudent, setActiveTabByStudent] = useState<any>({});
  const [selectedMonthByStudent, setSelectedMonthByStudent] = useState<any>({});
  const [studentSessions, setStudentSessions] = useState<
    Record<string, StudentSessions>
  >({});
  const [loadingSessions, setLoadingSessions] = useState<
    Record<string, boolean>
  >({});

  const monthOptions = useMemo(() => {
    const now = new Date();
    const arr: Array<{ value: string; label: string }> = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('fr-FR', {
        month: 'long',
        year: 'numeric',
      });
      arr.push({ value, label });
    }
    return arr;
  }, []);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/tutor/students', {
          credentials: 'include',
        });
        if (res.ok) {
          const data = await res.json();
          const mapped = (data.students || []).map((s: any) => {
            const intake: StudentLeadDetails | null = s.intake || null;
            return {
              id: s.id,
              nom: s.name,
              niveau: s.level,
              matiere:
                s.preferredSubject ||
                intake?.subject ||
                s.academic_goals ||
                'Général',
              statut: 'Actif',
              dernier: s.assignedAt
                ? new Date(s.assignedAt).toLocaleDateString('fr-FR')
                : '—',
              avatar: s.avatar_url || '/images/user/user-01.png',
              email: s.email,
              academic_goals: s.academic_goals || '',
              intake,
              phone: s.phone || intake?.phone || '',
              postalCode: s.postalCode || intake?.zip || '',
            } as StudentData;
          });
          setRows(mapped);
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const loadStudentSessions = async (studentId: string) => {
    if (studentSessions[studentId] || loadingSessions[studentId]) return;

    setLoadingSessions(prev => ({ ...prev, [studentId]: true }));
    try {
      const res = await fetch(
        `/api/tutor/student-sessions?studentId=${studentId}`,
        { credentials: 'include' }
      );
      if (res.ok) {
        const data = await res.json();
        setStudentSessions(prev => ({ ...prev, [studentId]: data }));
      }
    } catch (error) {
      console.error('Erreur lors du chargement des sessions:', error);
    } finally {
      setLoadingSessions(prev => ({ ...prev, [studentId]: false }));
    }
  };

  if (loading) {
    return (
      <main className="pt-15 pb-20 lg:pb-25 xl:pb-30">
        <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
          <h1 className="xl:text-sectiontitle3 text-3xl font-bold text-black dark:text-white">
            Mes élèves
          </h1>
          <div className="border-stroke dark:border-strokedark mt-10 h-40 animate-pulse rounded-lg border"></div>
        </div>
      </main>
    );
  }

  return (
    <main className="pt-15 pb-20 lg:pb-25 xl:pb-30">
      <div className="max-w-c-1315 mx-auto px-4 md:px-8 xl:px-0">
        <h1 className="xl:text-sectiontitle3 text-3xl font-bold text-black dark:text-white">
          Mes élèves
        </h1>

        <div className="mt-6 flex items-center justify-between">
          <div className="text-waterloo dark:text-manatee text-sm">
            Élèves actifs ou récents seulement
          </div>
          <button
            onClick={() => setActiveOnly(v => !v)}
            className={`relative h-6 w-11 rounded-full transition ${activeOnly ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-600'}`}
            aria-pressed={activeOnly}
          >
            <span
              className={`absolute top-0.5 ${activeOnly ? 'right-0.5' : 'left-0.5'} h-5 w-5 rounded-full bg-white transition`}
            ></span>
          </button>
        </div>

        <div className="mt-6 space-y-4">
          {rows.map(r => (
            <div
              key={r.id}
              className="border-stroke shadow-solid-10 dark:border-strokedark dark:bg-blacksection rounded-lg border bg-white p-5"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex items-center gap-4">
                  <Image
                    src={r.avatar || '/images/user/user-01.png'}
                    alt={r.nom}
                    width={48}
                    height={48}
                    className="h-12 w-12 flex-shrink-0 rounded-full object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-black dark:text-white">
                        {r.nom}
                      </h3>
                      <span className="bg-primary/10 text-primary rounded px-2 py-0.5 text-xs">
                        {r.niveau}
                      </span>
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-gray-800 dark:text-blue-300">
                        {r.matiere}
                      </span>
                      <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-700 dark:bg-gray-800 dark:text-green-300">
                        Dernier cours: {r.dernier}
                      </span>
                    </div>
                    <div className="text-waterloo dark:text-manatee mt-1 text-xs">
                      Statut: {r.statut}
                    </div>
                  </div>
                </div>
                <div className="relative self-start sm:self-auto">
                  <details className="group">
                    <summary className="border-stroke dark:border-strokedark cursor-pointer list-none rounded-md border px-3 py-1.5 text-sm text-black transition hover:opacity-90 dark:text-white">
                      Actions
                    </summary>
                    <div className="border-stroke dark:border-strokedark dark:bg-blacksection absolute right-0 z-10 mt-2 w-56 rounded-md border bg-white p-1 shadow-lg">
                      <a
                        href={`/tutor/eleves?declare=${encodeURIComponent(r.id)}`}
                        className="block rounded px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        Déclarer un cours
                      </a>
                      <a
                        href={`/tutor/eleves?end=${encodeURIComponent(r.id)}`}
                        className="block rounded px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        Signaler la fin des cours
                      </a>
                      <Link
                        href={`/tutor/statistics?student=${encodeURIComponent(r.id)}`}
                        className="block rounded px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                      >
                        Statistiques
                      </Link>
                    </div>
                  </details>
                </div>
              </div>

              <div className="mt-4">
                <div className="border-stroke dark:border-strokedark flex items-center gap-4 overflow-x-auto border-b pb-2 text-sm">
                  <button
                    onClick={() => {
                      setActiveTabByStudent((s: any) => ({
                        ...s,
                        [r.id]: 'cours',
                      }));
                      loadStudentSessions(r.id);
                    }}
                    className={`${(activeTabByStudent[r.id] ?? 'cours') === 'cours' ? 'text-primary' : 'text-waterloo dark:text-manatee'}`}
                  >
                    Cours
                  </button>
                  <button
                    onClick={() =>
                      setActiveTabByStudent((s: any) => ({
                        ...s,
                        [r.id]: 'coord',
                      }))
                    }
                    className={`${(activeTabByStudent[r.id] ?? 'cours') === 'coord' ? 'text-primary' : 'text-waterloo dark:text-manatee'}`}
                  >
                    Coordonnées
                  </button>
                </div>

                {(activeTabByStudent[r.id] ?? 'cours') === 'cours' && (
                  <div className="mt-3">
                    {loadingSessions[r.id] ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="border-primary h-8 w-8 animate-spin rounded-full border-b-2"></div>
                        <span className="text-waterloo dark:text-manatee ml-2 text-sm">
                          Chargement des sessions...
                        </span>
                      </div>
                    ) : studentSessions[r.id] ? (
                      <>
                        <div className="mb-4 grid gap-4 md:grid-cols-4">
                          <div className="border-stroke dark:border-strokedark rounded-lg border bg-gray-50 p-3 text-center dark:bg-gray-800">
                            <div className="text-primary text-2xl font-bold">
                              {studentSessions[r.id].statistics.totalSessions}
                            </div>
                            <div className="text-waterloo dark:text-manatee text-xs">
                              Sessions totales
                            </div>
                          </div>
                          <div className="border-stroke dark:border-strokedark rounded-lg border bg-gray-50 p-3 text-center dark:bg-gray-800">
                            <div className="text-2xl font-bold text-green-600">
                              {
                                studentSessions[r.id].statistics
                                  .completedSessions
                              }
                            </div>
                            <div className="text-waterloo dark:text-manatee text-xs">
                              Terminées
                            </div>
                          </div>
                          <div className="border-stroke dark:border-strokedark rounded-lg border bg-gray-50 p-3 text-center dark:bg-gray-800">
                            <div className="text-2xl font-bold text-blue-600">
                              {studentSessions[r.id].statistics.totalHours}h
                            </div>
                            <div className="text-waterloo dark:text-manatee text-xs">
                              Heures totales
                            </div>
                          </div>
                          <div className="border-stroke dark:border-strokedark rounded-lg border bg-gray-50 p-3 text-center dark:bg-gray-800">
                            <div className="text-2xl font-bold text-yellow-600">
                              {studentSessions[r.id].statistics.averageRating}/5
                            </div>
                            <div className="text-waterloo dark:text-manatee text-xs">
                              Note moyenne
                            </div>
                          </div>
                        </div>

                        <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <select
                            value={
                              selectedMonthByStudent[r.id] ||
                              monthOptions[0]?.value
                            }
                            onChange={e =>
                              setSelectedMonthByStudent((s: any) => ({
                                ...s,
                                [r.id]: e.target.value,
                              }))
                            }
                            className="border-stroke dark:border-strokedark w-full rounded-md border bg-transparent px-2 py-1 text-sm sm:w-auto"
                          >
                            {monthOptions.map(m => (
                              <option key={m.value} value={m.value}>
                                {m.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        {(() => {
                          const selectedMonth =
                            selectedMonthByStudent[r.id] ||
                            monthOptions[0]?.value;
                          const monthSessions =
                            studentSessions[r.id].sessionsByMonth[
                              selectedMonth
                            ] || [];
                          const monthHours =
                            monthSessions
                              .filter((s: any) => s.status === 'COMPLETED')
                              .reduce(
                                (sum: number, s: any) =>
                                  sum + (s.duration_minutes || 0),
                                0
                              ) / 60;

                          return (
                            <>
                              <div className="border-stroke dark:border-strokedark rounded-md border p-3 text-sm">
                                {monthSessions.length} session(s) pour un total
                                de {Math.round(monthHours * 10) / 10}h
                              </div>
                              {monthSessions.length > 0 ? (
                                <div className="mt-2 overflow-x-auto">
                                  <table className="w-full text-left text-sm">
                                    <thead>
                                      <tr className="text-waterloo dark:text-manatee">
                                        <th className="py-2 pr-4">Date</th>
                                        <th className="py-2 pr-4">Matière</th>
                                        <th className="py-2 pr-4">Durée</th>
                                        <th className="py-2 pr-0">Statut</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {monthSessions.map(
                                        (session: any, idx: number) => (
                                          <tr
                                            key={idx}
                                            className="border-stroke dark:border-strokedark border-t"
                                          >
                                            <td className="py-2 pr-4">
                                              {new Date(
                                                session.started_at
                                              ).toLocaleDateString('fr-FR')}
                                            </td>
                                            <td className="py-2 pr-4">
                                              {session.subject}
                                            </td>
                                            <td className="py-2 pr-4">
                                              {session.duration_minutes}min
                                            </td>
                                            <td className="py-2 pr-0">
                                              <span
                                                className={`rounded px-2 py-0.5 text-xs ${
                                                  session.status === 'COMPLETED'
                                                    ? 'bg-green-100 text-green-700 dark:bg-gray-800 dark:text-green-300'
                                                    : session.status ===
                                                        'SCHEDULED'
                                                      ? 'bg-blue-100 text-blue-700 dark:bg-gray-800 dark:text-blue-300'
                                                      : session.status ===
                                                          'PENDING'
                                                        ? 'bg-red-100 text-red-700 dark:bg-gray-800 dark:text-red-300'
                                                        : session.status ===
                                                            'IN_PROGRESS'
                                                          ? 'bg-yellow-100 text-yellow-700 dark:bg-gray-800 dark:text-yellow-300'
                                                          : 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                                                }`}
                                              >
                                                {getSessionStatusLabel(
                                                  session.status
                                                )}
                                              </span>
                                            </td>
                                          </tr>
                                        )
                                      )}
                                    </tbody>
                                  </table>
                                </div>
                              ) : (
                                <div className="text-waterloo dark:text-manatee py-4 text-center text-sm">
                                  Aucune session pour ce mois
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </>
                    ) : (
                      <div className="text-waterloo dark:text-manatee py-4 text-center text-sm">
                        Cliquez sur "Cours" pour charger les sessions
                      </div>
                    )}
                  </div>
                )}

                {(activeTabByStudent[r.id] ?? 'cours') === 'coord' && (
                  <div className="mt-3 grid gap-6 text-sm md:grid-cols-2">
                    <div>
                      <h4 className="mb-2 font-medium text-black dark:text-white">
                        Informations étudiant
                      </h4>
                      <div className="space-y-2">
                        <div>
                          <span className="text-waterloo dark:text-manatee font-medium">
                            Nom complet:
                          </span>
                          <div className="text-black dark:text-white">
                            {r.nom}
                          </div>
                        </div>
                        <div>
                          <span className="text-waterloo dark:text-manatee font-medium">
                            E-mail :
                          </span>
                          <div className="text-black dark:text-white">
                            {r.email}
                          </div>
                        </div>
                        <div>
                          <span className="text-waterloo dark:text-manatee font-medium">
                            Niveau:
                          </span>
                          <div className="text-black dark:text-white">
                            {r.niveau}
                          </div>
                        </div>
                        <div>
                          <span className="text-waterloo dark:text-manatee font-medium">
                            Objectifs académiques:
                          </span>
                          <div className="text-black dark:text-white">
                            {r.intake?.goalSummary ||
                              r.intake?.goalOther ||
                              r.intake?.goal ||
                              r.academic_goals ||
                              'Non spécifiés'}
                          </div>
                          {r.intake?.contest && (
                            <div className="text-waterloo dark:text-manatee mt-1 text-xs">
                              Concours visé : {r.intake.contest}
                            </div>
                          )}
                        </div>
                        <div>
                          <span className="text-waterloo dark:text-manatee font-medium">
                            Dernière activité:
                          </span>
                          <div className="text-black dark:text-white">
                            {r.dernier}
                          </div>
                        </div>
                        <div>
                          <span className="text-waterloo dark:text-manatee font-medium">
                            Téléphone:
                          </span>
                          <div className="text-black dark:text-white">
                            {r.phone || '—'}
                          </div>
                        </div>
                        <div>
                          <span className="text-waterloo dark:text-manatee font-medium">
                            Code postal:
                          </span>
                          <div className="text-black dark:text-white">
                            {r.postalCode || '—'}
                          </div>
                        </div>
                        {r.intake && (
                          <div>
                            <span className="text-waterloo dark:text-manatee font-medium">
                              Responsable légal:
                            </span>
                            <div className="text-black dark:text-white">
                              {r.intake.civility ? `${r.intake.civility} ` : ''}
                              {[
                                r.intake.guardianFirstName,
                                r.intake.guardianLastName,
                              ]
                                .filter(Boolean)
                                .join(' ') || 'Non communiqué'}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <div>
                      <h4 className="mb-2 font-medium text-black dark:text-white">
                        Actions rapides
                      </h4>
                      <div className="space-y-2">
                        <Link
                          href={`/tutor/calendar?student=${encodeURIComponent(r.id)}`}
                          className="border-stroke text-primary dark:border-strokedark block w-full rounded-md border px-3 py-2 text-center text-sm transition hover:opacity-90"
                        >
                          Voir le calendrier
                        </Link>
                        <Link
                          href={`/tutor/statistics?student=${encodeURIComponent(r.id)}`}
                          className="border-stroke text-primary dark:border-strokedark block w-full rounded-md border px-3 py-2 text-center text-sm transition hover:opacity-90"
                        >
                          Statistiques détaillées
                        </Link>
                        <button
                          onClick={() => {
                            setActiveTabByStudent((s: any) => ({
                              ...s,
                              [r.id]: 'cours',
                            }));
                            loadStudentSessions(r.id);
                          }}
                          className="border-stroke text-primary dark:border-strokedark block w-full rounded-md border px-3 py-2 text-center text-sm transition hover:opacity-90"
                        >
                          Voir les sessions
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
