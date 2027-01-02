import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

function createSupabaseAdmin({
  existingSubscription = null,
  error = null,
  calls = [],
} = {}) {
  return {
    from(table) {
      const query = { table, filters: [] };
      calls.push(query);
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
        limit(count) {
          query.limit = count;
          return chain;
        },
        maybeSingle: async () => ({ data: existingSubscription, error }),
      };
      return chain;
    },
  };
}

for (const role of ['STUDENT', 'PARENT', 'TUTOR', 'ADMIN', null]) {
  test(`Checkout authorizes the effective student and preserves the ${role} return space`, async () => {
    const calls = [];
    const route = loadModule(
      'app/api/student/payments/checkout/route.ts',
      {
        '@/lib/api-access': loadModule(
          'lib/api-access.ts',
          {
            'server-only': {},
            '@/lib/auth': { getUserSession: async () => null },
          },
          { URL }
        ),
        '@/lib/auth': {
          getUserSession: async () =>
            role
              ? { id: 'account', role, email: 'test@example.invalid' }
              : null,
        },
        '@/lib/student-access': {
          canAccessStudentFeatures: user =>
            user?.role === 'STUDENT' || user?.role === 'PARENT',
          getEffectiveStudentAccess: async () => ({
            effectiveStudentId: 'effective-student',
          }),
          getStudentSpaceBasePath: r =>
            r === 'PARENT' ? '/family' : '/student',
        },
        '@/lib/stripe-customer': {
          getOrCreateStripeCustomer: async () => 'cus_test',
        },
        '@/lib/supabase': { supabaseAdmin: createSupabaseAdmin() },
        '@/lib/stripe': {
          assertStripeConfigured: () => {},
          getPlan: () => ({
            id: 'test',
            kind: 'PACK',
            level: 'COLLEGE',
            sessions: 8,
            priceCents: 14400,
            currency: 'eur',
          }),
          stripe: {
            checkout: {
              sessions: {
                create: async value => {
                  calls.push(value);
                  return {
                    id: 'cs_test',
                    url: 'https://checkout.stripe.com/test',
                  };
                },
              },
            },
          },
        },
      },
      { process: { env: { NEXT_PUBLIC_APP_URL: 'https://example.test' } } }
    );
    const response = await route.POST(
      new Request('https://example.test/api/student/payments/checkout', {
        method: 'POST',
        headers: { Origin: 'https://example.test' },
        body: JSON.stringify({ planId: 'test' }),
      })
    );
    const allowed = role === 'STUDENT' || role === 'PARENT';
    assert.equal(response.status, allowed ? 200 : 401);
    assert.equal(calls.length, allowed ? 1 : 0);
    if (allowed) {
      const base = role === 'PARENT' ? '/family' : '/student';
      assert.equal(
        calls[0].success_url,
        `https://example.test${base}/paiements/success?session_id={CHECKOUT_SESSION_ID}`
      );
      assert.equal(
        calls[0].cancel_url,
        `https://example.test${base}/paiements/cancel`
      );
      assert.equal(
        calls[0].metadata.sikaschool_student_id,
        'effective-student'
      );
    }
  });
}

for (const role of ['STUDENT', 'PARENT']) {
  test(`Subscription checkout uses monthly recurring price and server metadata for ${role}`, async () => {
    const calls = [];
    const dbCalls = [];
    const route = loadModule(
      'app/api/student/payments/checkout/route.ts',
      {
        '@/lib/api-access': loadModule(
          'lib/api-access.ts',
          {
            'server-only': {},
            '@/lib/auth': { getUserSession: async () => null },
          },
          { URL }
        ),
        '@/lib/auth': {
          getUserSession: async () => ({
            id: 'account',
            role,
            email: 'test@example.invalid',
          }),
        },
        '@/lib/student-access': {
          canAccessStudentFeatures: user =>
            user?.role === 'STUDENT' || user?.role === 'PARENT',
          getEffectiveStudentAccess: async () => ({
            effectiveStudentId: 'effective-student',
          }),
          getStudentSpaceBasePath: r =>
            r === 'PARENT' ? '/family' : '/student',
        },
        '@/lib/stripe-customer': {
          getOrCreateStripeCustomer: async () => 'cus_test',
        },
        '@/lib/supabase': {
          supabaseAdmin: createSupabaseAdmin({ calls: dbCalls }),
        },
        '@/lib/stripe': {
          assertStripeConfigured: () => {},
          getPlan: () => ({
            id: 'sub_college',
            kind: 'SUBSCRIPTION',
            name: 'Abonnement Collège',
            description: '4 séances / mois · résiliable à tout moment',
            level: 'COLLEGE',
            levelLabel: 'Collège',
            sessions: 4,
            priceCents: 7900,
            currency: 'eur',
            recurringInterval: 'month',
          }),
          stripe: {
            checkout: {
              sessions: {
                create: async value => {
                  calls.push(value);
                  return {
                    id: 'cs_sub_test',
                    url: 'https://checkout.stripe.com/sub-test',
                  };
                },
              },
            },
          },
        },
      },
      { process: { env: { NEXT_PUBLIC_APP_URL: 'https://example.test' } } }
    );
    const response = await route.POST(
      new Request('https://example.test/api/student/payments/checkout', {
        method: 'POST',
        headers: { Origin: 'https://example.test' },
        body: JSON.stringify({ planId: 'sub_college' }),
      })
    );
    assert.equal(response.status, 200);
    assert.equal(calls.length, 1);
    assert.equal(dbCalls.length, 1);
    assert.equal(dbCalls[0].table, 'subscriptions');
    const session = JSON.parse(JSON.stringify(calls[0]));
    const base = role === 'PARENT' ? '/family' : '/student';
    assert.equal(session.mode, 'subscription');
    assert.equal(session.customer, 'cus_test');
    assert.equal(session.allow_promotion_codes, true);
    assert.equal(
      session.success_url,
      `https://example.test${base}/paiements/success?session_id={CHECKOUT_SESSION_ID}`
    );
    assert.equal(
      session.cancel_url,
      `https://example.test${base}/paiements/cancel`
    );
    assert.equal(session.line_items.length, 1);
    assert.equal(session.line_items[0].quantity, 1);
    assert.deepEqual(session.line_items[0].price_data, {
      currency: 'eur',
      unit_amount: 7900,
      recurring: { interval: 'month' },
      product_data: {
        name: 'Abonnement Collège',
        description: '4 séances / mois · résiliable à tout moment',
        metadata: { plan_id: 'sub_college', level: 'COLLEGE' },
      },
    });
    const expectedMetadata = {
      sikaschool_user_id: 'account',
      sikaschool_student_id: 'effective-student',
      plan_id: 'sub_college',
      plan_kind: 'SUBSCRIPTION',
      plan_level: 'COLLEGE',
      sessions_count: '4',
    };
    assert.deepEqual(session.metadata, expectedMetadata);
    assert.deepEqual(session.subscription_data.metadata, expectedMetadata);
    assert.equal(session.invoice_creation, undefined);
  });
}

for (const role of ['STUDENT', 'PARENT']) {
  test(`Subscription checkout refuses a second subscription for an already subscribed student (${role})`, async () => {
    const calls = [];
    const dbCalls = [];
    const route = loadModule(
      'app/api/student/payments/checkout/route.ts',
      {
        '@/lib/api-access': loadModule(
          'lib/api-access.ts',
          {
            'server-only': {},
            '@/lib/auth': { getUserSession: async () => null },
          },
          { URL }
        ),
        '@/lib/auth': {
          getUserSession: async () => ({
            id: 'account',
            role,
            email: 'test@example.invalid',
          }),
        },
        '@/lib/student-access': {
          canAccessStudentFeatures: user =>
            user?.role === 'STUDENT' || user?.role === 'PARENT',
          getEffectiveStudentAccess: async () => ({
            effectiveStudentId: 'effective-student',
          }),
          getStudentSpaceBasePath: r =>
            r === 'PARENT' ? '/family' : '/student',
        },
        '@/lib/stripe-customer': {
          getOrCreateStripeCustomer: async () => 'cus_test',
        },
        '@/lib/supabase': {
          supabaseAdmin: createSupabaseAdmin({
            existingSubscription: { id: 'existing-subscription' },
            calls: dbCalls,
          }),
        },
        '@/lib/stripe': {
          assertStripeConfigured: () => {},
          getPlan: () => ({
            id: 'sub_college',
            kind: 'SUBSCRIPTION',
            name: 'Abonnement Collège',
            description: '4 séances / mois · résiliable à tout moment',
            level: 'COLLEGE',
            levelLabel: 'Collège',
            sessions: 4,
            priceCents: 7900,
            currency: 'eur',
            recurringInterval: 'month',
          }),
          stripe: {
            checkout: {
              sessions: {
                create: async value => {
                  calls.push(value);
                  return {
                    id: 'cs_sub_test',
                    url: 'https://checkout.stripe.com/sub-test',
                  };
                },
              },
            },
          },
        },
      },
      { process: { env: { NEXT_PUBLIC_APP_URL: 'https://example.test' } } }
    );
    const response = await route.POST(
      new Request('https://example.test/api/student/payments/checkout', {
        method: 'POST',
        headers: { Origin: 'https://example.test' },
        body: JSON.stringify({ planId: 'sub_college' }),
      })
    );
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), {
      error: 'Un abonnement est déjà actif pour cet élève.',
    });
    assert.equal(calls.length, 0);
    assert.equal(dbCalls.length, 1);
    assert.equal(dbCalls[0].table, 'subscriptions');
    assert.deepEqual(JSON.parse(JSON.stringify(dbCalls[0].filters)), [
      { key: 'student_id', value: 'effective-student' },
      {
        key: 'status',
        values: [
          'active',
          'trialing',
          'past_due',
          'unpaid',
          'incomplete',
          'paused',
        ],
      },
    ]);
  });
}
