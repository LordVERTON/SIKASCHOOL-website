import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { loadModule } from './test-module.mjs';

const tutor = 'tutor-owned';
function fixture({ role = 'TUTOR', fail = false } = {}) {
  const calls = [];
  const rows = [
    {
      id: 'zero',
      tutor_id: tutor,
      student_id: 'student',
      amount_cents: 10000,
      tutor_commission_cents: 0,
      platform_commission_cents: 10000,
      status: 'PAID',
      paid_at: '2026-03-01T10:00:00Z',
      created_at: '2026-03-01T10:00:00Z',
    },
    {
      id: 'paid',
      tutor_id: tutor,
      student_id: 'student',
      amount_cents: 10000,
      tutor_commission_cents: 8000,
      platform_commission_cents: 2000,
      status: 'PAID',
      paid_at: '2025-03-01T10:00:00Z',
      created_at: '2025-03-01T10:00:00Z',
    },
    {
      id: 'foreign',
      tutor_id: 'other',
      student_id: 'student',
      amount_cents: 50000,
      tutor_commission_cents: 40000,
      status: 'PAID',
      paid_at: '2026-03-01T10:00:00Z',
    },
    {
      id: 'pending',
      tutor_id: tutor,
      student_id: 'student',
      amount_cents: 10000,
      tutor_commission_cents: 9000,
      status: 'PENDING',
      created_at: '2026-03-01T10:00:00Z',
    },
  ];
  const columns = new Set([
    'id',
    'session_id',
    'student_id',
    'tutor_id',
    'amount_cents',
    'tutor_commission_cents',
    'platform_commission_cents',
    'status',
    'paid_at',
    'created_at',
    'updated_at',
  ]);
  const db = createClient('https://db.example', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async input => {
        const url = new URL(input),
          table = url.pathname.split('/').at(-1);
        calls.push(url);
        if (fail)
          return Response.json(
            { code: '42501', message: 'private db detail' },
            { status: 403 }
          );
        if (table === 'session_payments') {
          for (const field of url.searchParams.get('select').split(','))
            assert.ok(
              columns.has(field.trim()),
              `Unknown hosted payment column: ${field}`
            );
          const selected = rows.filter(row =>
            [...url.searchParams].every(
              ([key, value]) =>
                !value.startsWith('eq.') || String(row[key]) === value.slice(3)
            )
          );
          return Response.json(selected);
        }
        assert.equal(table, 'profiles');
        return Response.json([
          { id: 'student', first_name: 'Élève', last_name: 'Test' },
          { id: tutor, first_name: 'Tuteur', last_name: 'Test' },
        ]);
      },
    },
  });
  const api = path =>
    loadModule(path, {
      '@/lib/auth': {
        getUserSession: async () => (role ? { id: tutor, role } : null),
      },
      '@/lib/supabase': { supabaseAdmin: db },
      '@/lib/admin-permissions': loadModule('lib/admin-permissions.ts'),
    });
  return { api, calls };
}
test('Annual totals use hosted columns, owned paid rows and retain a genuine zero commission', async () => {
  const { api, calls } = fixture();
  const response = await api('app/api/tutor/payments/annual/route.ts').GET();
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).summary, [
    { year: 2026, netCents: 0, pasCents: 0 },
    { year: 2025, netCents: 8000, pasCents: 0 },
  ]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].searchParams.get('tutor_id'), 'eq.' + tutor);
  assert.equal(calls[0].searchParams.get('status'), 'eq.PAID');
});
test('Payouts use paid_at/status and cannot replace zero net earnings with gross payment', async () => {
  const { api, calls } = fixture();
  const response = await api('app/api/tutor/payments/payouts/route.ts').GET();
  assert.equal(response.status, 200);
  assert.deepEqual(
    (await response.json()).payouts.map(p => p.amountCents),
    [0, 8000]
  );
  assert.equal(calls[0].searchParams.get('status'), 'eq.PAID');
});
test('Admin payments read the canonical commission/status/date fields', async () => {
  const { api } = fixture({ role: 'ADMIN' });
  const response = await api('app/api/admin/payments/route.ts').GET();
  assert.equal(response.status, 200);
  const rows = await response.json();
  assert.equal(rows[0].platform_commission_cents, 10000);
  assert.equal(rows[0].status, 'PAID');
  assert.equal(rows[0].paid_at, '2026-03-01T10:00:00Z');
});
for (const path of [
  'app/api/tutor/payments/annual/route.ts',
  'app/api/tutor/payments/payouts/route.ts',
  'app/api/admin/payments/route.ts',
]) {
  test(`${path}: permission failure stays an error, never a fake empty total`, async () => {
    const { api } = fixture({
      role: path.includes('/admin/') ? 'ADMIN' : 'TUTOR',
      fail: true,
    });
    const response = await api(path).GET();
    assert.equal(response.status, 500);
    assert.doesNotMatch(await response.text(), /private db detail/);
  });
  test(`${path}: anonymous and student requests never query payments`, async () => {
    for (const role of [null, 'STUDENT']) {
      const { api, calls } = fixture({ role });
      assert.equal((await api(path).GET()).status, 401);
      assert.equal(calls.length, 0);
    }
  });
}
