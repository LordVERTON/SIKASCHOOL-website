import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { ROLE_REDIRECTS, type UserRole } from '@/lib/constants';
import { supabaseAdmin } from '@/lib/supabase';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  mfaAt?: number;
}

export async function getUserSession(): Promise<User | null> {
  const session = await auth();
  const user = session?.user;
  if (!user?.id || !user.email || !user.role) return null;
  // Cookies issued before session_version existed carry no generation and are
  // refused, so every existing session signs in again once.
  const sessionVersion = user.sessionVersion;
  if (typeof sessionVersion !== 'number') return null;

  // JWT roles can remain valid for days. Recheck revocation, role changes and
  // the session generation before an API/service grants access using the
  // service-role database client. This uses the same profile read.
  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('role, is_active, session_version')
    .eq('id', user.id)
    .abortSignal(AbortSignal.timeout(5000))
    .maybeSingle();
  if (error) throw new Error('Authorization temporarily unavailable');
  if (
    !profile?.is_active ||
    !['ADMIN', 'TUTOR', 'STUDENT', 'PARENT'].includes(profile.role) ||
    typeof profile.session_version !== 'number' ||
    profile.session_version !== sessionVersion
  )
    return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name || user.email,
    role: profile.role,
    ...(typeof user.mfaAt === 'number' ? { mfaAt: user.mfaAt } : {}),
  };
}

export async function requireAuth(requiredRole?: UserRole): Promise<User> {
  const user = await getUserSession();
  if (!user) redirect('/auth/signin');
  if (requiredRole && user.role !== requiredRole) {
    redirect(ROLE_REDIRECTS[user.role] || '/auth/signin');
  }
  return user;
}
