import { getSubscriptionStatusLabel } from './status-labels';

export function subscriptionDisplay(
  subscription: {
    status: string;
    cancel_at?: string | null;
    cancel_at_period_end?: boolean | null;
    current_period_end?: string | null;
  } | null | undefined
) {
  const status = subscription?.status.toLowerCase();
  return {
    label: subscription ? getSubscriptionStatusLabel(status) : 'Aucun',
    healthy: status === 'active' || status === 'trialing',
    paymentRequired: ['past_due', 'unpaid', 'incomplete'].includes(status || ''),
    cancellationDate:
      subscription?.cancel_at ||
      (subscription?.cancel_at_period_end
        ? subscription.current_period_end
        : null),
  };
}
