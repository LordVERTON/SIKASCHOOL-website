'use client';

import Link from 'next/link';
import type { SessionNotification } from '@/lib/notification-sessions';
import SessionStatusBadge from '@/components/Common/SessionStatusBadge';
import SessionRequestActions from '@/components/Common/SessionRequestActions';

const categories: Record<string, string> = {
  BOOKING: 'Séance',
  SYSTEM: 'Information',
  PASSWORD: 'Sécurité',
  PROFILE: 'Profil',
  MESSAGE: 'Message',
  ASSIGNMENT: 'Tuteur',
  TUTOR_ASSIGNMENT: 'Tuteur',
};
export default function NotificationCard({
  notification: n,
  viewer,
  basePath,
  onRead,
}: {
  notification: SessionNotification;
  viewer: 'tutor' | 'student';
  basePath: string;
  onRead?: (id: string) => void;
}) {
  const registration =
    n.type === 'SYSTEM' && n.data?.action === 'NEW_STUDENT_REGISTRATION';
  const href = n.session
    ? `${basePath}/calendar`
    : registration && viewer === 'tutor'
      ? `/tutor/administration?tab=assignments&studentId=${encodeURIComponent(n.data?.student_id || '')}`
      : ['ASSIGNMENT', 'TUTOR_ASSIGNMENT'].includes(n.type)
        ? `${basePath}/${viewer === 'tutor' ? 'eleves' : 'tutors'}`
        : ['PROFILE', 'PASSWORD'].includes(n.type)
          ? `${basePath}/profile`
          : n.type === 'MESSAGE'
            ? `${basePath}/messages`
            : null;
  return (
    <article
      className={`dark:bg-blacksection rounded-2xl border bg-white p-4 sm:p-5 ${n.isRead ? 'border-stroke dark:border-strokedark' : 'border-primary/25 ring-primary/5 shadow-sm ring-1'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-waterloo dark:text-manatee flex items-center gap-2 text-xs font-medium">
          <span>{categories[n.type] || 'Notification'}</span>
          {!n.isRead && (
            <span className="bg-primary/10 text-primary rounded-full px-2 py-1">
              Non lue
            </span>
          )}
        </div>
        {n.session && (
          <SessionStatusBadge status={n.session.status} viewer={viewer} />
        )}
      </div>
      <h3 className="mt-3 text-base leading-snug font-semibold text-black dark:text-white">
        {n.title}
      </h3>
      <p className="text-waterloo dark:text-manatee mt-2 text-sm leading-relaxed">
        {n.message}
      </p>
      {n.session && (
        <p className="mt-3 text-sm font-medium text-black dark:text-white">
          {n.session.subject} ·{' '}
          {new Date(n.session.startedAt).toLocaleString('fr-FR', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </p>
      )}
      {viewer === 'student' && n.session?.status === 'PENDING' && (
        <p className="mt-2 text-sm text-amber-900 dark:text-amber-200">
          Aucune nouvelle action n’est nécessaire : votre tuteur doit confirmer
          le créneau.
        </p>
      )}
      {n.type === 'BOOKING' && n.data?.session_id && n.session === null && (
        <p className="text-waterloo dark:text-manatee mt-2 text-sm">
          Cette séance n’est plus disponible.
        </p>
      )}
      {n.canRespond && n.session && viewer === 'tutor' && (
        <div className="mt-4">
          <SessionRequestActions
            sessionId={n.session.id}
            status={n.session.status}
          />
        </div>
      )}
      <div className="border-stroke dark:border-strokedark mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <time
          dateTime={n.createdAt}
          className="text-waterloo dark:text-manatee text-xs"
        >
          {new Date(n.createdAt).toLocaleString('fr-FR', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </time>
        <div className="flex flex-wrap items-center gap-3">
          {!n.isRead && onRead && (
            <button
              type="button"
              onClick={() => onRead(n.id)}
              className="text-waterloo dark:text-manatee min-h-11 text-xs font-semibold underline-offset-4 hover:underline"
            >
              Marquer comme lue
            </button>
          )}
          {href && (
            <Link
              href={href}
              className="text-primary inline-flex min-h-11 items-center text-sm font-semibold"
            >
              {registration
                ? 'Voir les affectations'
                : n.session
                  ? 'Voir le calendrier'
                  : 'Consulter'}{' '}
              <span aria-hidden="true" className="ml-1">
                →
              </span>
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
