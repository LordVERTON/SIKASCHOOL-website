import { NextRequest, NextResponse } from 'next/server';
import { getUserSession } from '@/lib/auth';
import { originGuard } from '@/lib/api-access';
import { canAccessTutorFeatures } from '@/lib/admin-permissions';
import { decideSessionRequest } from '@/lib/session-decisions';

export async function PATCH(request: NextRequest) {
  const originError = originGuard(request);
  if (originError) return originError;
  try {
    const user = await getUserSession();
    if (!user || !canAccessTutorFeatures(user))
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await request.json().catch(() => null);
    if (
      !body ||
      typeof body.sessionId !== 'string' ||
      !body.sessionId.trim() ||
      !['ACCEPT', 'REJECT'].includes(body.action)
    ) {
      return NextResponse.json({ error: 'Demande invalide.' }, { status: 400 });
    }
    const result = await decideSessionRequest(
      user.id,
      body.sessionId,
      body.action
    );
    if (!result.ok)
      return NextResponse.json(
        { error: result.error, sessionStatus: result.sessionStatus },
        { status: result.httpStatus }
      );
    return NextResponse.json({
      success: true,
      action: body.action === 'ACCEPT' ? 'accepted' : 'rejected',
      ...result,
    });
  } catch (error) {
    console.error('[session-action]', error);
    return NextResponse.json(
      { error: 'Impossible de traiter cette demande.' },
      { status: 500 }
    );
  }
}
