/**
 * POST /api/student/payments/portal
 *
 * Ouvre une session Stripe Customer Portal : la famille peut
 * - consulter/télécharger ses factures
 * - mettre à jour sa carte
 * - résilier son abonnement
 *
 * Response: { url: string }
 */

import { NextResponse } from 'next/server';
import { originGuard } from '@/lib/api-access';
import { getUserSession } from '@/lib/auth';
import { stripe, assertStripeConfigured } from '@/lib/stripe';
import { getOrCreateStripeCustomer } from '@/lib/stripe-customer';
import {
  canAccessStudentFeatures,
  getStudentSpaceBasePath,
} from '@/lib/student-access';

export async function POST(request: Request) {
  const originError = originGuard(request);
  if (originError) return originError;
  try {
    const user = await getUserSession();
    if (!canAccessStudentFeatures(user)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    assertStripeConfigured();

    const customerId = await getOrCreateStripeCustomer(user.id);
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

    const portal = await stripe.billingPortal.sessions.create({
      customer: customerId,
      configuration: process.env.STRIPE_PORTAL_CONFIGURATION_ID || undefined,
      return_url: `${appUrl}${getStudentSpaceBasePath(user.role)}/paiements`,
      locale: 'fr',
    });

    return NextResponse.json({ url: portal.url });
  } catch {
    console.error('[payments/portal] preparation failed');
    return NextResponse.json(
      { error: 'Le portail de paiement est temporairement indisponible.' },
      { status: 503 }
    );
  }
}
