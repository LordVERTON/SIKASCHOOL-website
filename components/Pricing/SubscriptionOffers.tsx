'use client';

import { usePathname } from 'next/navigation';
import Button from '@/components/Common/Button';
import Alert from '@/components/Common/Alert';
import { useLanguage } from '@/context/LanguageContext';
import { CLIENT_PLANS, getLevelLabel } from '@/lib/payments-catalog';
import { getCheckoutReturnPath } from '@/lib/public-offer-return';
import PlanCard from './PlanCard';
import { usePlanCheckout } from './usePlanCheckout';

export default function SubscriptionOffers() {
  const { language } = useLanguage();
  const pathname = usePathname();
  const fr = language === 'fr';
  const { startCheckout, pendingPlan, error } = usePlanCheckout(
    getCheckoutReturnPath(pathname)
  );
  return (
    <section className="mt-14" aria-labelledby="subscription-offers-title">
      <h2 id="subscription-offers-title" className="text-2xl font-bold">
        {fr ? 'Abonnements mensuels' : 'Monthly subscriptions'}
      </h2>
      <p className="mt-3 max-w-3xl text-sm">
        {fr
          ? '4 séances par mois pour le niveau choisi. Renouvellement automatique ; la résiliation depuis le portail prend effet à la fin de la période payée.'
          : '4 sessions per month for your selected level. Renews automatically; cancellation through the portal takes effect at the end of the paid period.'}
      </p>
      {error && <Alert className="mt-6">{error}</Alert>}
      <div className="mt-6 grid gap-6 md:grid-cols-3">
        {CLIENT_PLANS.filter(plan => plan.kind === 'SUBSCRIPTION').map(plan => (
          <PlanCard
            key={plan.id}
            plan={plan}
            language={language}
            headingLevel="h3"
          >
            <Button
              className="w-full"
              disabled={pendingPlan !== null}
              loading={pendingPlan === plan.id}
              loadingLabel={
                fr ? 'Préparation du paiement…' : 'Preparing checkout…'
              }
              onClick={() => void startCheckout(plan.id)}
            >
              {fr
                ? `Souscrire l’abonnement ${plan.levelLabel}`
                : `Subscribe for ${getLevelLabel(plan.level, language)}`}
            </Button>
          </PlanCard>
        ))}
      </div>
    </section>
  );
}
