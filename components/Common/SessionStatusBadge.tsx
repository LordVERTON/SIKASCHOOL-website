import { getSessionPresentation } from '@/lib/session-presentation';

export default function SessionStatusBadge({
  status,
  viewer = 'student',
}: {
  status: string;
  viewer?: 'tutor' | 'student';
}) {
  const state = getSessionPresentation(status, viewer);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${state.className}`}
    >
      <span aria-hidden="true">
        {status === 'SCHEDULED' ? '✓' : status === 'PENDING' ? '◷' : '•'}
      </span>
      {state.label}
    </span>
  );
}
