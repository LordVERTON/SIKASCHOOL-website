import { NextRequest, NextResponse } from 'next/server';
import {
  AccessError,
  accessErrorResponse,
  requireApiUser,
} from '@/lib/api-access';
import { supabaseAdmin } from '@/lib/supabase';
import { publishUserMercureUpdate } from '@/lib/mercure';
import {
  getSessionParticipantsMap,
  mergeSessionStudentIds,
} from '@/lib/session-participants';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BATCH_LIMIT = 100;

type SessionStatus =
  'PENDING' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

type SessionRow = {
  id: string;
  student_id: string | null;
  tutor_id: string | null;
  started_at: string;
  duration_minutes: number | null;
  status: SessionStatus;
};

type Transition = {
  from: 'SCHEDULED' | 'IN_PROGRESS';
  to: 'IN_PROGRESS' | 'COMPLETED';
  session: SessionRow;
};

function sessionEnd(session: SessionRow): Date {
  const start = new Date(session.started_at);
  return new Date(start.getTime() + (session.duration_minutes || 60) * 60000);
}

export async function POST(request: NextRequest) {
  try {
    // Only an authenticated administrator can run this global transition task.
    const user = await requireApiUser(request, ['ADMIN']);
    const now = new Date();

    // PENDING requests are never touched here: a tutor or an admin must decide
    // them explicitly. Only already-confirmed sessions can change state.
    const { data, error: fetchError } = await (supabaseAdmin as any)
      .from('sessions')
      .select('id, student_id, tutor_id, started_at, duration_minutes, status')
      .in('status', ['SCHEDULED', 'IN_PROGRESS'])
      .lte('started_at', now.toISOString())
      .order('started_at', { ascending: true })
      .limit(BATCH_LIMIT);

    if (fetchError) {
      console.error('Error fetching sessions:', fetchError);
      return NextResponse.json(
        { error: 'Failed to fetch sessions' },
        { status: 500 }
      );
    }

    const transitions: Transition[] = [];
    for (const session of (data || []) as SessionRow[]) {
      if (!session.started_at) continue;
      const start = new Date(session.started_at);
      if (Number.isNaN(start.getTime())) continue;
      const end = sessionEnd(session);
      const status = session.status;
      if (status !== 'SCHEDULED' && status !== 'IN_PROGRESS') continue;
      if (now > end) {
        transitions.push({ from: status, to: 'COMPLETED', session });
      } else if (now >= start && status === 'SCHEDULED') {
        transitions.push({ from: status, to: 'IN_PROGRESS', session });
      }
    }

    const groups = new Map<string, Transition[]>();
    for (const transition of transitions) {
      const key = `${transition.from}->${transition.to}`;
      const group = groups.get(key) || [];
      group.push(transition);
      groups.set(key, group);
    }

    const updatedSessions: SessionRow[] = [];
    for (const group of groups.values()) {
      const first = group[0];
      const ids = group.map(item => item.session.id);
      const patch =
        first.to === 'COMPLETED'
          ? {
              status: 'COMPLETED',
              ended_at: now.toISOString(),
              updated_at: now.toISOString(),
            }
          : { status: 'IN_PROGRESS', updated_at: now.toISOString() };

      // Conditional update: a status changed by another worker between the
      // read and this write is left untouched.
      const { data: updated, error: updateError } = await (supabaseAdmin as any)
        .from('sessions')
        .update(patch)
        .in('id', ids)
        .eq('status', first.from)
        .select(
          'id, student_id, tutor_id, started_at, duration_minutes, status'
        );

      if (updateError) {
        console.error('Error updating sessions:', updateError);
        return NextResponse.json(
          { error: 'Failed to update sessions' },
          { status: 500 }
        );
      }
      updatedSessions.push(...((updated || []) as SessionRow[]));
    }

    const startedSessions = updatedSessions.filter(
      session => session.status === 'IN_PROGRESS'
    );
    const completedSessions = updatedSessions.filter(
      session => session.status === 'COMPLETED'
    );

    console.warn(
      '[sessions/update-status]',
      JSON.stringify({
        actorId: user.id,
        started: startedSessions.length,
        completed: completedSessions.length,
        examined: (data || []).length,
      })
    );

    if (updatedSessions.length > 0) {
      const { participantsMap } = await getSessionParticipantsMap(
        updatedSessions.map(session => session.id)
      );
      const realtimeUserIds = new Set<string>();
      for (const session of updatedSessions) {
        mergeSessionStudentIds(session, participantsMap).forEach(studentId =>
          realtimeUserIds.add(studentId)
        );
        if (session.student_id) realtimeUserIds.add(session.student_id);
        if (session.tutor_id) realtimeUserIds.add(session.tutor_id);
      }
      if (realtimeUserIds.size > 0) {
        await publishUserMercureUpdate(Array.from(realtimeUserIds), {
          type: 'session',
          action: 'status-updated',
        });
      }
    }

    return NextResponse.json(
      {
        message: 'Sessions updated successfully',
        updated: updatedSessions.length,
        started: startedSessions.length,
        completed: completedSessions.length,
        sessionsUpdated: startedSessions.map(session => ({
          id: session.id,
          started_at: session.started_at,
          duration_minutes: session.duration_minutes,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    if (error instanceof AccessError) return accessErrorResponse(error);
    console.error('Session status update error:', error);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
