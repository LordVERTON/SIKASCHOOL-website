import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';
const config = loadModule('lib/stripe-environment.ts', {}, { URL });
function customerFixture(mode, persistError = null) {
  let created = 0,
    options;
  const chain = {
    select: () => chain,
    eq: () => chain,
    single: async () => ({
      data: {
        id: 'student',
        email: 'student@example.invalid',
        stripe_customer_id: 'cus_demo_student',
      },
      error: null,
    }),
    update: () => ({ eq: async () => ({ error: persistError }) }),
  };
  const api = loadModule('lib/stripe-customer.ts', {
    './stripe': {
      stripeMode: mode,
      assertStripeConfigured() {},
      stripe: {
        customers: {
          create: async (_data, opts) => {
            created++;
            options = opts;
            return { id: 'cus_real_test' };
          },
        },
      },
    },
    './supabase': { supabaseAdmin: { from: () => chain } },
  });
  return { api, created: () => created, options: () => options };
}
test('Local demo billing identities are replaced idempotently in Stripe test', async () => {
  const fixture = customerFixture('test');
  assert.equal(
    await fixture.api.getOrCreateStripeCustomer('student'),
    'cus_real_test'
  );
  assert.equal(fixture.created(), 1);
  assert.equal(
    fixture.options().idempotencyKey,
    'sikaschool-customer-test-student'
  );
});
test('Live mode refuses demo billing identities without creating a customer', async () => {
  const fixture = customerFixture('live');
  await assert.rejects(
    fixture.api.getOrCreateStripeCustomer('student'),
    /Demo billing identity/
  );
  assert.equal(fixture.created(), 0);
});
test('Failed customer persistence never returns an unassociated billing identity', async () => {
  const fixture = customerFixture('test', { code: '42501' });
  await assert.rejects(
    fixture.api.getOrCreateStripeCustomer('student'),
    /could not be saved/
  );
});
const local = {
  STRIPE_MODE: 'test',
  STRIPE_SECRET_KEY: 'sk_test_local',
  NEXT_PUBLIC_APP_URL: 'https://localhost:3000',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
};
const live = {
  STRIPE_MODE: 'live',
  STRIPE_SECRET_KEY: 'sk_live_configured',
  VERCEL_ENV: 'production',
  NEXT_PUBLIC_APP_URL: 'https://sikaschool.com',
  NEXT_PUBLIC_SUPABASE_URL: 'https://db.example',
};
test('Stripe admits isolated test and live configurations, including restricted keys', () => {
  for (const env of [
    local,
    live,
    { ...local, STRIPE_SECRET_KEY: 'rk_test_local' },
    { ...live, STRIPE_SECRET_KEY: 'rk_live_configured' },
  ]) {
    const value = config.resolveStripeEnvironment(env);
    assert.equal(value.error, undefined);
    assert.equal(value.apiKey, env.STRIPE_SECRET_KEY);
  }
});
for (const [label, env] of [
  ['live key in test', { ...local, STRIPE_SECRET_KEY: 'sk_live_private' }],
  ['test key in live', { ...live, STRIPE_SECRET_KEY: 'sk_test_private' }],
  ['test in Production', { ...local, VERCEL_ENV: 'production' }],
  [
    'live local URL',
    { ...live, NEXT_PUBLIC_APP_URL: 'https://localhost:3000' },
  ],
  [
    'live local DB',
    { ...live, NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321' },
  ],
  ['live HTTP', { ...live, NEXT_PUBLIC_APP_URL: 'http://sikaschool.com' }],
  ['invalid mode', { ...local, STRIPE_MODE: 'other' }],
])
  test(`Stripe fails closed: ${label}`, () => {
    const value = config.resolveStripeEnvironment(env);
    assert.ok(value.error);
    assert.equal(value.apiKey, undefined);
    assert.doesNotMatch(value.error, /sk_live_private|sk_test_private/);
  });
test('Public preview constructs no Stripe client even with accidentally inherited keys', () => {
  const value = config.resolveStripeEnvironment({
    ...live,
    NEXT_PUBLIC_PREVIEW_PUBLIC_ONLY: 'true',
  });
  assert.equal(value.apiKey, undefined);
});
for (const mode of ['test', 'live'])
  test(`Webhook rejects the other environment before handling (${mode})`, async () => {
    let processed = 0;
    const route = loadModule(
      'app/api/webhooks/stripe/route.ts',
      {
        '@/lib/stripe': {
          stripeMode: mode,
          stripe: {
            webhooks: {
              constructEvent: () => ({
                id: 'evt_foreign',
                livemode: mode !== 'live',
              }),
            },
          },
        },
        '@/lib/stripe-webhook': {
          processStripeEvent: async () => {
            processed++;
          },
        },
      },
      { process: { env: { STRIPE_WEBHOOK_SECRET: 'test-only' } } }
    );
    const response = await route.POST(
      new Request('https://app.example/api/webhooks/stripe', {
        method: 'POST',
        headers: { 'stripe-signature': 'test-only' },
        body: '{}',
      })
    );
    assert.equal(response.status, 400);
    assert.equal(processed, 0);
  });
for (const role of ['STUDENT', 'PARENT'])
  test(`Portal uses configured destination and ${role} return path`, async () => {
    let payload;
    const route = loadModule(
      'app/api/student/payments/portal/route.ts',
      {
        '@/lib/api-access': loadModule(
          'lib/api-access.ts',
          {
            'server-only': {},
            '@/lib/auth': { getUserSession: async () => null },
          },
          { URL }
        ),
        '@/lib/auth': { getUserSession: async () => ({ id: 'payer', role }) },
        '@/lib/student-access': {
          canAccessStudentFeatures: () => true,
          getStudentSpaceBasePath: r =>
            r === 'PARENT' ? '/family' : '/student',
        },
        '@/lib/stripe-customer': {
          getOrCreateStripeCustomer: async () => 'cus_test',
        },
        '@/lib/stripe': {
          assertStripeConfigured() {},
          stripe: {
            billingPortal: {
              sessions: {
                create: async p => {
                  payload = p;
                  return { url: 'https://billing.stripe.com/test' };
                },
              },
            },
          },
        },
      },
      {
        process: {
          env: {
            STRIPE_PORTAL_CONFIGURATION_ID: 'bpc_test',
            NEXT_PUBLIC_APP_URL: 'https://app.example',
          },
        },
      }
    );
    assert.equal(
      (
        await route.POST(
          new Request('https://app.example/api/student/payments/portal', {
            method: 'POST',
            headers: { Origin: 'https://app.example' },
          })
        )
      ).status,
      200
    );
    assert.equal(payload.configuration, 'bpc_test');
    assert.equal(
      payload.return_url,
      `https://app.example/${role === 'PARENT' ? 'family' : 'student'}/paiements`
    );
  });
