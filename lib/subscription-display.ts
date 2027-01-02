import { getSubscriptionStatusLabel } from './status-labels';

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function subscriptionDisplay(
  subscription:
    | {
        status: string;
        cancel_at?: string | null;
        cancel_at_period_end?: boolean | null;
        current_period_end?: string | null;
      }
    | null
    | undefined
) {
  const status = subscription?.status.trim().toLowerCase() || null;
  const healthy = status === 'active' || status === 'trialing';
  const paymentRequired = ['past_due', 'unpaid', 'incomplete'].includes(
    status || ''
  );
  const cancellationDate =
    subscription?.cancel_at ||
    (subscription?.cancel_at_period_end
      ? (subscription.current_period_end ?? null)
      : null);
  const hint = !subscription
    ? 'Choisissez votre formule mensuelle ci-dessous'
    : paymentRequired
      ? 'Paiement à régulariser depuis le portail'
      : cancellationDate
        ? `Résiliation prévue le ${formatDate(cancellationDate)}`
        : `Prochain prélèvement le ${formatDate(subscription.current_period_end)}`;
  return {
    label: subscription ? getSubscriptionStatusLabel(status) : 'Aucun',
    healthy,
    paymentRequired,
    cancellationDate,
    hint,
  };
}
