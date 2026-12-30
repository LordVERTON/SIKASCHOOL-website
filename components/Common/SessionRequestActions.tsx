'use client';

import { useRef, useState } from 'react';
import { notifySessionUpdate } from '@/lib/session-events';
import { getSessionPresentation } from '@/lib/session-presentation';

type Props = {
  sessionId: string;
  status: string;
  onStatusChange?: (status: string) => void;
};
export default function SessionRequestActions({
  sessionId,
  status,
  onStatusChange,
}: Props) {
  const [processing, setProcessing] = useState<'ACCEPT' | 'REJECT' | null>(
    null
  );
  const [confirmReject, setConfirmReject] = useState(false);
  const [resolvedStatus, setResolvedStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const currentStatus = resolvedStatus || status;

  const respond = async (action: 'ACCEPT' | 'REJECT') => {
    if (busy.current) return;
    busy.current = true;
    setProcessing(action);
    setError(null);
    try {
      const response = await fetch('/api/tutor/sessions/action', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, action }),
      });
      const result = await response.json();
      if (result.sessionStatus) {
        setResolvedStatus(result.sessionStatus);
        onStatusChange?.(result.sessionStatus);
        notifySessionUpdate();
      }
      if (!response.ok)
        throw new Error(
          result.error || 'Impossible de traiter cette demande. Réessayez.'
        );
      setConfirmReject(false);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'La connexion a échoué. Réessayez.'
      );
    } finally {
      busy.current = false;
      setProcessing(null);
    }
  };

  if (currentStatus !== 'PENDING')
    return (
      <p
        role="status"
        className={`rounded-xl p-3 text-sm font-medium ${getSessionPresentation(currentStatus, 'tutor').className}`}
      >
        {getSessionPresentation(currentStatus, 'tutor').label} · La demande a
        été traitée.
      </p>
    );
  return (
    <div className="space-y-3" aria-busy={!!processing}>
      {confirmReject ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900 dark:bg-amber-500/10">
          <p className="text-sm font-medium text-black dark:text-white">
            Refuser cette demande ?
          </p>
          <p className="text-waterloo dark:text-manatee mt-1 text-sm">
            L’élève sera prévenu et pourra demander un autre créneau.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!!processing}
              onClick={() => void respond('REJECT')}
              className="min-h-11 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {processing ? 'Refus en cours…' : 'Oui, refuser'}
            </button>
            <button
              type="button"
              disabled={!!processing}
              onClick={() => setConfirmReject(false)}
              className="border-stroke dark:border-strokedark min-h-11 rounded-lg border px-4 py-2 text-sm font-semibold text-black dark:text-white"
            >
              Garder la demande
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!!processing}
            onClick={() => void respond('ACCEPT')}
            className="bg-primary min-h-11 rounded-lg px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
          >
            {processing ? 'Confirmation…' : 'Confirmer la séance'}
          </button>
          <button
            type="button"
            disabled={!!processing}
            onClick={() => setConfirmReject(true)}
            className="border-stroke text-waterloo dark:border-strokedark dark:text-manatee min-h-11 rounded-lg border px-4 py-2 text-sm font-medium transition hover:border-red-400 hover:text-red-700"
          >
            Refuser
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
