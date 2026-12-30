"use client";
import { getSessionStatusLabel } from '@/lib/status-labels';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import ConfirmationModal from "@/components/ConfirmationModal";
import AlertModal from "@/components/AlertModal";
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeSessions } from '@/hooks/useRealtimeSessions';

import SessionStatusBadge from '@/components/Common/SessionStatusBadge';
import SessionDetailsDialog, { type SessionPreview } from '@/components/Common/SessionDetailsDialog';
import { notifySessionUpdate } from '@/lib/session-events';

interface DashboardData {
  stats: Array<{ label: string; value: string; color: string; icon: string }>;
  upcomingSessions: Array<{ 
    id: string; 
    date: string; 
    time: string; 
    duration: number; 
    type: string; 
    participants: string; 
    subject: string;
    status: string;
    startedAt?: string;
  }>;
  recentSessions: Array<{ 
    id: string; 
    course: string; 
    type: string; 
    date: string; 
    time: string; 
    duration: number; 
    status: string; 
    participants: string[];
    rating?: number;
    topics?: string;
    homework?: string;
  }>;
  quickActions: Array<{ title: string; description: string; action: string; icon: string; color: string }>;
  tutorInfo?: {
    name: string;
    email: string;
    memberSince: string;
  };
}

export default function TutorHome() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancellingSessionId, setCancellingSessionId] = useState<string | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showAlertModal, setShowAlertModal] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [alertTitle, setAlertTitle] = useState('');
  const [alertType, setAlertType] = useState<'success' | 'error' | 'warning' | 'info'>('info');
  const [sessionToCancel, setSessionToCancel] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<SessionPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  const loadDashboard = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const res = await fetch('/api/tutor/dashboard', { credentials: 'include', cache: 'no-store', signal: controller.signal });
      if (!res.ok) throw new Error('Impossible d’actualiser votre planning. Réessayez.');
      const result: DashboardData = await res.json();
      if (controller.signal.aborted) return;
      result.upcomingSessions = result.upcomingSessions.map(s => s.startedAt ? {
        ...s, date: new Date(s.startedAt).toLocaleDateString('fr-FR'),
        time: new Date(s.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
      } : s);
      setData(result);
      setLoadError(null);
      setSelectedSession(current => {
        const updated = result.upcomingSessions.find(s => s.id === current?.id) || result.recentSessions.find(s => s.id === current?.id);
        return current && updated ? { ...current, status: updated.status } : current;
      });
    } catch (reason) {
      if (!controller.signal.aborted) setLoadError(reason instanceof Error ? reason.message : 'La connexion est indisponible.');
    } finally { if (request.current === controller) setLoading(false); }
  }, []);

  useEffect(() => {
    void loadDashboard();
    return () => request.current?.abort();
  }, [loadDashboard]);

  useRealtimeSessions({
    userId: user?.id,
    role: "tutor",
    enabled: !!user && !authLoading,
    onChange: () => {
      void loadDashboard();
    },
  });

  const handleCancelSession = (sessionId: string) => {
    setSessionToCancel(sessionId);
    setShowConfirmModal(true);
  };

  const confirmCancelSession = async () => {
    if (!sessionToCancel) return;

    try {
      setCancellingSessionId(sessionToCancel);
      
      const res = await fetch('/api/sessions/cancel', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ sessionId: sessionToCancel }),
      });

      if (res.ok) {
        notifySessionUpdate();
        await loadDashboard();
        setAlertTitle('Succès');
        setAlertMessage('Séance annulée avec succès. Les participants ont été notifiés.');
        setAlertType('success');
        setShowAlertModal(true);
      } else {
        const data = await res.json();
        if (data.hoursUntilSession) {
          setAlertTitle('Impossible d\'annuler');
          setAlertMessage(`Il reste moins de 24h avant le début (${data.hoursUntilSession}h restantes).`);
          setAlertType('warning');
        } else {
          setAlertTitle('Erreur');
          setAlertMessage(`Erreur lors de l'annulation: ${data.error}`);
          setAlertType('error');
        }
        setShowAlertModal(true);
      }
    } catch (error) {
      console.error('Error cancelling session:', error);
      setAlertTitle('Erreur');
      setAlertMessage('Une erreur est survenue lors de l\'annulation.');
      setAlertType('error');
      setShowAlertModal(true);
    } finally {
      setCancellingSessionId(null);
      setSessionToCancel(null);
    }
  };

  if (loading) return <div className="p-6">Chargement…</div>;
  if (!data) return <div role="alert" className="p-6"><p>{loadError || 'Votre planning est indisponible.'}</p><button type="button" onClick={() => void loadDashboard()} className="mt-3 min-h-11 font-semibold text-primary underline">Réessayer</button></div>;

  return (
    <main className="pb-20 pt-2 lg:pb-25 lg:pt-15 xl:pb-30">
      <div className="mx-auto max-w-c-1315 px-1 md:px-8 xl:px-0">
        <div className="animate_top">
          <div className="rounded-[28px] bg-white px-5 py-6 shadow-[0_16px_40px_rgba(15,23,42,0.06)] dark:bg-blacksection lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none lg:dark:bg-transparent">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-primary lg:hidden">Espace tuteur</p>
              <h1 className="mt-2 text-3xl font-bold leading-tight text-black dark:text-white lg:mt-0 xl:text-sectiontitle3">
                {data.tutorInfo ? `Bonjour ${data.tutorInfo.name.split(' ')[0]} !` : 'Espace Tuteur'}
              </h1>
              <p className="mt-3 text-base text-waterloo dark:text-manatee lg:mt-4 lg:text-para2">
                {data.tutorInfo ? `Membre depuis ${data.tutorInfo.memberSince}` : 'Vos séances, messages et raccourcis utiles.'}
              </p>
            </div>
            {data.tutorInfo && (
              <div className="hidden text-right sm:block">
                <p className="text-sm text-waterloo dark:text-manatee">{data.tutorInfo.email}</p>
                <p className="text-xs text-waterloo dark:text-manatee">Tuteur certifié</p>
              </div>
            )}
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 lg:hidden">
            {data.stats.slice(0, 3).map((stat, index) => (
              <div key={index} className="rounded-2xl bg-[#f7f8fb] p-3 dark:bg-black">
                <div className={`text-xl font-semibold ${stat.color}`}>{stat.value}</div>
                <div className="mt-1 text-[11px] leading-tight text-waterloo dark:text-manatee">{stat.label}</div>
              </div>
            ))}
          </div>
          </div>
        </div>

        {loadError && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{loadError} <button type="button" className="min-h-11 font-semibold underline" onClick={() => void loadDashboard()}>Réessayer</button></p>}
        {/* Stats Cards */}
        <div className="mt-10 hidden gap-7.5 md:grid-cols-2 lg:grid lg:grid-cols-4">
          {data.stats.map((stat, index) => (
            <div key={index} className="animate_top rounded-lg border border-stroke bg-white p-7.5 shadow-solid-10 dark:border-strokedark dark:bg-blacksection">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-waterloo dark:text-manatee text-sm">{stat.label}</div>
                  <div className={`text-2xl font-semibold ${stat.color}`}>{stat.value}</div>
                </div>
                <div className="text-primary/60">{stat.icon}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Quick actions */}
        <div className="mt-5 grid grid-cols-2 gap-3 lg:hidden">
          <Link href="/tutor/calendar" className="rounded-2xl bg-primary px-4 py-3 text-center text-sm font-semibold text-white">
            Créer une séance
          </Link>
          <Link href="/tutor/eleves" className="rounded-2xl bg-white px-4 py-3 text-center text-sm font-semibold text-primary shadow-[0_10px_24px_rgba(15,23,42,0.05)] dark:bg-blacksection">
            Mes élèves
          </Link>
        </div>

        <div className="mt-10 hidden animate_top rounded-lg border border-stroke bg-white p-7.5 shadow-solid-10 dark:border-strokedark dark:bg-blacksection lg:block">
          <h2 className="text-xl font-semibold text-black dark:text-white mb-6">Actions rapides</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {data.quickActions.map((a, idx) => (
              <Link key={idx} href={a.action} className={`p-6 rounded-lg ${a.color} text-white hover:opacity-90 transition-all`}>
                <div className="text-3xl mb-3">{a.icon}</div>
                <h3 className="font-semibold text-lg mb-2">{a.title}</h3>
                <p className="text-sm opacity-90">{a.description}</p>
              </Link>
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:mt-10 lg:grid-cols-2 lg:gap-7.5">
          {/* Upcoming */}
          <div className="animate_top rounded-[24px] bg-white p-5 shadow-[0_14px_34px_rgba(15,23,42,0.05)] dark:bg-blacksection lg:rounded-lg lg:border lg:border-stroke lg:p-7.5 lg:dark:border-strokedark">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-black dark:text-white">Prochaines séances</h2>
              <Link href="/tutor/calendar" className="min-h-11 py-3 text-sm font-semibold text-primary">Voir tout</Link>
            </div>
            {data.upcomingSessions.some(s => s.status === 'PENDING') && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">Des demandes attendent votre réponse. Ouvrez une séance pour la confirmer ou la refuser.</p>}
            <div className="space-y-3 lg:space-y-4">
              {data.upcomingSessions.length === 0 && <p className="rounded-2xl border border-dashed border-stroke p-5 text-sm text-waterloo dark:border-strokedark dark:text-manatee">Aucune séance à venir cette semaine. Retrouvez les autres dates dans votre calendrier.</p>}
              {data.upcomingSessions.map((s) => (
                <div key={s.id} className="rounded-2xl border border-stroke p-4 dark:border-strokedark">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-sm font-semibold text-primary">{s.time}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-black dark:text-white">{s.subject}</h3><SessionStatusBadge status={s.status} viewer="tutor" /></div>
                      <p className="mt-2 text-sm text-waterloo dark:text-manatee">avec {s.participants} · {s.duration} min</p>
                      <p className="mt-1 text-xs text-waterloo dark:text-manatee">{s.date} · {s.time} (heure locale)</p>
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setSelectedSession({ id: s.id, subject: s.subject, date: s.date, time: s.time, duration: s.duration, status: s.status, counterpart: s.participants })} className={`min-h-11 rounded-lg px-4 py-2 text-sm font-semibold ${s.status === 'PENDING' ? 'bg-primary text-white' : 'border border-stroke text-primary dark:border-strokedark'}`}>{s.status === 'PENDING' ? 'Répondre à la demande' : 'Voir la séance'}</button>
                    {['SCHEDULED', 'IN_PROGRESS'].includes(s.status) && <Link href={`/live/${s.id}`} className="min-h-11 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white">Rejoindre</Link>}
                    {s.status === 'SCHEDULED' && <button type="button" disabled={cancellingSessionId === s.id} onClick={() => handleCancelSession(s.id)} className="min-h-11 rounded-lg px-4 py-2 text-sm font-medium text-waterloo hover:text-red-700 disabled:opacity-50 dark:text-manatee">{cancellingSessionId === s.id ? 'Annulation…' : 'Annuler'}</button>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent */}
          <div className="animate_top rounded-[24px] bg-white p-5 shadow-[0_14px_34px_rgba(15,23,42,0.05)] dark:bg-blacksection lg:rounded-lg lg:border lg:border-stroke lg:p-7.5 lg:dark:border-strokedark">
            <h2 className="text-xl font-semibold text-black dark:text-white mb-6">Séances récentes</h2>
            <div className="space-y-4">
              {data.recentSessions.map((s) => (
                <div key={s.id} className="p-4 rounded-lg border border-stroke dark:border-strokedark">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <h3 className="font-medium text-black dark:text-white">{s.course} - {s.type}</h3>
                      <p className="text-sm text-waterloo dark:text-manatee">{s.participants.join(', ')}</p>
                      <p className="text-xs text-waterloo dark:text-manatee mt-1">{s.date} • {s.time} • {s.duration}min</p>
                      {s.rating && (
                        <div className="flex items-center mt-2">
                          <span className="text-xs text-waterloo dark:text-manatee mr-2">Note:</span>
                          <div className="flex">
                            {[...Array(5)].map((_, i) => (
                              <span key={i} className={`text-sm ${i < s.rating! ? 'text-yellow-400' : 'text-gray-300'}`}>⭐</span>
                            ))}
                            <span className="text-xs text-waterloo dark:text-manatee ml-1">({s.rating}/5)</span>
                          </div>
                        </div>
                      )}
                    </div>
                    <div className={`text-sm font-medium ${s.status === 'COMPLETED' ? 'text-green-600' : s.status === 'CANCELLED' ? 'text-red-600' : 'text-gray-600'}`}>
                      {getSessionStatusLabel(s.status)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <SessionDetailsDialog session={selectedSession} viewer="tutor" basePath="/tutor" onClose={() => setSelectedSession(null)} onStatusChange={status => {
        setSelectedSession(current => current ? { ...current, status } : null);
        setData(current => current ? { ...current, upcomingSessions: current.upcomingSessions.map(s => s.id === selectedSession?.id ? { ...s, status } : s) } : null);
        void loadDashboard();
      }} />
      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={confirmCancelSession}
        title="Annuler la séance"
        message="Êtes-vous sûr de vouloir annuler cette séance ?"
        confirmText="Annuler"
        cancelText="Garder"
        type="warning"
      />

      {/* Alert Modal */}
      <AlertModal
        isOpen={showAlertModal}
        onClose={() => setShowAlertModal(false)}
        title={alertTitle}
        message={alertMessage}
        type={alertType}
      />
    </main>
  );
}
