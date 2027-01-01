import { NextResponse } from 'next/server';
import { getUserSession } from '@/lib/auth';
import { supabaseAdmin } from '@/lib/supabase';
import { canAccessTutorFeatures } from '@/lib/admin-permissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getUserSession();
    if (!user || !canAccessTutorFeatures(user)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { data: payments, error } = await supabaseAdmin
      .from('session_payments')
      .select(
        'amount_cents, tutor_commission_cents, paid_at, created_at, status'
      )
      .eq('tutor_id', user.id)
      .eq('status', 'PAID');
    if (error) {
      return NextResponse.json(
        { error: 'Failed to load payments' },
        { status: 500 }
      );
    }
    const map: Record<string, number> = {};
    for (const p of payments || []) {
      const paidAt = p.paid_at || p.created_at;
      const year = (paidAt ? new Date(paidAt) : new Date()).getFullYear();
      map[year] =
        (map[year] || 0) + (p.tutor_commission_cents ?? p.amount_cents ?? 0);
    }
    const summary = Object.entries(map)
      .map(([year, cents]) => ({
        year: Number(year),
        netCents: cents,
        pasCents: 0,
      }))
      .sort((a, b) => b.year - a.year);

    return NextResponse.json({ summary });
  } catch (e) {
    console.error('annual route error', e);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
