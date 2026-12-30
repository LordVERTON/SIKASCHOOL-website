import { supabaseAdmin } from '@/lib/supabase';
import {
  getSessionParticipantsMap,
  mergeSessionStudentIds,
} from '@/lib/session-participants';
import { publishUserMercureUpdate } from '@/lib/mercure';
import { sendStudentSessionDecisionEmail } from '@/lib/registration-emails';

type Decision = 'ACCEPT' | 'REJECT';
type DecisionResult =
  | {
      ok: true;
      sessionId: string;
      sessionStatus: string;
      alreadyProcessed: boolean;
    }
  | { ok: false; httpStatus: number; error: string; sessionStatus?: string };

async function markTutorRequestRead(tutorId: string, sessionId: string) {
  const { error } = await (supabaseAdmin as any)
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', tutorId)
    .eq('type', 'BOOKING')
    .eq('data->>session_id', sessionId);
  if (error)
    console.error('[session-decision] Notification update failed:', error.code);
}

/** A single guarded transition is shared by the calendar, dashboard and notifications. */
export async function decideSessionRequest(
  tutorId: string,
  sessionId: string,
  action: Decision
): Promise<DecisionResult> {
  const targetStatus = action === 'ACCEPT' ? 'SCHEDULED' : 'CANCELLED';
  const { data: session, error } = await (supabaseAdmin as any)
    .from('sessions')
    .select(
      'id, tutor_id, status, student_id, subject, started_at, duration_minutes'
    )
    .eq('id', sessionId)
    .eq('tutor_id', tutorId)
    .single();
  if (error || !session)
    return { ok: false, httpStatus: 404, error: 'Séance introuvable.' };

  if (session.status === targetStatus) {
    await markTutorRequestRead(tutorId, sessionId);
    return {
      ok: true,
      sessionId,
      sessionStatus: targetStatus,
      alreadyProcessed: true,
    };
  }
  if (session.status !== 'PENDING') {
    return {
      ok: false,
      httpStatus: 409,
      error: 'Cette demande a déjà été traitée. Son statut a été actualisé.',
      sessionStatus: session.status,
    };
  }

  const { data: updated, error: updateError } = await (supabaseAdmin as any)
    .from('sessions')
    .update({ status: targetStatus })
    .eq('id', sessionId)
    .eq('tutor_id', tutorId)
    .eq('status', 'PENDING')
    .select('id, status')
    .maybeSingle();
  if (updateError)
    return {
      ok: false,
      httpStatus: 500,
      error: 'Impossible de traiter cette demande. Réessayez.',
    };
  if (!updated) {
    const { data: current } = await (supabaseAdmin as any)
      .from('sessions')
      .select('status')
      .eq('id', sessionId)
      .eq('tutor_id', tutorId)
      .single();
    if (current?.status === targetStatus) {
      await markTutorRequestRead(tutorId, sessionId);
      return {
        ok: true,
        sessionId,
        sessionStatus: targetStatus,
        alreadyProcessed: true,
      };
    }
    return {
      ok: false,
      httpStatus: 409,
      error: 'La séance a changé. Vérifiez son statut avant de continuer.',
      sessionStatus: current?.status,
    };
  }

  const { participantsMap } = await getSessionParticipantsMap([sessionId]);
  const studentIds = mergeSessionStudentIds(session, participantsMap);
  const [studentResult, tutorResult, parentResult] = await Promise.all([
    (supabaseAdmin as any)
      .from('profiles')
      .select('id, email, first_name')
      .in('id', studentIds),
    (supabaseAdmin as any)
      .from('profiles')
      .select('first_name, last_name')
      .eq('id', tutorId)
      .single(),
    (supabaseAdmin as any)
      .from('students')
      .select('parents_linked')
      .in('user_id', studentIds),
  ]);
  const students = studentResult.data || [];
  const tutorName =
    tutorResult.data?.first_name ||
    tutorResult.data?.last_name ||
    'Votre tuteur';
  const parentIds = (parentResult.data || [])
    .map((row: any) => row.parents_linked)
    .filter((id: unknown) => typeof id === 'string');
  const date = new Date(session.started_at).toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    dateStyle: 'long',
    timeStyle: 'short',
  });
  const accepted = action === 'ACCEPT';

  // Resolve the original requests before adding the new, unread student result.
  const { error: readError } = await (supabaseAdmin as any)
    .from('notifications')
    .update({ is_read: true })
    .in('user_id', [tutorId, ...studentIds])
    .eq('type', 'BOOKING')
    .eq('data->>session_id', sessionId);
  if (readError)
    console.error(
      '[session-decision] Request read update failed:',
      readError.code
    );

  const notifications = studentIds.map(studentId => ({
    user_id: studentId,
    type: 'BOOKING',
    title: accepted ? 'Séance confirmée' : 'Séance refusée',
    message: accepted
      ? `${tutorName} a confirmé votre séance de ${session.subject || 'cours'} le ${date} (heure de Paris).`
      : `${tutorName} a refusé votre demande de séance de ${session.subject || 'cours'}. Vous pouvez demander un autre créneau.`,
    data: {
      session_id: sessionId,
      action: accepted ? 'ACCEPTED' : 'REJECTED',
      tutor_name: tutorName,
      subject: session.subject,
      started_at: session.started_at,
    },
  }));
  if (notifications.length) {
    const { error: notificationError } = await (supabaseAdmin as any)
      .from('notifications')
      .insert(notifications);
    if (notificationError)
      console.error(
        '[session-decision] Student notification failed:',
        notificationError.code
      );
  }

  await publishUserMercureUpdate([tutorId, ...studentIds, ...parentIds], {
    type: 'session',
    action: accepted ? 'accepted' : 'rejected',
    userId: tutorId,
    sessionId,
  });
  const deliveries = await Promise.allSettled(
    students
      .filter((student: any) => student.email)
      .map((student: any) =>
        sendStudentSessionDecisionEmail({
          studentEmail: student.email,
          studentFirstName: student.first_name || '',
          tutorName,
          action: accepted ? 'ACCEPTED' : 'REJECTED',
          subject: session.subject || 'Séance',
          startedAt: session.started_at,
        })
      )
  );
  if (deliveries.some(result => result.status === 'rejected'))
    console.error(
      '[session-decision] A decision email could not be delivered to the provider.'
    );
  return {
    ok: true,
    sessionId,
    sessionStatus: targetStatus,
    alreadyProcessed: false,
  };
}
