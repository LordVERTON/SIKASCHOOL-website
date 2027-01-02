import type Stripe from 'stripe';
import { stripe } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase';
import {
  stripePaymentSchema,
  stripeFailedInvoiceSchema,
} from '@/lib/stripe-payment';

function reference(value: string | { id: string } | null | undefined) {
  return typeof value === 'string' ? value : (value?.id ?? null);
}

function subscriptionReference(invoice: Stripe.Invoice) {
  const legacy = invoice as unknown as {
    subscription?: string | { id: string };
  };
  return reference(
    invoice.parent?.subscription_details?.subscription ?? legacy.subscription
  );
}

function metadata(meta: Stripe.Metadata | null | undefined) {
  return {
    student_id: meta?.sikaschool_student_id || meta?.sikaschool_user_id,
    plan_id: meta?.plan_id,
    kind: meta?.plan_kind?.toUpperCase(),
    level: meta?.plan_level,
    sessions_count: Number(meta?.sessions_count),
  };
}

async function subscriptionMetadata(invoice: Stripe.Invoice, subId: string) {
  let details = metadata(invoice.parent?.subscription_details?.metadata);
  if (!details.student_id && !details.plan_id) {
    const sub = await stripe.subscriptions.retrieve(subId);
    details = metadata(sub.metadata);
  }
  return details;
}

async function invoicePaymentIntent(invoice: Stripe.Invoice) {
  const legacy = invoice as unknown as {
    payment_intent?: string | { id: string };
  };
  const direct = reference(legacy.payment_intent);
  if (direct) return direct;
  const embedded = invoice.payments?.data?.find(
    item =>
      item.payment?.type === 'payment_intent' &&
      reference(item.payment.payment_intent)
  );
  if (embedded) return reference(embedded.payment.payment_intent);
  const listed = await stripe.invoicePayments.list({ invoice: invoice.id });
  const payment = listed.data.find(
    item =>
      item.payment?.type === 'payment_intent' &&
      reference(item.payment.payment_intent)
  );
  return reference(payment?.payment.payment_intent);
}

export async function processStripeEvent(event: Stripe.Event) {
  if (!stripe) throw new Error('Stripe unavailable');
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object as Stripe.Checkout.Session;
      // Subscription invoices are the sole accounting source, including the first one.
      if (
        session.mode === 'subscription' ||
        session.metadata?.plan_kind === 'SUBSCRIPTION'
      )
        return;
      // Completed checkout does not imply settled payment for delayed payment methods.
      if (session.payment_status !== 'paid') return;
      const details = metadata(session.metadata);
      if (!details.student_id && !details.plan_id) return;
      const invoice = session.invoice
        ? await stripe.invoices.retrieve(reference(session.invoice)!)
        : null;
      const payment = stripePaymentSchema.parse({
        ...details,
        stripe_checkout_session: session.id,
        stripe_invoice_id: invoice?.id ?? null,
        stripe_payment_intent: reference(session.payment_intent),
        stripe_subscription_id: null,
        stripe_customer_id: reference(session.customer),
        amount_cents: session.amount_total,
        currency: session.currency?.toUpperCase(),
        paid_at: new Date(event.created * 1000).toISOString(),
        hosted_invoice_url: invoice?.hosted_invoice_url ?? null,
        invoice_pdf_url: invoice?.invoice_pdf ?? null,
      });
      const { error } = await supabaseAdmin.rpc('apply_stripe_payment', {
        p_event_id: event.id,
        p_payment: payment,
      });
      if (error) throw new Error('Payment transaction failed');
      return;
    }
    case 'invoice.paid':
    case 'invoice.payment_succeeded': {
      const invoice = event.data.object as Stripe.Invoice;
      const subId = subscriptionReference(invoice);
      if (!subId || invoice.status !== 'paid') return;
      const details = await subscriptionMetadata(invoice, subId);
      if (!details.student_id && !details.plan_id) return;
      const payment = stripePaymentSchema.parse({
        ...details,
        kind: 'SUBSCRIPTION',
        stripe_checkout_session: null,
        stripe_invoice_id: invoice.id,
        stripe_payment_intent: await invoicePaymentIntent(invoice),
        stripe_subscription_id: subId,
        stripe_customer_id: reference(invoice.customer),
        amount_cents: invoice.amount_paid,
        currency: invoice.currency.toUpperCase(),
        paid_at: new Date(
          (invoice.status_transitions.paid_at ?? event.created) * 1000
        ).toISOString(),
        hosted_invoice_url: invoice.hosted_invoice_url ?? null,
        invoice_pdf_url: invoice.invoice_pdf ?? null,
      });
      const { error } = await supabaseAdmin.rpc('apply_stripe_payment', {
        p_event_id: event.id,
        p_payment: payment,
      });
      if (error) throw new Error('Payment transaction failed');
      return;
    }
    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const subId = subscriptionReference(invoice);
      if (!subId) return;
      const details = await subscriptionMetadata(invoice, subId);
      if (!details.student_id && !details.plan_id) return;
      const legacy = invoice as unknown as {
        payment_intent?: string | { id: string };
      };
      const failedInvoice = stripeFailedInvoiceSchema.parse({
        ...details,
        kind: 'SUBSCRIPTION',
        stripe_checkout_session: null,
        stripe_invoice_id: invoice.id,
        stripe_payment_intent: reference(legacy.payment_intent),
        stripe_subscription_id: subId,
        stripe_customer_id: reference(invoice.customer),
        amount_cents: invoice.amount_due,
        currency: invoice.currency.toUpperCase(),
        hosted_invoice_url: invoice.hosted_invoice_url ?? null,
        invoice_pdf_url: invoice.invoice_pdf ?? null,
      });
      const { error } = await supabaseAdmin.rpc(
        'record_stripe_failed_invoice',
        { p_event_id: event.id, p_payment: failedInvoice }
      );
      if (error) throw new Error('Failed invoice transaction failed');
      return;
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted': {
      const sub = await stripe.subscriptions.retrieve(event.data.object.id);
      const details = metadata(sub.metadata);
      if (!details.student_id || !details.plan_id) return;
      const period = sub.items.data[0];
      const { error } = await supabaseAdmin.from('subscriptions').upsert(
        {
          student_id: details.student_id,
          stripe_subscription_id: sub.id,
          stripe_customer_id: reference(sub.customer),
          plan_id: details.plan_id,
          level: details.level ?? null,
          status: sub.status,
          current_period_start: period
            ? new Date(period.current_period_start * 1000).toISOString()
            : null,
          current_period_end: period
            ? new Date(period.current_period_end * 1000).toISOString()
            : null,
          cancel_at_period_end: sub.cancel_at_period_end,
          cancel_at: sub.cancel_at
            ? new Date(sub.cancel_at * 1000).toISOString()
            : null,
          canceled_at: sub.canceled_at
            ? new Date(sub.canceled_at * 1000).toISOString()
            : null,
        },
        { onConflict: 'stripe_subscription_id' }
      );
      if (error) throw new Error('Subscription update failed');
      return;
    }
    case 'charge.refunded': {
      await processStripeRefund(event);
    }
  }
}

type RefundResult = {
  payment_id: string;
  applied: boolean;
  revoked_sessions: number;
};

/**
 * Projects a Stripe charge refund onto the local payment, credits and ledger.
 * The webhook never sets manual approval. Only the admin route may set it,
 * after checking the Stripe event, to cap revocation at the remaining balance
 * instead of rejecting an over-cap refund. Returns null when the event has
 * nothing to project.
 */
export async function processStripeRefund(
  event: Stripe.Event,
  options: { manualApproval?: boolean } = {}
): Promise<RefundResult | null> {
  if (!stripe) throw new Error('Stripe unavailable');
  if (event.type !== 'charge.refunded')
    throw new Error('Refund event required');
  const charge = event.data.object as Stripe.Charge;
  const intentId = reference(charge.payment_intent);
  if (!intentId || !charge.amount_refunded) return null;
  const paymentColumns =
    'id, stripe_invoice_id, stripe_subscription_id, kind';
  const { data: initialPayment, error: lookupError } = await supabaseAdmin
    .from('payments')
    .select(paymentColumns)
    .eq('stripe_payment_intent', intentId)
    .maybeSingle();
  if (lookupError) throw new Error('Refund lookup failed');
  let payment = initialPayment;
  const legacyCharge = charge as unknown as {
    invoice?: string | { id: string };
  };
  const invoiceId = reference(legacyCharge.invoice);
  if (!payment && invoiceId) {
    const fallback = await supabaseAdmin
      .from('payments')
      .select(paymentColumns)
      .eq('stripe_invoice_id', invoiceId)
      .maybeSingle();
    if (fallback.error) throw new Error('Refund lookup failed');
    payment = fallback.data;
  }
  if (!payment) throw new Error('Refund payment not recorded');
  const { data, error } = await supabaseAdmin.rpc('apply_stripe_refund', {
    p_event_id: event.id,
    p_payment_id: payment.id,
    p_refund: {
      stripe_payment_intent: intentId,
      stripe_charge_id: charge.id,
      stripe_invoice_id: payment.stripe_invoice_id,
      amount_cents: charge.amount,
      refunded_amount_cents: charge.amount_refunded,
      currency: charge.currency.toUpperCase(),
    },
    ...(options.manualApproval ? { p_manual_approval: true } : {}),
  });
  if (error) throw new Error('Refund transaction failed', { cause: error });
  const rows = Array.isArray(data) ? data : data ? [data] : [];
  const refundedInFull =
    charge.refunded === true || charge.amount_refunded >= charge.amount;
  if (refundedInFull && payment.stripe_invoice_id) {
    await cancelRefundedSubscription(payment, invoiceId);
  }
  return rows[0] ?? null;
}

/**
 * A fully refunded subscription invoice cancels its subscription immediately,
 * so no further renewal invoice or credit can be granted. Partial refunds
 * never cancel. Only called after the refund projection succeeded, so an
 * over-cap refund awaiting manual approval does not cancel on its own.
 */
async function cancelRefundedSubscription(
  payment: {
    stripe_invoice_id: string | null;
    stripe_subscription_id: string | null;
  },
  invoiceId: string | null
) {
  if (!stripe) throw new Error('Stripe unavailable');
  let subscriptionId = payment.stripe_subscription_id;
  if (!subscriptionId) {
    const invoiceRef = payment.stripe_invoice_id ?? invoiceId;
    if (!invoiceRef) throw new Error('Subscription reference missing');
    const invoice = await stripe.invoices.retrieve(invoiceRef);
    subscriptionId = subscriptionReference(invoice);
  }
  if (!subscriptionId) throw new Error('Subscription reference missing');
  try {
    await stripe.subscriptions.cancel(subscriptionId);
  } catch (error) {
    const message = String(
      (error as { message?: string } | null)?.message ?? error ?? ''
    );
    const code = (error as { code?: string } | null)?.code;
    const alreadyCanceled =
      code === 'resource_missing' ||
      /already.*(cancel|canceled)|canceled subscription/i.test(message);
    if (!alreadyCanceled) {
      throw new Error('Subscription cancellation failed', { cause: error });
    }
  }
  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({
      status: 'canceled',
      canceled_at: new Date().toISOString(),
    })
    .eq('stripe_subscription_id', subscriptionId);
  if (error) throw new Error('Subscription update failed');
}
