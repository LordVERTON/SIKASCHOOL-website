import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './test-module.mjs';

const studentId = '10000000-0000-4000-8000-000000000001';
const meta = {
  sikaschool_student_id: studentId,
  plan_id: 'pack_eco_college',
  plan_kind: 'PACK',
  plan_level: 'COLLEGE',
  sessions_count: '8',
};
const paymentModule = loadModule('lib/stripe-payment.ts');
function setup({
  dbError = null,
  refundPayment = {
    id: '20000000-0000-4000-8000-000000000001',
    stripe_invoice_id: null,
    stripe_subscription_id: null,
    kind: 'PACK',
  },
  invoiceFallbackPayment = null,
  invoicePayments = [],
  cancelError = null,
  rpcError = null,
} = {}) {
  const calls = {
    rpc: [],
    queries: [],
    retrieves: [],
    invoicePayments: [],
    cancels: [],
  };
  const db = {
    rpc: async (name, payload) => {
      calls.rpc.push({ name, payload });
      return { error: dbError ?? rpcError };
    },
    from: table => {
      const query = { table };
      calls.queries.push(query);
      const chain = {
        select: columns => {
          query.select = columns;
          return chain;
        },
        update: value => {
          query.update = value;
          return chain;
        },
        upsert: value => {
          query.upsert = value;
          return chain;
        },
        eq: (key, value) => {
          query.filters = [...(query.filters ?? []), { key, value }];
          return chain;
        },
        in: (key, values) => {
          query.filter = { key, values };
          return chain;
        },
        maybeSingle: async () => {
          const byInvoice = query.filters?.some(
            filter => filter.key === 'stripe_invoice_id'
          );
          return {
            data: dbError
              ? null
              : byInvoice
                ? invoiceFallbackPayment
                : refundPayment,
            error: dbError,
          };
        },
        then: resolve => resolve({ error: dbError }),
      };
      return chain;
    },
  };
  const stripe = {
    invoices: {
      retrieve: async id => {
        calls.retrieves.push(id);
        return { id };
      },
    },
    invoicePayments: {
      list: async ({ invoice }) => {
        calls.invoicePayments.push(invoice);
        return { data: invoicePayments };
      },
    },
    subscriptions: {
      retrieve: async id => ({
        id,
        metadata: { ...meta, plan_kind: 'SUBSCRIPTION', sessions_count: '4' },
        status: 'canceled',
        items: { data: [] },
        customer: 'cus_test',
        cancel_at: 1800000000,
        cancel_at_period_end: false,
      }),
      cancel: async id => {
        calls.cancels.push(id);
        if (cancelError) throw cancelError;
        return { id, status: 'canceled' };
      },
    },
  };
  const service = loadModule('lib/stripe-webhook.ts', {
    '@/lib/stripe': { stripe },
    '@/lib/supabase': { supabaseAdmin: db },
    '@/lib/stripe-payment': paymentModule,
  });
  return {
    calls,
    process: (type, object) =>
      service.processStripeEvent({
        id: 'evt_test',
        created: 1800000000,
        type,
        data: { object },
      }),
  };
}
const checkout = {
  id: 'cs_test',
  mode: 'payment',
  payment_status: 'paid',
  metadata: meta,
  amount_total: 14400,
  currency: 'eur',
  payment_intent: { id: 'pi_test' },
};

test('settled checkout uses exactly one atomic payment RPC with validated metadata', async () => {
  const api = setup();
  await api.process('checkout.session.completed', checkout);
  assert.equal(api.calls.rpc.length, 1);
  const { name, payload } = api.calls.rpc[0];
  assert.equal(name, 'apply_stripe_payment');
  assert.equal(payload.p_event_id, 'evt_test');
  assert.equal(payload.p_payment.stripe_payment_intent, 'pi_test');
  assert.equal(payload.p_payment.sessions_count, 8);
  assert.equal(api.calls.queries.length, 0);
});
test('unpaid checkout and subscription checkout cannot credit or double-count the first invoice', async () => {
  for (const object of [
    { ...checkout, payment_status: 'unpaid' },
    { ...checkout, mode: 'subscription' },
  ]) {
    const api = setup();
    await api.process('checkout.session.completed', object);
    assert.equal(api.calls.rpc.length, 0);
    assert.equal(api.calls.queries.length, 0);
  }
});
test('delayed payment success credits through the same transaction', async () => {
  const api = setup();
  await api.process('checkout.session.async_payment_succeeded', checkout);
  assert.equal(api.calls.rpc.length, 1);
});
test('both invoice success events use the same invoice source', async () => {
  const api = setup();
  for (const type of ['invoice.paid', 'invoice.payment_succeeded']) {
    await api.process(type, {
      id: 'in_test',
      status: 'paid',
      parent: { subscription_details: { subscription: 'sub_test' } },
      amount_paid: 9900,
      currency: 'eur',
      status_transitions: { paid_at: 1800000000 },
    });
  }
  assert.equal(api.calls.rpc.length, 2);
  for (const { payload } of api.calls.rpc) {
    assert.equal(payload.p_payment.stripe_invoice_id, 'in_test');
    assert.equal(payload.p_payment.stripe_checkout_session, null);
  }
});
test('invalid metadata fails before writes', async () => {
  for (const metadata of [
    { ...meta, sessions_count: '-8' },
    { ...meta, plan_level: 'OTHER' },
    { ...meta, sikaschool_student_id: 'bad' },
  ]) {
    const api = setup();
    await assert.rejects(
      api.process('checkout.session.completed', { ...checkout, metadata })
    );
    assert.equal(api.calls.rpc.length, 0);
  }
});
test('modern invoice payment intent is loaded from Invoice Payments', async () => {
  const api = setup({
    invoicePayments: [
      {
        payment: {
          type: 'payment_intent',
          payment_intent: 'pi_invoice_payment',
        },
      },
    ],
  });
  await api.process('invoice.paid', {
    id: 'in_modern',
    status: 'paid',
    amount_paid: 9900,
    currency: 'eur',
    parent: { subscription_details: { subscription: 'sub_test' } },
    status_transitions: { paid_at: 1800000000 },
  });
  assert.deepEqual(api.calls.invoicePayments, ['in_modern']);
  assert.equal(api.calls.rpc.length, 1);
  assert.equal(
    api.calls.rpc[0].payload.p_payment.stripe_payment_intent,
    'pi_invoice_payment'
  );
});
test('invoice success uses embedded Invoice Payments without another API call', async () => {
  const api = setup();
  await api.process('invoice.payment_succeeded', {
    id: 'in_embedded',
    status: 'paid',
    amount_paid: 9900,
    currency: 'eur',
    parent: {
      subscription_details: {
        subscription: 'sub_test',
        metadata: {
          ...meta,
          plan_kind: 'SUBSCRIPTION',
          sessions_count: '4',
        },
      },
    },
    status_transitions: { paid_at: 1800000000 },
    payments: {
      data: [
        {
          payment: {
            type: 'payment_intent',
            payment_intent: { id: 'pi_embedded' },
          },
        },
      ],
    },
  });
  assert.deepEqual(api.calls.invoicePayments, []);
  assert.equal(api.calls.rpc.length, 1);
  assert.equal(
    api.calls.rpc[0].payload.p_payment.stripe_payment_intent,
    'pi_embedded'
  );
});
test('DB failure rejects the event so the HTTP boundary returns 500 for a retry', async () => {
  const api = setup({ dbError: { message: 'private database detail' } });
  await assert.rejects(
    api.process('checkout.session.completed', checkout),
    /transaction failed/
  );
});
test('failed invoice event uses record_stripe_failed_invoice RPC with invoice metadata snapshot', async () => {
  const api = setup();
  await api.process('invoice.payment_failed', {
    id: 'in_test',
    amount_due: 4900,
    currency: 'eur',
    customer: 'cus_test',
    parent: {
      subscription_details: {
        subscription: 'sub_test',
        metadata: {
          ...meta,
          plan_kind: 'SUBSCRIPTION',
          sessions_count: '4',
        },
      },
    },
  });
  assert.equal(api.calls.queries.length, 0);
  assert.equal(api.calls.rpc.length, 1);
  const { name, payload } = api.calls.rpc[0];
  assert.equal(name, 'record_stripe_failed_invoice');
  assert.equal(payload.p_event_id, 'evt_test');
  assert.equal(payload.p_payment.kind, 'SUBSCRIPTION');
  assert.equal(payload.p_payment.stripe_invoice_id, 'in_test');
  assert.equal(payload.p_payment.stripe_subscription_id, 'sub_test');
  assert.equal(payload.p_payment.stripe_checkout_session, null);
  assert.equal(payload.p_payment.amount_cents, 4900);
  assert.equal(payload.p_payment.currency, 'EUR');
  assert.equal(payload.p_payment.sessions_count, 4);
});
test('failed invoice event falls back to subscription metadata', async () => {
  const api = setup();
  await api.process('invoice.payment_failed', {
    id: 'in_test',
    amount_due: 4900,
    currency: 'eur',
    customer: 'cus_test',
    subscription: 'sub_test',
  });
  assert.equal(api.calls.rpc.length, 1);
  assert.equal(api.calls.rpc[0].name, 'record_stripe_failed_invoice');
  assert.equal(api.calls.rpc[0].payload.p_payment.level, 'COLLEGE');
});
test('subscription projection uses current Stripe state and scheduled cancellation', async () => {
  const api = setup();
  await api.process('customer.subscription.updated', {
    id: 'sub_test',
    status: 'active',
  });
  assert.equal(api.calls.queries[0].upsert.status, 'canceled');
  assert.equal(
    api.calls.queries[0].upsert.cancel_at,
    new Date(1800000000 * 1000).toISOString()
  );
});
test('partial refund calls apply_stripe_refund with cumulative refund data', async () => {
  const api = setup();
  await api.process('charge.refunded', {
    id: 'ch_test',
    object: 'charge',
    payment_intent: 'pi_test',
    amount: 14400,
    amount_refunded: 4320,
    refunded: false,
    currency: 'eur',
  });
  assert.equal(api.calls.queries.length, 1);
  assert.equal(api.calls.queries[0].table, 'payments');
  assert.equal(api.calls.queries[0].select, 'id, stripe_invoice_id, stripe_subscription_id, kind');
  assert.deepEqual(api.calls.queries[0].filters, [
    { key: 'stripe_payment_intent', value: 'pi_test' },
  ]);
  assert.equal(api.calls.queries[0].update, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(api.calls.rpc)), [
    {
      name: 'apply_stripe_refund',
      payload: {
        p_event_id: 'evt_test',
        p_payment_id: '20000000-0000-4000-8000-000000000001',
        p_refund: {
          stripe_payment_intent: 'pi_test',
          stripe_charge_id: 'ch_test',
          stripe_invoice_id: null,
          amount_cents: 14400,
          refunded_amount_cents: 4320,
          currency: 'EUR',
        },
      },
    },
  ]);
});
test('refund without payment intent or refunded amount is ignored', async () => {
  for (const object of [
    {
      id: 'ch_test',
      amount: 14400,
      amount_refunded: 4320,
      refunded: true,
      currency: 'eur',
    },
    {
      id: 'ch_test',
      payment_intent: 'pi_test',
      amount: 14400,
      amount_refunded: 0,
      refunded: false,
      currency: 'eur',
    },
  ]) {
    const api = setup();
    await api.process('charge.refunded', object);
    assert.equal(api.calls.queries.length, 0);
    assert.equal(api.calls.rpc.length, 0);
  }
});
test('refund for an unrecorded payment rejects so Stripe retries', async () => {
  const api = setup({ refundPayment: null });
  await assert.rejects(
    api.process('charge.refunded', {
      id: 'ch_test',
      payment_intent: 'pi_test',
      amount: 14400,
      amount_refunded: 4320,
      refunded: false,
      currency: 'eur',
    }),
    /not recorded/
  );
  assert.equal(api.calls.rpc.length, 0);
});
test('subscription refund falls back to stripe_invoice_id when intent lookup misses', async () => {
  const api = setup({
    refundPayment: null,
    invoiceFallbackPayment: {
      id: '20000000-0000-4000-8000-000000000002',
      stripe_invoice_id: 'in_legacy_sub',
      stripe_subscription_id: 'sub_legacy',
      kind: 'SUBSCRIPTION',
    },
  });
  await api.process('charge.refunded', {
    id: 'ch_test',
    payment_intent: 'pi_test',
    invoice: 'in_legacy_sub',
    amount: 9900,
    amount_refunded: 4950,
    refunded: false,
    currency: 'eur',
  });
  assert.equal(api.calls.queries.length, 2);
  assert.deepEqual(api.calls.queries[0].filters, [
    { key: 'stripe_payment_intent', value: 'pi_test' },
  ]);
  assert.deepEqual(api.calls.queries[1].filters, [
    { key: 'stripe_invoice_id', value: 'in_legacy_sub' },
  ]);
  assert.equal(api.calls.rpc.length, 1);
  assert.equal(api.calls.rpc[0].name, 'apply_stripe_refund');
  assert.equal(
    api.calls.rpc[0].payload.p_payment_id,
    '20000000-0000-4000-8000-000000000002'
  );
  assert.equal(
    api.calls.rpc[0].payload.p_refund.stripe_invoice_id,
    'in_legacy_sub'
  );
  // Partial refund never cancels the subscription.
  assert.deepEqual(api.calls.cancels, []);
});
const subscriptionRefundPayment = {
  id: '20000000-0000-4000-8000-000000000003',
  stripe_invoice_id: 'in_sub_full',
  stripe_subscription_id: 'sub_full',
  kind: 'SUBSCRIPTION',
};
const refundCharge = {
  id: 'ch_sub',
  object: 'charge',
  payment_intent: 'pi_sub',
  invoice: 'in_sub_full',
  amount: 7900,
  amount_refunded: 7900,
  refunded: true,
  currency: 'eur',
};
test('full refund of a subscription invoice cancels the subscription immediately', async () => {
  const api = setup({ refundPayment: subscriptionRefundPayment });
  await api.process('charge.refunded', refundCharge);
  assert.equal(api.calls.rpc.length, 1);
  assert.deepEqual(api.calls.cancels, ['sub_full']);
  const update = api.calls.queries.find(
    query => query.table === 'subscriptions' && query.update
  );
  assert.ok(update, 'local subscription projection is updated');
  assert.equal(update.update.status, 'canceled');
  assert.deepEqual(update.filters, [
    { key: 'stripe_subscription_id', value: 'sub_full' },
  ]);
});
test('partial refund of a subscription invoice does not cancel the subscription', async () => {
  const api = setup({ refundPayment: subscriptionRefundPayment });
  await api.process('charge.refunded', {
    ...refundCharge,
    amount_refunded: 3950,
    refunded: false,
  });
  assert.equal(api.calls.rpc.length, 1);
  assert.deepEqual(api.calls.cancels, []);
  assert.equal(
    api.calls.queries.some(query => query.table === 'subscriptions'),
    false
  );
});
test('full refund of a pack never cancels a subscription', async () => {
  const api = setup({
    refundPayment: {
      id: '20000000-0000-4000-8000-000000000001',
      stripe_invoice_id: null,
      stripe_subscription_id: null,
      kind: 'PACK',
    },
  });
  await api.process('charge.refunded', {
    id: 'ch_test',
    object: 'charge',
    payment_intent: 'pi_test',
    amount: 14400,
    amount_refunded: 14400,
    refunded: true,
    currency: 'eur',
  });
  assert.equal(api.calls.rpc.length, 1);
  assert.deepEqual(api.calls.cancels, []);
});
test('over-cap subscription refund fails before cancellation so approval decides', async () => {
  const api = setup({
    refundPayment: subscriptionRefundPayment,
    rpcError: {
      message: 'Refund exceeds remaining credits; manual approval required',
    },
  });
  await assert.rejects(
    api.process('charge.refunded', refundCharge),
    /transaction failed/
  );
  assert.deepEqual(api.calls.cancels, []);
});
test('cancellation failure rejects the event so Stripe retries', async () => {
  const api = setup({
    refundPayment: subscriptionRefundPayment,
    cancelError: new Error('network down'),
  });
  await assert.rejects(
    api.process('charge.refunded', refundCharge),
    /cancellation failed/
  );
});
test('replay on an already canceled subscription is idempotent', async () => {
  const api = setup({
    refundPayment: subscriptionRefundPayment,
    cancelError: new Error('This subscription has already been canceled.'),
  });
  await api.process('charge.refunded', refundCharge);
  assert.equal(api.calls.rpc.length, 1);
  assert.deepEqual(api.calls.cancels, ['sub_full']);
});
test('subscription refund without stored subscription id reads it from the invoice', async () => {
  const calls = [];
  const service = loadModule('lib/stripe-webhook.ts', {
    '@/lib/stripe': {
      stripe: {
        invoices: {
          retrieve: async id => {
            calls.push(id);
            return {
              id,
              parent: { subscription_details: { subscription: 'sub_from_invoice' } },
            };
          },
        },
        subscriptions: {
          cancel: async id => {
            calls.push(`cancel:${id}`);
            return { id, status: 'canceled' };
          },
        },
      },
    },
    '@/lib/supabase': {
      supabaseAdmin: {
        from: () => {
          const chain = {
            select: () => chain,
            update: () => chain,
            upsert: () => chain,
            eq: () => chain,
            maybeSingle: async () => ({
              data: {
                ...subscriptionRefundPayment,
                stripe_subscription_id: null,
              },
              error: null,
            }),
            then: resolve => resolve({ error: null }),
          };
          return chain;
        },
        rpc: async () => ({ data: [{ payment_id: 'p', applied: true, revoked_sessions: 4 }], error: null }),
      },
    },
    '@/lib/stripe-payment': paymentModule,
  });
  await service.processStripeEvent({
    id: 'evt_test',
    created: 1800000000,
    type: 'charge.refunded',
    data: { object: refundCharge },
  });
  assert.deepEqual(calls, ['in_sub_full', 'cancel:sub_from_invoice']);
});
test('signature failures and processing failures return safe HTTP responses', async () => {
  for (const mode of ['signature', 'processing', 'success']) {
    const logs = [];
    const route = loadModule(
      'app/api/webhooks/stripe/route.ts',
      {
        '@/lib/stripe': {
          stripe: {
            webhooks: {
              constructEvent: () => {
                if (mode === 'signature')
                  throw new Error('private signature detail');
                return {
                  id: 'evt_test',
                  type: 'checkout.session.completed',
                  livemode: false,
                };
              },
            },
          },
        },
        '@/lib/stripe-webhook': {
          processStripeEvent: async () => {
            if (mode === 'processing') throw new Error('private db detail');
          },
        },
      },
      {
        process: { env: { STRIPE_WEBHOOK_SECRET: 'test-only' } },
        console: { error: (...args) => logs.push(args) },
      }
    );
    const result = await route.POST(
      new Request('https://example.test/api/webhooks/stripe', {
        method: 'POST',
        headers: { 'stripe-signature': 'test-only' },
        body: '{}',
      })
    );
    assert.equal(
      result.status,
      mode === 'signature' ? 400 : mode === 'processing' ? 500 : 200
    );
    assert.doesNotMatch(await result.text(), /private/);
    assert.doesNotMatch(JSON.stringify(logs), /private/);
  }
});
