import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

test('Payments overview returns refunded amounts for partial and full refunds', async () => {
  const queries = [];
  const payments = [
    {
      id: 'payment-partial',
      plan_id: 'pack_eco_college',
      kind: 'PACK',
      level: 'COLLEGE',
      sessions_count: 8,
      amount_cents: 14400,
      currency: 'EUR',
      status: 'PARTIALLY_REFUNDED',
      refunded_amount_cents: 4320,
      receipt_url: null,
      hosted_invoice_url: null,
      invoice_pdf_url: null,
      created_at: '2027-01-02T10:00:00.000Z',
      paid_at: '2027-01-02T10:00:00.000Z',
    },
    {
      id: 'payment-full',
      plan_id: 'sub_college',
      kind: 'SUBSCRIPTION',
      level: 'COLLEGE',
      sessions_count: 4,
      amount_cents: 7900,
      currency: 'EUR',
      status: 'REFUNDED',
      refunded_amount_cents: 7900,
      receipt_url: null,
      hosted_invoice_url: null,
      invoice_pdf_url: null,
      created_at: '2027-01-01T10:00:00.000Z',
      paid_at: '2027-01-01T10:00:00.000Z',
    },
  ];
  const credits = [
    {
      level: 'COLLEGE',
      remaining_sessions: 5,
      total_purchased: 12,
      total_consumed: 8,
    },
  ];
  const db = {
    from(table) {
      const query = { table, filters: [] };
      queries.push(query);
      const result = () => {
        if (table === 'student_credits') return { data: credits, error: null };
        if (table === 'payments') return { data: payments, error: null };
        if (table === 'subscriptions') return { data: null, error: null };
        throw new Error(`Unexpected table: ${table}`);
      };
      const chain = {
        select(columns) {
          query.columns = columns;
          return chain;
        },
        eq(key, value) {
          query.filters.push({ key, value });
          return chain;
        },
        in(key, values) {
          query.filters.push({ key, values });
          return chain;
        },
        order() {
          return chain;
        },
        limit() {
          return chain;
        },
        maybeSingle: async () => result(),
        then: (resolve, reject) =>
          Promise.resolve(result()).then(resolve, reject),
      };
      return chain;
    },
  };
  const route = loadModule(
    'app/api/student/payments/overview/route.ts',
    {
      '@/lib/auth': {
        getUserSession: async () => ({
          id: 'student-account',
          role: 'STUDENT',
          email: 'student@example.invalid',
        }),
      },
      '@/lib/student-access': {
        canAccessStudentFeatures: user =>
          user?.role === 'STUDENT' || user?.role === 'PARENT',
        getEffectiveStudentAccess: async () => ({
          effectiveStudentId: 'student-account',
        }),
      },
      '@/lib/supabase': { supabaseAdmin: db },
    },
    { URL }
  );
  const response = await route.GET();
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.payments.length, 2);
  assert.equal(body.payments[0].status, 'PARTIALLY_REFUNDED');
  assert.equal(body.payments[0].refunded_amount_cents, 4320);
  assert.equal(body.payments[1].status, 'REFUNDED');
  assert.equal(body.payments[1].refunded_amount_cents, 7900);
  const paymentsQuery = queries.find(query => query.table === 'payments');
  assert.match(paymentsQuery.columns, /refunded_amount_cents/);
  assert.deepEqual(paymentsQuery.filters, [
    { key: 'student_id', value: 'student-account' },
  ]);
});
