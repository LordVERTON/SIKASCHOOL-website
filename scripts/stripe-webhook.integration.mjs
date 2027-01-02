// Full local HTTP -> signed handler -> Supabase RPC -> ledger/balance flow.
// Generates synthetic events locally; never contacts Stripe or charges a card.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import https from 'node:https';
import http from 'node:http';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';
import nextEnv from '@next/env';

nextEnv.loadEnvConfig(process.cwd(), true);
const baseURL = new URL(process.argv[2] || 'https://localhost:3000');
assert.ok(['localhost', '127.0.0.1'].includes(baseURL.hostname));
assert.ok(
  ['localhost', '127.0.0.1'].includes(
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  )
);
assert.ok(
  process.env.STRIPE_WEBHOOK_SECRET,
  'A local webhook secret must be configured'
);
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);
const stripe = new Stripe('sk_test_local_no_external_calls');
const suffix = randomUUID();
const { data, error } = await db.auth.admin.createUser({
  email: `webhook-${suffix}@example.invalid`,
  password: randomUUID(),
  email_confirm: true,
  user_metadata: { first_name: 'Test', last_name: 'Webhook' },
});
assert.equal(error, null);
const studentId = data.user.id;
const meta = {
  sikaschool_student_id: studentId,
  plan_id: 'pack_eco_college',
  plan_kind: 'PACK',
  plan_level: 'COLLEGE',
  sessions_count: '8',
};
const checkout = {
  id: `cs_local_${suffix}`,
  object: 'checkout.session',
  mode: 'payment',
  payment_status: 'paid',
  amount_total: 14400,
  currency: 'eur',
  payment_intent: `pi_local_${suffix}`,
  metadata: meta,
  invoice: null,
};
function post(
  object,
  valid = true,
  type = 'checkout.session.completed',
  eventId = `evt_local_${suffix}`
) {
  const body = JSON.stringify({
    id: eventId,
    object: 'event',
    type,
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    data: { object },
  });
  const signature = stripe.webhooks.generateTestHeaderString({
    payload: body,
    secret: valid ? process.env.STRIPE_WEBHOOK_SECRET : 'invalid-test-secret',
  });
  return new Promise((resolve, reject) => {
    const transport = baseURL.protocol === 'https:' ? https : http;
    const request = transport.request(
      new URL('/api/webhooks/stripe', baseURL),
      {
        method: 'POST',
        rejectUnauthorized: false,
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signature,
        },
      },
      response => {
        response.resume();
        response.on('end', () => resolve(response.statusCode));
      }
    );
    request.on('timeout', () =>
      request.destroy(new Error('Local webhook timed out'))
    );
    request.on('error', reject);
    request.end(body);
  });
}
try {
  assert.equal(await post(checkout, false), 400);
  assert.equal(await post({ ...checkout, payment_status: 'unpaid' }), 200);
  const before = await db
    .from('student_credit_ledger')
    .select('id')
    .eq('student_id', studentId);
  assert.equal(before.error, null);
  assert.equal(before.data.length, 0);
  const statuses = await Promise.all(
    Array.from({ length: 4 }, () => post(checkout))
  );
  assert.deepEqual(statuses, [200, 200, 200, 200]);
  const ledger = await db
    .from('student_credit_ledger')
    .select('delta, payment_id, stripe_event_id')
    .eq('student_id', studentId);
  assert.equal(ledger.error, null);
  assert.equal(ledger.data.length, 1);
  assert.equal(ledger.data[0].delta, 8);
  const balance = await db
    .from('student_credits')
    .select('remaining_sessions, total_purchased')
    .eq('student_id', studentId)
    .single();
  assert.equal(balance.error, null);
  assert.equal(balance.data.remaining_sessions, 8);
  assert.equal(balance.data.total_purchased, 8);
  const payment = await db
    .from('payments')
    .select('status, amount_cents')
    .eq('id', ledger.data[0].payment_id)
    .single();
  assert.equal(payment.error, null);
  assert.equal(payment.data.status, 'PAID');
  assert.equal(payment.data.amount_cents, 14400);
  assert.equal(
    await post({ ...checkout, metadata: { ...meta, sessions_count: '-8' } }),
    500
  );
  process.stdout.write(
    'PASS: real local signed HTTP webhook, invalid signature, unpaid guard, 4 replays, atomic DB records, safe failure\n'
  );

  const paymentId = ledger.data[0].payment_id;
  const refundChargeId = `ch_local_${suffix}`;
  const charge = {
    id: refundChargeId,
    object: 'charge',
    payment_intent: checkout.payment_intent,
    amount: 14400,
    amount_refunded: 4320,
    refunded: false,
    currency: 'eur',
  };
  const readRefundState = async () => {
    const [paymentResult, balanceResult, refundLedgerResult] =
      await Promise.all([
        db
          .from('payments')
          .select('status, refunded_amount_cents, refunded_sessions')
          .eq('id', paymentId)
          .single(),
        db
          .from('student_credits')
          .select('remaining_sessions, total_purchased, total_refunded')
          .eq('student_id', studentId)
          .single(),
        db
          .from('student_credit_ledger')
          .select('delta, reason, stripe_source_ref')
          .eq('student_id', studentId)
          .eq('reason', 'STRIPE_REFUND')
          .order('created_at', { ascending: true }),
      ]);
    assert.equal(paymentResult.error, null);
    assert.equal(balanceResult.error, null);
    assert.equal(refundLedgerResult.error, null);
    return {
      payment: paymentResult.data,
      balance: balanceResult.data,
      ledger: refundLedgerResult.data,
    };
  };
  assert.equal(
    await post(
      charge,
      true,
      'charge.refunded',
      `evt_local_${suffix}_refund_30`
    ),
    200
  );
  let refundState = await readRefundState();
  assert.equal(refundState.payment.status, 'PARTIALLY_REFUNDED');
  assert.equal(refundState.payment.refunded_amount_cents, 4320);
  assert.equal(refundState.payment.refunded_sessions, 2);
  assert.deepEqual(refundState.balance, {
    remaining_sessions: 6,
    total_purchased: 8,
    total_refunded: 2,
  });
  assert.deepEqual(
    refundState.ledger.map(row => [
      row.delta,
      row.reason,
      row.stripe_source_ref,
    ]),
    [[-2, 'STRIPE_REFUND', `refund:${refundChargeId}:2`]]
  );
  assert.equal(
    await post(
      charge,
      true,
      'charge.refunded',
      `evt_local_${suffix}_refund_30`
    ),
    200
  );
  const replayedRefund = await readRefundState();
  assert.deepEqual(replayedRefund, refundState);
  assert.equal(
    await post(
      { ...charge, amount_refunded: 7920 },
      true,
      'charge.refunded',
      `evt_local_${suffix}_refund_55`
    ),
    200
  );
  refundState = await readRefundState();
  assert.equal(refundState.payment.status, 'PARTIALLY_REFUNDED');
  assert.equal(refundState.payment.refunded_amount_cents, 7920);
  assert.equal(refundState.payment.refunded_sessions, 4);
  assert.deepEqual(refundState.balance, {
    remaining_sessions: 4,
    total_purchased: 8,
    total_refunded: 4,
  });
  assert.deepEqual(
    refundState.ledger.map(row => row.delta),
    [-2, -2]
  );
  assert.equal(
    await post(
      { ...charge, amount_refunded: 14400, refunded: true },
      true,
      'charge.refunded',
      `evt_local_${suffix}_refund_100`
    ),
    200
  );
  refundState = await readRefundState();
  assert.equal(refundState.payment.status, 'REFUNDED');
  assert.equal(refundState.payment.refunded_amount_cents, 14400);
  assert.equal(refundState.payment.refunded_sessions, 8);
  assert.deepEqual(refundState.balance, {
    remaining_sessions: 0,
    total_purchased: 8,
    total_refunded: 8,
  });
  assert.deepEqual(
    refundState.ledger.map(row => row.delta),
    [-2, -2, -4]
  );
  process.stdout.write(
    'PASS: signed charge.refunded HTTP -> apply_stripe_refund (partial, replay, cumulative, full refund, ledger and balance)\n'
  );

  const capCheckout = {
    ...checkout,
    id: `cs_local_${suffix}_cap`,
    payment_intent: `pi_local_${suffix}_cap`,
  };
  assert.equal(
    await post(
      capCheckout,
      true,
      'checkout.session.completed',
      `evt_local_${suffix}_cap_paid`
    ),
    200
  );
  const capPaymentRow = await db
    .from('payments')
    .select('id')
    .eq('stripe_checkout_session', capCheckout.id)
    .single();
  assert.equal(capPaymentRow.error, null);
  const capPaymentId = capPaymentRow.data.id;
  const capConsumption = await db
    .from('student_credits')
    .update({ remaining_sessions: 3 })
    .eq('student_id', studentId)
    .eq('level', 'COLLEGE');
  assert.equal(capConsumption.error, null);
  const capChargeId = `ch_local_${suffix}_cap`;
  const capCharge = {
    id: capChargeId,
    object: 'charge',
    payment_intent: capCheckout.payment_intent,
    amount: 14400,
    amount_refunded: 7200,
    refunded: false,
    currency: 'eur',
  };
  const capEventId = `evt_local_${suffix}_refund_cap_72`;
  assert.equal(await post(capCharge, true, 'charge.refunded', capEventId), 500);
  const readCapState = async () => {
    const [paymentResult, balanceResult, ledgerResult] = await Promise.all([
      db
        .from('payments')
        .select('status, refunded_amount_cents, refunded_sessions')
        .eq('id', capPaymentId)
        .single(),
      db
        .from('student_credits')
        .select('remaining_sessions, total_purchased, total_refunded')
        .eq('student_id', studentId)
        .eq('level', 'COLLEGE')
        .single(),
      db
        .from('student_credit_ledger')
        .select('delta, stripe_source_ref')
        .eq('payment_id', capPaymentId)
        .eq('reason', 'STRIPE_REFUND'),
    ]);
    assert.equal(paymentResult.error, null);
    assert.equal(balanceResult.error, null);
    assert.equal(ledgerResult.error, null);
    return {
      payment: paymentResult.data,
      balance: balanceResult.data,
      ledger: ledgerResult.data,
    };
  };
  let capState = await readCapState();
  assert.equal(capState.payment.status, 'PAID');
  assert.equal(capState.payment.refunded_amount_cents, 0);
  assert.equal(capState.balance.remaining_sessions, 3);
  assert.equal(capState.ledger.length, 0);
  const capApproval = await db.rpc('apply_stripe_refund', {
    p_event_id: capEventId,
    p_payment_id: capPaymentId,
    p_refund: {
      stripe_payment_intent: capCharge.payment_intent,
      stripe_charge_id: capCharge.id,
      stripe_invoice_id: null,
      amount_cents: 14400,
      refunded_amount_cents: 7200,
      currency: 'EUR',
    },
    p_manual_approval: true,
  });
  assert.equal(capApproval.error, null);
  assert.equal(capApproval.data[0].applied, true);
  assert.equal(capApproval.data[0].revoked_sessions, 3);
  assert.equal(await post(capCharge, true, 'charge.refunded', capEventId), 200);
  capState = await readCapState();
  assert.equal(capState.payment.status, 'PARTIALLY_REFUNDED');
  assert.equal(capState.payment.refunded_amount_cents, 7200);
  assert.equal(capState.payment.refunded_sessions, 4);
  assert.deepEqual(capState.balance, {
    remaining_sessions: 0,
    total_purchased: 16,
    total_refunded: 11,
  });
  assert.deepEqual(
    capState.ledger.map(row => [row.delta, row.stripe_source_ref]),
    [[-3, `refund:${capChargeId}:4`]]
  );
  process.stdout.write(
    'PASS: signed refund above remaining credits fails with HTTP 500, manual approval caps revocation without debt, replay returns HTTP 200\n'
  );

  const failedInvoiceId = `in_local_${suffix}_failed`;
  const failedInvoice = {
    id: failedInvoiceId,
    object: 'invoice',
    amount_due: 4900,
    currency: 'eur',
    customer: `cus_local_${suffix}`,
    parent: {
      subscription_details: {
        subscription: `sub_local_${suffix}`,
        metadata: {
          ...meta,
          plan_kind: 'SUBSCRIPTION',
          plan_level: 'LYCEE',
          sessions_count: '4',
        },
      },
    },
  };
  assert.equal(
    await post(
      failedInvoice,
      true,
      'invoice.payment_failed',
      `evt_local_${suffix}_failed_1`
    ),
    200
  );
  const failedRows = await db
    .from('payments')
    .select('id, status, amount_cents, sessions_count, stripe_subscription_id')
    .eq('student_id', studentId)
    .eq('stripe_invoice_id', failedInvoiceId);
  assert.equal(failedRows.error, null);
  assert.equal(failedRows.data.length, 1);
  const failedPayment = failedRows.data[0];
  assert.equal(failedPayment.status, 'FAILED');
  assert.equal(failedPayment.amount_cents, 4900);
  assert.equal(failedPayment.sessions_count, 4);
  assert.equal(failedPayment.stripe_subscription_id, `sub_local_${suffix}`);
  const failedLedger = await db
    .from('student_credit_ledger')
    .select('id')
    .eq('payment_id', failedPayment.id);
  assert.equal(failedLedger.error, null);
  assert.equal(failedLedger.data.length, 0);
  const failedCredits = await db
    .from('student_credits')
    .select('id')
    .eq('student_id', studentId)
    .eq('level', 'LYCEE');
  assert.equal(failedCredits.error, null);
  assert.equal(failedCredits.data.length, 0);
  assert.equal(
    await post(
      failedInvoice,
      true,
      'invoice.payment_failed',
      `evt_local_${suffix}_failed_1`
    ),
    200
  );
  const failedRowsReplay = await db
    .from('payments')
    .select('id, status')
    .eq('student_id', studentId)
    .eq('stripe_invoice_id', failedInvoiceId);
  assert.equal(failedRowsReplay.error, null);
  assert.equal(failedRowsReplay.data.length, 1);
  assert.equal(failedRowsReplay.data[0].status, 'FAILED');
  process.stdout.write(
    'PASS: signed invoice.payment_failed HTTP -> record_stripe_failed_invoice (FAILED row, replay, no credits or ledger)\n'
  );

  const subscriptionInvoiceId = `in_local_${suffix}_subscription`;
  const subscriptionIntentId = `pi_local_${suffix}_subscription`;
  const paidSubscriptionInvoice = {
    id: subscriptionInvoiceId,
    object: 'invoice',
    status: 'paid',
    amount_paid: 9900,
    currency: 'eur',
    customer: `cus_local_${suffix}`,
    parent: {
      subscription_details: {
        subscription: `sub_local_${suffix}_subscription`,
        metadata: {
          ...meta,
          plan_id: 'abonnement_superieur',
          plan_kind: 'SUBSCRIPTION',
          plan_level: 'SUPERIEUR',
          sessions_count: '4',
        },
      },
    },
    status_transitions: { paid_at: Math.floor(Date.now() / 1000) },
    hosted_invoice_url: null,
    invoice_pdf: null,
    payments: {
      object: 'list',
      data: [
        {
          id: `inpay_local_${suffix}`,
          object: 'invoice_payment',
          status: 'paid',
          payment: {
            type: 'payment_intent',
            payment_intent: subscriptionIntentId,
          },
        },
      ],
    },
  };
  assert.equal(
    await post(
      paidSubscriptionInvoice,
      true,
      'invoice.payment_succeeded',
      `evt_local_${suffix}_subscription_paid`
    ),
    200
  );
  const subscriptionRows = await db
    .from('payments')
    .select(
      'id, status, refunded_amount_cents, refunded_sessions, stripe_payment_intent'
    )
    .eq('student_id', studentId)
    .eq('stripe_invoice_id', subscriptionInvoiceId);
  assert.equal(subscriptionRows.error, null);
  assert.equal(subscriptionRows.data.length, 1);
  assert.equal(subscriptionRows.data[0].status, 'PAID');
  assert.equal(
    subscriptionRows.data[0].stripe_payment_intent,
    subscriptionIntentId
  );
  assert.equal(subscriptionRows.data[0].refunded_amount_cents, 0);
  const subscriptionPaymentId = subscriptionRows.data[0].id;
  const readSubscriptionRefundState = async () => {
    const [paymentResult, balanceResult, ledgerResult] = await Promise.all([
      db
        .from('payments')
        .select(
          'status, refunded_amount_cents, refunded_sessions, stripe_invoice_id'
        )
        .eq('id', subscriptionPaymentId)
        .single(),
      db
        .from('student_credits')
        .select('remaining_sessions, total_purchased, total_refunded')
        .eq('student_id', studentId)
        .eq('level', 'SUPERIEUR')
        .single(),
      db
        .from('student_credit_ledger')
        .select('delta, reason, stripe_source_ref')
        .eq('student_id', studentId)
        .eq('level', 'SUPERIEUR')
        .order('created_at', { ascending: true }),
    ]);
    assert.equal(paymentResult.error, null);
    assert.equal(balanceResult.error, null);
    assert.equal(ledgerResult.error, null);
    return {
      payment: paymentResult.data,
      balance: balanceResult.data,
      ledger: ledgerResult.data,
    };
  };
  const subscriptionChargeId = `ch_local_${suffix}_subscription`;
  const subscriptionCharge = {
    id: subscriptionChargeId,
    object: 'charge',
    payment_intent: subscriptionIntentId,
    invoice: subscriptionInvoiceId,
    amount: 9900,
    amount_refunded: 4950,
    refunded: false,
    currency: 'eur',
  };
  assert.equal(
    await post(
      subscriptionCharge,
      true,
      'charge.refunded',
      `evt_local_${suffix}_subscription_refund_50`
    ),
    200
  );
  let subscriptionState = await readSubscriptionRefundState();
  assert.equal(subscriptionState.payment.status, 'PARTIALLY_REFUNDED');
  assert.equal(subscriptionState.payment.refunded_amount_cents, 4950);
  assert.equal(subscriptionState.payment.refunded_sessions, 2);
  assert.equal(
    subscriptionState.payment.stripe_invoice_id,
    subscriptionInvoiceId
  );
  assert.deepEqual(subscriptionState.balance, {
    remaining_sessions: 2,
    total_purchased: 4,
    total_refunded: 2,
  });
  assert.deepEqual(
    subscriptionState.ledger.map(row => [
      row.delta,
      row.reason,
      row.stripe_source_ref,
    ]),
    [
      [4, 'SUBSCRIPTION_RENEWAL', `invoice:${subscriptionInvoiceId}`],
      [-2, 'STRIPE_REFUND', `refund:${subscriptionChargeId}:2`],
    ]
  );
  assert.equal(
    await post(
      subscriptionCharge,
      true,
      'charge.refunded',
      `evt_local_${suffix}_subscription_refund_50`
    ),
    200
  );
  assert.deepEqual(await readSubscriptionRefundState(), subscriptionState);
  assert.equal(
    await post(
      { ...subscriptionCharge, amount_refunded: 9900, refunded: true },
      true,
      'charge.refunded',
      `evt_local_${suffix}_subscription_refund_100`
    ),
    200
  );
  subscriptionState = await readSubscriptionRefundState();
  assert.equal(subscriptionState.payment.status, 'REFUNDED');
  assert.equal(subscriptionState.payment.refunded_amount_cents, 9900);
  assert.equal(subscriptionState.payment.refunded_sessions, 4);
  assert.equal(
    subscriptionState.payment.stripe_invoice_id,
    subscriptionInvoiceId
  );
  assert.deepEqual(subscriptionState.balance, {
    remaining_sessions: 0,
    total_purchased: 4,
    total_refunded: 4,
  });
  assert.deepEqual(
    subscriptionState.ledger.map(row => row.delta),
    [4, -2, -2]
  );
  process.stdout.write(
    'PASS: signed charge.refunded HTTP -> apply_stripe_refund for subscription invoice stripe_invoice_id (partial, replay, full refund, ledger and balance)\n'
  );
} finally {
  const cleanup = await db.auth.admin.deleteUser(studentId);
  assert.equal(cleanup.error, null);
}
