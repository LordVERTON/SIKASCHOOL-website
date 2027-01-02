import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Conditions générales de vente | SikaSchool',
  description:
    'Conditions générales de vente de SikaSchool : offres, paiement, crédits de séances, remboursements et abonnements.',
};

export default function CgvPage() {
  return (
    <div className="dark:bg-blacksection min-h-screen bg-white pt-36 pb-16 text-black dark:text-white">
      <div className="mx-auto max-w-4xl px-6">
        <header className="mb-12">
          <p className="text-primary text-sm tracking-wide uppercase">
            Conditions générales de vente
          </p>
          <h1 className="mt-2 text-3xl font-semibold md:text-4xl">
            Conditions générales de vente
          </h1>
          <p className="text-waterloo dark:text-manatee mt-4">
            Ces conditions régissent les packs de séances, les séances à l’unité
            et les abonnements achetés sur SikaSchool.
          </p>
        </header>

        <section className="space-y-8 text-base leading-relaxed">
          <article>
            <h2 className="text-2xl font-semibold">Offres et prix</h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Les offres, le nombre de séances et les prix affichés sur le site
              sont indiqués en euros, toutes taxes comprises. Le paiement est
              traité par Stripe. Seul le paiement confirmé par Stripe crédite
              les séances du compte élève.
            </p>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">
              Crédits de séances et remboursement
            </h2>
            <ul className="text-waterloo dark:text-manatee mt-3 list-disc space-y-2 pl-6">
              <li>
                Un remboursement est calculé au prorata du montant remboursé
                cumulé. Les séances correspondantes sont retirées du solde du
                niveau concerné, arrondies au nombre entier inférieur.
              </li>
              <li>
                Le retrait est plafonné aux séances restantes du niveau. Le
                solde ne devient jamais négatif et aucune dette de séances
                n’est créée. Les séances déjà utilisées ne sont pas reprises
                au-delà du solde disponible.
              </li>
              <li>
                Si le retrait dépasse les séances restantes, une validation
                manuelle par SikaSchool est nécessaire. Après validation, le
                solde est retiré au maximum disponible, sans dette, et
                l’excédent est abandonné.
              </li>
            </ul>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">
              Abonnements et résiliation
            </h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Un abonnement est renouvelé chaque mois jusqu’à sa résiliation
              depuis le portail de gestion ou par SikaSchool. Le remboursement
              intégral d’une facture d’abonnement résilie l’abonnement. Un
              remboursement partiel ne résilie pas l’abonnement.
            </p>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">Contact</h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Pour toute question sur une commande, un remboursement ou un
              abonnement, contacte SikaSchool depuis{' '}
              <a
                href="/support"
                className="text-primary hover:text-primaryho underline"
              >
                la page support
              </a>{' '}
              ou par e-mail à{' '}
              <a
                href="mailto:sikaschoolservice@gmail.com"
                className="text-primary hover:text-primaryho underline"
              >
                sikaschoolservice@gmail.com
              </a>
              .
            </p>
          </article>
        </section>
      </div>
    </div>
  );
}
