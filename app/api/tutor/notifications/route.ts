import { NextRequest, NextResponse } from 'next/server';
import { getUserSession } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';
import { canAccessTutorFeatures } from '@/lib/admin-permissions';
import { decideSessionRequest } from '@/lib/session-decisions';
import { attachNotificationSessions } from '@/lib/notification-sessions';
import { publishUserMercureUpdate } from '@/lib/mercure';
import { originGuard } from '@/lib/api-access';

// GET tutor notifications
export async function GET() {
  try {
    const user = await getUserSession();
    if (!user || !canAccessTutorFeatures(user)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: notifications, error } = await supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erreur lors de la récupération des notifications:', error);
      throw error as any;
    }

    if (!notifications || notifications.length === 0) {
      return NextResponse.json([]);
    }

    const formatted = notifications.map((n: any) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      type: n.type,
      isRead: n.is_read,
      createdAt: n.created_at,
      data: n.data || null,
    }));

    return NextResponse.json(
      await attachNotificationSessions(formatted, user.id, 'tutor')
    );
  } catch (error) {
    console.error('Erreur dans GET /api/tutor/notifications:', error);
    return NextResponse.json(
      { error: 'Erreur lors de la récupération des notifications' },
      { status: 500 }
    );
  }
}

// PATCH respond to a notification (confirm/decline)
export async function PATCH(request: NextRequest) {
  const originError = originGuard(request);
  if (originError) return originError;
  try {
    const user = await getUserSession();
    if (!user || !canAccessTutorFeatures(user)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const { notificationId, action, markAsRead, markAllAsRead } = body as {
      notificationId?: string;
      action?: 'CONFIRM' | 'DECLINE';
      markAsRead?: boolean;
      markAllAsRead?: boolean;
    };
    if (markAllAsRead) {
      const { error } = await (supabaseAdmin as any)
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false);
      if (error)
        return NextResponse.json(
          { error: 'Impossible de marquer les notifications comme lues.' },
          { status: 500 }
        );
      await publishUserMercureUpdate([user.id], {
        type: 'notification',
        action: 'read-all',
        userId: user.id,
      });
      return NextResponse.json({ success: true });
    }
    if (!notificationId) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    // Si on veut juste marquer comme lu
    if (markAsRead) {
      const { error: readError } = await (supabaseAdmin as any)
        .from('notifications')
        .update({ is_read: true } as any)
        .eq('id', notificationId)
        .eq('user_id', user.id);
      if (readError)
        return NextResponse.json(
          { error: 'Impossible de marquer cette notification comme lue.' },
          { status: 500 }
        );
      await publishUserMercureUpdate([user.id], {
        type: 'notification',
        action: 'read',
        userId: user.id,
      });
      return NextResponse.json({ success: true });
    }

    if (!action) {
      return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
    }

    // Load notification to get booking/session data
    const { data: notif, error: notifErr } = await supabaseAdmin
      .from('notifications')
      .select('*')
      .eq('id', notificationId)
      .eq('user_id', user.id)
      .single();

    if (notifErr || !notif) {
      return NextResponse.json(
        { error: 'Notification introuvable' },
        { status: 404 }
      );
    }

    if (
      !['CONFIRM', 'DECLINE'].includes(action) ||
      notif.type !== 'BOOKING' ||
      typeof (notif.data as any)?.session_id !== 'string'
    ) {
      return NextResponse.json(
        { error: 'Cette notification ne permet pas de répondre à une séance.' },
        { status: 400 }
      );
    }
    const result = await decideSessionRequest(
      user.id,
      (notif.data as any).session_id,
      action === 'CONFIRM' ? 'ACCEPT' : 'REJECT'
    );
    if (!result.ok)
      return NextResponse.json(
        { error: result.error, sessionStatus: result.sessionStatus },
        { status: result.httpStatus }
      );
    return NextResponse.json({
      success: true,
      confirmed: action === 'CONFIRM',
      declined: action === 'DECLINE',
      ...result,
    });
  } catch {
    return NextResponse.json(
      { error: 'Erreur lors du traitement' },
      { status: 500 }
    );
  }
}
