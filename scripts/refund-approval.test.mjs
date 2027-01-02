import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const paymentId = '20000000-0000-4000-8000-000000000001';
const url = 'https://example.test/api/admin/payments/refund-approval';
const charge = {
  id: 'ch_test',
  object: 'charge',
  payment_intent: 'pi_test',
  amount: 14400,
  amount_refunded: 7200,
  refunded: false,
  currency: 'eur',
};
const refundEvent = {
  id: 'evt_refund_72',
  type: 'charge.refunded',
  livemode: false,
  data: { object: charge },
};

function setup({
  role = 'ADMIN',
  rpcError = null,
  rpcResult = [{ payment_id: paymentId, applied: true, revoked_sessions: 3 }],
  retrieveError = null,
  payment = { id: paymentId, stripe_invoice_id: null },
  event = refundEvent,
} = {}) {
  const calls = { retrieve: [], rpc: [] };
  const logs = [];
  const auth = {
    getUserSession: async () => (role ? { id: 'admin-user', role } : null),
  };
  const apiAccess = loadModule(
    'lib/api-access.ts',
    {
      'server-only': {},
      '@/lib/auth': auth,
    },
    { URL }
  );
  const db = {
    rpc: async (name, payload) => {
      calls.rpc.push({ name, payload });
      return rpcError
        ? { data: null, error: rpcError }
        : { data: rpcResult, error: null };
    },
    from: table => {
      assert.equal(table, 'payments');
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: payment, error: null }),
      };
      return chain;
    },
  };
  const stripe = {
    events: {
      retrieve: async id => {
        calls.retrieve.push(id);
        if (retrieveError) throw new Error('private stripe detail');
        return event;
      },
    },
  };
  const webhook = loadModule('lib/stripe-webhook.ts', {
    '@/lib/stripe': { stripe },
    '@/lib/supabase': { supabaseAdmin: db },
    '@/lib/stripe-payment': loadModule('lib/stripe-payment.ts'),
  });
  const route = loadModule(
    'app/api/admin/payments/refund-approval/route.ts',
    {
      '@/lib/api-access': apiAccess,
      '@/lib/stripe': { stripe, stripeMode: 'test' },
      '@/lib/stripe-webhook': webhook,
    },
    { console: { error: (...args) => logs.push(args) } }
  );
  return { route, calls, logs };
}

function request(
  body = { eventId: 'evt_refund_72' },
  origin = 'https://example.test'
) {
  const headers = { 'content-type': 'application/json' };
  if (origin) headers.origin = origin;
  return new Request(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
}

test('only an active ADMIN session may approve a refund', async () => {
  for (const role of [null, 'STUDENT', 'PARENT', 'TUTOR']) {
    const api = setup({ role });
    const response = await api.route.POST(request());
    assert.equal(response.status, role ? 403 : 401);
    assert.equal(api.calls.retrieve.length, 0);
    assert.equal(api.calls.rpc.length, 0);
  }
});

test('admin approval requires a same-origin request', async () => {
  for (const origin of [null, 'https://evil.example']) {
    const api = setup();
    const response = await api.route.POST(request(undefined, origin));
    assert.equal(response.status, 403);
    assert.equal(api.calls.retrieve.length, 0);
    assert.equal(api.calls.rpc.length, 0);
  }
});

test('the caller can only provide a Stripe event id and the event is re-read from Stripe', async () => {
  const api = setup();
  const response = await api.route.POST(
    request({
      eventId: 'not-an-event',
      paymentId: 'forged',
      amountCents: 1,
    })
  );
  assert.equal(response.status, 400);
  assert.deepEqual(api.calls.retrieve, []);
  assert.equal(api.calls.rpc.length, 0);
});

test('unknown event, non-refund event and live/test mismatch are rejected before any write', async () => {
  const scenarios = [
    [{ retrieveError: new Error('missing') }, 404],
    [{ event: { ...refundEvent, type: 'charge.succeeded' } }, 400],
    [{ event: { ...refundEvent, livemode: true } }, 400],
  ];
  for (const [options, status] of scenarios) {
    const api = setup(options);
    const response = await api.route.POST(request());
    assert.equal(response.status, status);
    assert.doesNotMatch(await response.text(), /private/);
    assert.equal(api.calls.rpc.length, 0);
  }
});

test('admin approval applies the Stripe refund with p_manual_approval = true', async () => {
  const api = setup();
  const response = await api.route.POST(request());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(api.calls.retrieve, ['evt_refund_72']);
  assert.deepEqual(JSON.parse(JSON.stringify(api.calls.rpc)), [
    {
      name: 'apply_stripe_refund',
      payload: {
        p_event_id: 'evt_refund_72',
        p_payment_id: paymentId,
        p_refund: {
          stripe_payment_intent: 'pi_test',
          stripe_charge_id: 'ch_test',
          stripe_invoice_id: null,
          amount_cents: 14400,
          refunded_amount_cents: 7200,
          currency: 'EUR',
        },
        p_manual_approval: true,
      },
    },
  ]);
  assert.deepEqual(await response.json(), {
    success: true,
    eventId: 'evt_refund_72',
    paymentId,
    applied: true,
    revokedSessions: 3,
  });
});

test('business and database failures stay safe and do not leak details', async () => {
  const scenarios = [
    [
      {
        rpcError: {
          code: 'P0001',
          message: 'Refund exceeds remaining credits; manual approval required',
        },
      },
      409,
    ],
    [{ rpcError: { code: '22023', message: 'private contract detail' } }, 400],
    [{ rpcError: { code: 'XX000', message: 'private db detail' } }, 500],
    [{ payment: null }, 409],
  ];
  for (const [options, status] of scenarios) {
    const api = setup(options);
    const response = await api.route.POST(request());
    assert.equal(response.status, status);
    const text = await response.text();
    assert.doesNotMatch(text, /private|manual approval/);
    assert.doesNotMatch(JSON.stringify(api.logs), /private|manual approval/);
  }
});
