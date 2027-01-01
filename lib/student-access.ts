import type { User } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';

export function canAccessStudentFeatures<T extends Pick<User, 'role'>>(
  user: T | null | undefined
): user is T {
  return user?.role === 'STUDENT' || user?.role === 'PARENT';
}

export function getStudentSpaceBasePath(
  role: string | null | undefined
): '/student' | '/family' {
  return role === 'PARENT' ? '/family' : '/student';
}

export interface EffectiveStudentAccess {
  accountUserId: string;
  effectiveStudentId: string;
  isParent: boolean;
  linkedStudent: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    avatarUrl: string | null;
  } | null;
}

export async function getEffectiveStudentAccess(
  user: Pick<User, 'id' | 'role'>
): Promise<EffectiveStudentAccess | null> {
  if (user.role === 'STUDENT') {
    return {
      accountUserId: user.id,
      effectiveStudentId: user.id,
      isParent: false,
      linkedStudent: null,
    };
  }

  if (user.role !== 'PARENT') {
    return null;
  }

  // Historic e-mail-only links are preserved, but grant no access until reviewed.
  const approval = await (supabaseAdmin as any)
    .from('family_link_approvals')
    .select('student_id')
    .eq('parent_id', user.id);
  if (approval.error)
    throw new Error('Family approval temporarily unavailable');
  const approvedIds = (approval.data || []).map(
    (row: { student_id: string }) => row.student_id
  );
  if (!approvedIds.length) return null;

  const { data, error } = await (supabaseAdmin as any)
    .from('students')
    .select(
      `
      user_id,
      users:profiles!students_user_id_fkey!inner (
        id,
        email,
        first_name,
        last_name,
        avatar_url,
        role,
        is_active
      )
    `
    )
    .eq('parents_linked', user.id)
    .in('user_id', approvedIds)
    .eq('users.role', 'STUDENT')
    .eq('users.is_active', true)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error('Family access temporarily unavailable');
  }

  const linked = Array.isArray(data?.users) ? data.users[0] : data?.users;
  if (
    !data?.user_id ||
    !linked ||
    linked.role !== 'STUDENT' ||
    !linked.is_active
  ) {
    return null;
  }

  return {
    accountUserId: user.id,
    effectiveStudentId: data.user_id,
    isParent: true,
    linkedStudent: {
      id: linked.id,
      email: linked.email,
      firstName: linked.first_name,
      lastName: linked.last_name,
      avatarUrl: linked.avatar_url,
    },
  };
}
