import { getSessionStatusLabel } from '@/lib/status-labels';

export function getSessionPresentation(
  status: string,
  viewer: 'tutor' | 'student' = 'student'
) {
  const states: Record<
    string,
    { label: string; help: string; className: string }
  > = {
    PENDING: {
      label: viewer === 'tutor' ? 'À confirmer' : 'En attente du tuteur',
      help:
        viewer === 'tutor'
          ? 'Confirmez ce créneau ou refusez la demande pour prévenir l’élève.'
          : 'Votre demande est enregistrée. Le tuteur doit encore confirmer le créneau.',
      className:
        'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200',
    },
    SCHEDULED: {
      label: 'Confirmée',
      help: 'Le créneau est confirmé. Retrouvez la séance dans votre calendrier.',
      className:
        'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-200',
    },
    IN_PROGRESS: {
      label: 'En cours',
      help: 'La séance a commencé. Vous pouvez rejoindre la salle.',
      className:
        'bg-blue-100 text-blue-900 dark:bg-blue-500/15 dark:text-blue-200',
    },
    COMPLETED: {
      label: 'Terminée',
      help: 'Retrouvez cette séance dans votre historique.',
      className:
        'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
    },
    CANCELLED: {
      label: 'Annulée',
      help: 'Ce créneau ne nécessite plus de réponse.',
      className:
        'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
    },
  };
  return (
    (Object.hasOwn(states, status) ? states[status] : null) || {
      label: getSessionStatusLabel(status),
      help: 'Actualisez la page pour consulter les détails de cette séance.',
      className:
        'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
    }
  );
}
