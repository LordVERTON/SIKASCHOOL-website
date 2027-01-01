import { NextResponse } from 'next/server';
import { signOut } from '@/auth';
import { originGuard } from '@/lib/api-access';
import { getUserSession } from '@/lib/auth';
import { revokeUserSessions } from '@/lib/user-management';

export async function POST(request: Request) {
  const originError = originGuard(request);
  if (originError) return originError;

  // Simple logout only clears this browser's cookie. `all: true` also ends
  // every session of the account (session generation + Supabase sessions).
  let logoutEverywhere = new URL(request.url).searchParams.get('all') === '1';
  if (!logoutEverywhere) {
    const body = await request.json().catch(() => null);
    if (body && typeof body === 'object' && (body as any).all === true) {
      logoutEverywhere = true;
    }
  }
  if (logoutEverywhere) {
    const user = await getUserSession();
    if (user) await revokeUserSessions(user.id);
  }

  await signOut({ redirect: false });
  return NextResponse.json({ success: true });
}
