import { supabaseAdmin } from '@/lib/supabase';

export type SessionNotification = {
  id: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
  data?: Record<string, any> | null;
  session?: {
    id: string;
    status: string;
    subject: string;
    startedAt: string;
  } | null;
  canRespond?: boolean;
};

/** Reconcile legacy request notifications with the current, authorized session state. No GET writes. */
export async function attachNotificationSessions(
  items: SessionNotification[],
  viewerId: string,
  role: 'tutor' | 'student'
) {
  const ids = [
    ...new Set(
      items
        .filter(
          n => n.type === 'BOOKING' && typeof n.data?.session_id === 'string'
        )
        .map(n => n.data!.session_id as string)
    ),
  ];
  if (!ids.length) return items;
  let query = (supabaseAdmin as any)
    .from('sessions')
    .select('id, status, subject, started_at, tutor_id, student_id')
    .in('id', ids);
  if (role === 'tutor') query = query.eq('tutor_id', viewerId);
  const { data: sessions, error } = await query;
  if (error) throw error;
  const allowed = new Set<string>();
  if (role === 'student') {
    const { data: participants, error: participantError } = await (
      supabaseAdmin as any
    )
      .from('session_participants')
      .select('session_id')
      .eq('student_id', viewerId)
      .in('session_id', ids);
    if (participantError) throw participantError;
    for (const row of participants || []) allowed.add(row.session_id);
  }
  const byId = new Map<string, any>(
    (sessions || [])
      .filter(
        (s: any) =>
          role === 'tutor' || s.student_id === viewerId || allowed.has(s.id)
      )
      .map((s: any) => [s.id, s])
  );
  return items.map(item => {
    if (item.type !== 'BOOKING' || !item.data?.session_id) return item;
    const session = byId.get(item.data.session_id);
    const request =
      !item.data.action &&
      (item.data.source === 'lead_first_session' || /demand/i.test(item.title));
    const resolved = !!session && session.status !== 'PENDING';
    const titles: Record<string, string> = {
      SCHEDULED: 'Séance confirmée',
      IN_PROGRESS: 'Séance en cours',
      COMPLETED: 'Séance terminée',
      CANCELLED: 'Séance annulée',
    };
    return {
      ...item,
      ...(request && resolved
        ? {
            title: titles[session.status] || item.title,
            message:
              role === 'tutor'
                ? 'Cette demande a été traitée. Retrouvez la séance dans votre calendrier.'
                : 'Le statut de votre séance a été mis à jour. Retrouvez les détails dans votre calendrier.',
          }
        : {}),
      isRead: item.isRead || (role === 'tutor' && request && resolved),
      session: session
        ? {
            id: session.id,
            status: session.status,
            subject: session.subject,
            startedAt: session.started_at,
          }
        : null,
      canRespond: role === 'tutor' && request && session?.status === 'PENDING',
    };
  });
}
