import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin as supabase } from '@/lib/supabase';
import { getUserSession } from '@/lib/auth';
import { canAccessAdminFeatures } from '@/lib/admin-permissions';

export async function GET(request: NextRequest) {
  try {
    const user = await getUserSession();
    if (!user || !canAccessAdminFeatures(user)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const role = searchParams.get('role'); // 'TUTOR' ou 'STUDENT'

    if (!role || !['TUTOR', 'STUDENT'].includes(role)) {
      return NextResponse.json(
        { error: 'Rôle invalide. Utilisez TUTOR ou STUDENT' },
        { status: 400 }
      );
    }

    if (role === 'TUTOR') {
      // ADMIN already grants tutor capability. Only persisted roles count.
      const { data: tutors, error: tutorsError } = await supabase
        .from('profiles')
        .select(
          `
          id,
          email,
          first_name,
          last_name,
          role,
          is_active,
          created_at
        `
        )
        .in('role', ['TUTOR', 'ADMIN'])
        .eq('is_active', true)
        .order('first_name', { ascending: true });

      if (tutorsError) {
        console.error(
          'Erreur lors de la récupération des tuteurs:',
          tutorsError
        );
        return NextResponse.json(
          { error: 'Erreur lors de la récupération des tuteurs' },
          { status: 500 }
        );
      }

      return NextResponse.json({
        users: tutors || [],
        count: tutors?.length || 0,
      });
    } else {
      // Pour les étudiants, garder la logique normale
      const { data: users, error } = await supabase
        .from('profiles')
        .select(
          `
          id,
          email,
          first_name,
          last_name,
          role,
          is_active,
          created_at
        `
        )
        .eq('role', 'STUDENT')
        .eq('is_active', true)
        .order('first_name', { ascending: true });

      if (error) {
        console.error(
          `Erreur lors de la récupération des ${role.toLowerCase()}s:`,
          error
        );
        return NextResponse.json(
          {
            error: `Erreur lors de la récupération des ${role.toLowerCase()}s`,
          },
          { status: 500 }
        );
      }

      return NextResponse.json({
        users: users || [],
        count: users?.length || 0,
      });
    }
  } catch (error) {
    console.error(
      'Erreur dans GET /api/admin/assignments/available-users:',
      error
    );
    return NextResponse.json(
      { error: 'Erreur interne du serveur' },
      { status: 500 }
    );
  }
}
