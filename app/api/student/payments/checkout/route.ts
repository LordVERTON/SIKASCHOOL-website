/**
 * POST /api/student/payments/checkout
 *
 * Body: { planId: string }
 * Response: { url: string } -> URL de la page Stripe Checkout
 *
 * Crée une Stripe Checkout Session (mode payment ou subscription selon plan.kind)
 * puis renvoie l'URL hostée par Stripe. Le front effectue ensuite un
 * window.location.href = url (redirection la plus user-friendly).
 */

import { NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { randomBytes } from 'node:crypto';
import { originGuard } from '@/lib/api-access';
import { getUserSession } from '@/lib/auth';
import { stripe, assertStripeConfigured, getPlan } from '@/lib/stripe';
import { supabaseAdmin } from '@/lib/supabase';
import { getOrCreateStripeCustomer } from '@/lib/stripe-customer';
import {
  canAccessStudentFeatures,
  getEffectiveStudentAccess,
  getStudentSpaceBasePath,
} from '@/lib/student-access';

export async function POST(req: Request) {
  const originError = originGuard(req);
  if (originError) return originError;
  try {
    const user = await getUserSession();
    if (!canAccessStudentFeatures(user)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const access = await getEffectiveStudentAccess(user);
    if (!access) {
      return NextResponse.json(
        { error: 'Aucun élève lié à ce compte parent' },
        { status: 404 }
      );
    }

    assertStripeConfigured();

    const body = await req.json().catch(() => ({}));
    const planId = typeof body?.planId === 'string' ? body.planId : '';
    const plan = getPlan(planId);

    if (!plan) {
      return NextResponse.json(
        { error: 'Plan inconnu', planId },
        { status: 400 }
      );
    }

    if (plan.kind === 'SUBSCRIPTION') {
      const { data: existingSubscription, error: subscriptionError } =
        await supabaseAdmin
          .from('subscriptions')
          .select('id')
          .eq('student_id', access.effectiveStudentId)
          .in('status', [
            'active',
            'trialing',
            'past_due',
            'unpaid',
            'incomplete',
            'paused',
          ])
          .limit(1)
          .maybeSingle();
      if (subscriptionError) throw new Error('Subscription lookup failed');
      if (existingSubscription) {
        return NextResponse.json(
          { error: 'Un abonnement est déjà actif pour cet élève.' },
          { status: 409 }
        );
      }
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const customerId = await getOrCreateStripeCustomer(user.id);

    const spaceBase = getStudentSpaceBasePath(user.role);
    const successUrl = `${appUrl}${spaceBase}/paiements/success?session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${appUrl}${spaceBase}/paiements/cancel`;

    const commonMetadata: Record<string, string> = {
      sikaschool_user_id: user.id,
      sikaschool_student_id: access.effectiveStudentId,
      plan_id: plan.id,
      plan_kind: plan.kind,
      plan_level: plan.level,
      sessions_count: String(plan.sessions ?? 0),
    };

    let session: Stripe.Checkout.Session;
    const integrationIdentifier =
      'sikaschool-hosted-' +
      Array.from(randomBytes(8), byte =>
        String.fromCharCode(97 + (byte % 26))
      ).join('');

    if (plan.kind === 'SUBSCRIPTION') {
      session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        integration_identifier: integrationIdentifier,
        customer: customerId,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: plan.currency,
              unit_amount: plan.priceCents,
              recurring: { interval: plan.recurringInterval ?? 'month' },
              product_data: {
                name: plan.name,
                description: plan.description,
                metadata: { plan_id: plan.id, level: plan.level },
              },
            },
          },
        ],
        allow_promotion_codes: true,
        billing_address_collection: 'auto',
        locale: 'fr',
        success_url: successUrl,
        cancel_url: cancelUrl,
        subscription_data: { metadata: commonMetadata },
        metadata: commonMetadata,
      });
    } else {
      // PACK ou SESSION : paiement unique
      session = await stripe.checkout.sessions.create({
        mode: 'payment',
        integration_identifier: integrationIdentifier,
        customer: customerId,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: plan.currency,
              unit_amount: plan.priceCents,
              product_data: {
                name: plan.name,
                description: plan.description,
                metadata: { plan_id: plan.id, level: plan.level },
              },
            },
          },
        ],
        allow_promotion_codes: true,
        billing_address_collection: 'auto',
        locale: 'fr',
        payment_intent_data: {
          metadata: commonMetadata,
          // Activation du reçu email automatique côté Stripe
          receipt_email: user.email,
        },
        invoice_creation: { enabled: true },
        success_url: successUrl,
        cancel_url: cancelUrl,
        metadata: commonMetadata,
      });
    }

    if (!session.url) {
      return NextResponse.json(
        { error: 'Impossible de générer la session Stripe' },
        { status: 500 }
      );
    }

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch {
    console.error('[payments/checkout] preparation failed');
    return NextResponse.json(
      { error: 'Le paiement n’a pas pu être préparé. Veuillez réessayer.' },
      { status: 500 }
    );
  }
}
