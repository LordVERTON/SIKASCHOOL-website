'use client';

import { useId } from 'react';
import Link from 'next/link';
import Dialog from '@/components/Common/Dialog';
import SessionStatusBadge from '@/components/Common/SessionStatusBadge';
import SessionRequestActions from '@/components/Common/SessionRequestActions';
import { getSessionPresentation } from '@/lib/session-presentation';

export type SessionPreview = {
  id: string;
  subject: string;
  date: string;
  time: string;
  duration: number;
  status: string;
  counterpart: string;
};
export default function SessionDetailsDialog({
  session,
  viewer,
  basePath,
  onClose,
  onStatusChange,
}: {
  session: SessionPreview | null;
  viewer: 'tutor' | 'student';
  basePath: string;
  onClose: () => void;
  onStatusChange: (status: string) => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  if (!session) return null;
  const state = getSessionPresentation(session.status, viewer);
  return (
    <Dialog
      isOpen
      onClose={onClose}
      labelledBy={titleId}
      describedBy={descriptionId}
      className="max-w-xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="sika-eyebrow">Prochaine séance</p>
          <h2
            id={titleId}
            className="mt-2 text-2xl font-bold text-black dark:text-white"
          >
            {session.subject}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer les détails de la séance"
          className="border-stroke dark:border-strokedark flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-xl text-black dark:text-white"
        >
          ×
        </button>
      </div>
      <div className="mt-5">
        <SessionStatusBadge status={session.status} viewer={viewer} />
      </div>
      <p
        id={descriptionId}
        className="text-waterloo dark:text-manatee mt-3 text-sm leading-relaxed"
        role="status"
      >
        {state.help}
      </p>
      <dl className="bg-primary/5 my-6 grid grid-cols-2 gap-4 rounded-2xl p-5 dark:bg-white/5">
        <div>
          <dt className="text-waterloo dark:text-manatee text-xs font-medium">
            Date
          </dt>
          <dd className="mt-1 font-semibold text-black dark:text-white">
            {session.date}
          </dd>
        </div>
        <div>
          <dt className="text-waterloo dark:text-manatee text-xs font-medium">
            Heure locale · durée
          </dt>
          <dd className="mt-1 font-semibold text-black dark:text-white">
            {session.time} · {session.duration} min
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-waterloo dark:text-manatee text-xs font-medium">
            {viewer === 'tutor' ? 'Élève' : 'Tuteur'}
          </dt>
          <dd className="mt-1 font-semibold text-black dark:text-white">
            {session.counterpart}
          </dd>
        </div>
      </dl>
      {viewer === 'tutor' && session.status === 'PENDING' && (
        <SessionRequestActions
          sessionId={session.id}
          status={session.status}
          onStatusChange={onStatusChange}
        />
      )}
      <div className="border-stroke dark:border-strokedark mt-5 flex flex-wrap gap-3 border-t pt-5">
        {['SCHEDULED', 'IN_PROGRESS'].includes(session.status) && (
          <Link
            href={`/live/${session.id}`}
            className="bg-primary min-h-11 rounded-lg px-5 py-3 text-sm font-semibold text-white"
          >
            Rejoindre la séance
          </Link>
        )}
        <Link
          href={`${basePath}/calendar`}
          className="border-stroke text-primary dark:border-strokedark min-h-11 rounded-lg border px-4 py-3 text-sm font-semibold"
        >
          Voir le calendrier
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="text-waterloo dark:text-manatee min-h-11 px-4 py-2 text-sm font-medium"
        >
          Fermer
        </button>
      </div>
    </Dialog>
  );
}
