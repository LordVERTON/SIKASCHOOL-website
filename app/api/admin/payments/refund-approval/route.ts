import {
  AccessError,
  accessErrorResponse,
  requireApiUser,
} from '@/lib/api-access';
import { stripe, stripeMode } from '@/lib/stripe';
import { processStripeRefund } from '@/lib/stripe-webhook';

const eventIdPattern = /^evt_[A-Za-z0-9_]+$/;

function refundErrorStatus(error: unknown): number {
  const failure = error as { message?: unknown; cause?: unknown } | null;
  if (failure?.message === 'Refund lookup failed') return 503;
  if (failure?.message === 'Refund payment not recorded') return 409;
  if (failure?.message === 'Refund transaction failed') {
    const code = (failure.cause as { code?: string } | undefined)?.code;
    if (code === '22023') return 400;
    if (code === 'P0001') return 409;
  }
  return 500;
}

const errorMessages: Record<number, string> = {
  400: 'Remboursement incompatible avec le paiement local',
  409: 'Paiement introuvable ou ledger non réconcilié',
  503: 'Service temporairement indisponible',
  500: 'Validation du remboursement impossible',
};

/**
 * Admin approval for a refund that exceeds the remaining credits. The body is
 * limited to a Stripe event id: the refund amounts and payment are re-read
 * from Stripe, never accepted from the caller.
 */
export async function POST(request: Request) {
  try {
    await requireApiUser(request, ['ADMIN']);
    if (!stripe) throw new AccessError(503, 'Stripe indisponible');
    const body = await request.json().catch(() => null);
    const eventId = body?.eventId;
    if (typeof eventId !== 'string' || !eventIdPattern.test(eventId)) {
      throw new AccessError(400, 'Identifiant d’événement Stripe invalide');
    }
    let event;
    try {
      event = await stripe.events.retrieve(eventId);
    } catch {
      throw new AccessError(404, 'Événement Stripe introuvable');
    }
    if (event.livemode !== (stripeMode === 'live')) {
      throw new AccessError(400, 'Environnement Stripe incompatible');
    }
    if (event.type !== 'charge.refunded') {
      throw new AccessError(
        400,
        'L’événement n’est pas un remboursement Stripe'
      );
    }
    let result;
    try {
      result = await processStripeRefund(event, { manualApproval: true });
    } catch (error) {
      const status = refundErrorStatus(error);
      if (status === 500) {
        console.error('[stripe] manual refund approval failed', { eventId });
      }
      throw new AccessError(status, errorMessages[status]);
    }
    if (!result) {
      throw new AccessError(409, 'Aucun remboursement à appliquer');
    }
    return Response.json(
      {
        success: true,
        eventId: event.id,
        paymentId: result.payment_id,
        applied: result.applied,
        revokedSessions: result.revoked_sessions,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return accessErrorResponse(error);
  }
}
