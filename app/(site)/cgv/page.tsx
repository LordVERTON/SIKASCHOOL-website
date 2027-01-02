import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Conditions générales de vente | SikaSchool',
  description:
    'Conditions générales de vente de SikaSchool : identité de l’éditeur, offres, paiement, crédits de séances, remboursements, droit de rétractation, abonnements, garanties légales et médiation.',
};

const linkClass = 'text-primary hover:text-primaryho underline';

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
            et les abonnements achetés sur SikaSchool par des consommateurs. Le
            droit français s’applique.
          </p>
        </header>

        <section className="space-y-8 text-base leading-relaxed">
          <article>
            <h2 className="text-2xl font-semibold">Identité de l’éditeur</h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Le site SikaSchool est édité et les offres sont vendues par
              Ruudy-Rodney MBOUZA (nom d’usage MBOUZA), entrepreneur
              individuel exerçant en auto-entrepreneur.
            </p>
            <ul className="text-waterloo dark:text-manatee mt-3 list-disc space-y-2 pl-6">
              <li>Éditeur : Ruudy-Rodney MBOUZA (nom d’usage MBOUZA).</li>
              <li>
                Statut : auto-entrepreneur, profession libérale non
                réglementée.
              </li>
              <li>SIREN : 900696113.</li>
              <li>SIRET : 90069611300019.</li>
              <li>
                Numéro de compte auto-entrepreneur : 117000001566768444.
              </li>
              <li>
                E-mail :{' '}
                <a href="mailto:sikaschoolservice@gmail.com" className={linkClass}>
                  sikaschoolservice@gmail.com
                </a>
                . Support :{' '}
                <Link href="/support" className={linkClass}>
                  page support
                </Link>
                .
              </li>
              <li>
                Protection des données :{' '}
                <a href="mailto:dpo@sikaschool.com" className={linkClass}>
                  dpo@sikaschool.com
                </a>
                .
              </li>
            </ul>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">Objet</h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Les présentes conditions générales de vente s’appliquent à toute
              commande passée sur le site SikaSchool (sikaschool.com), exploité
              par Ruudy-Rodney MBOUZA. Toute commande suppose l’acceptation
              préalable de ces conditions. Elles complètent la{' '}
              <Link href="/donnees-personnelles" className={linkClass}>
                politique de protection des données
              </Link>
              .
            </p>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">Offres et prix</h2>
            <ul className="text-waterloo dark:text-manatee mt-3 list-disc space-y-2 pl-6">
              <li>
                Les offres, le nombre de séances et les prix affichés sur le
                site sont indiqués en euros, toutes taxes comprises.
              </li>
              <li>
                Les prix applicables sont ceux affichés au moment de la
                commande.
              </li>
              <li>
                Les packs de séances, les séances à l’unité et les abonnements
                mensuels portent sur des cours particuliers en ligne ou en
                présentiel selon l’offre choisie.
              </li>
            </ul>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">Commande et paiement</h2>
            <ul className="text-waterloo dark:text-manatee mt-3 list-disc space-y-2 pl-6">
              <li>
                Le paiement est traité par Stripe, sur une page de paiement
                sécurisée. L’éditeur ne conserve pas les numéros de carte.
              </li>
              <li>
                Le paiement est confirmé par Stripe. Seul le paiement confirmé
                par Stripe crédite les séances du compte élève.
              </li>
              <li>
                Une facture est mise à disposition dans l’espace paiements après
                le règlement.
              </li>
            </ul>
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
                manuelle par l’éditeur est nécessaire. Après validation, le
                solde est retiré au maximum disponible, sans dette, et
                l’excédent est abandonné.
              </li>
              <li>
                Les remboursements sont effectués sur le moyen de paiement
                d’origine, par Stripe.
              </li>
            </ul>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">Droit de rétractation</h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Conformément aux articles L221-18 et suivants du Code de la
              consommation, le consommateur dispose d’un délai de quatorze (14)
              jours à compter de la conclusion du contrat pour exercer son
              droit de rétractation, sans avoir à motiver sa décision ni à
              payer de pénalité.
            </p>
            <p className="text-waterloo dark:text-manatee mt-2">
              Pour exercer ce droit, le consommateur envoie une déclaration
              claire par e-mail à{' '}
              <a href="mailto:sikaschoolservice@gmail.com" className={linkClass}>
                sikaschoolservice@gmail.com
              </a>{' '}
              ou depuis la{' '}
              <Link href="/support" className={linkClass}>
                page support
              </Link>
              , en indiquant son identité et la commande concernée.
            </p>
            <p className="text-waterloo dark:text-manatee mt-2">
              En cas de rétractation, l’éditeur rembourse le montant payé dans
              les quatorze (14) jours suivant la réception de la demande, par
              le même moyen de paiement. Le remboursement des crédits suit la
              règle de plafonnement décrite à l’article « Crédits de séances et
              remboursement ». Ainsi :
            </p>
            <ul className="text-waterloo dark:text-manatee mt-3 list-disc space-y-2 pl-6">
              <li>
                si aucune séance du pack n’a été utilisée, le remboursement est
                intégral et la totalité des séances du pack est retirée ;
              </li>
              <li>
                si des séances ont déjà été utilisées avant la demande, les
                séances restantes sont retirées dans la limite du solde
                disponible ; les séances consommées ne sont pas reprises
                au-delà du solde restant et aucune dette n’est créée ;
              </li>
              <li>
                si le retrait dépasse le solde restant, la validation manuelle
                par l’éditeur s’applique, sans dette de séances.
              </li>
            </ul>
            <p className="text-waterloo dark:text-manatee mt-2">
              Le droit de rétractation ne porte pas atteinte aux autres droits
              prévus par la loi, notamment les garanties légales et le droit de
              rétractation applicable aux contrats à distance.
            </p>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">
              Abonnements et résiliation
            </h2>
            <ul className="text-waterloo dark:text-manatee mt-3 list-disc space-y-2 pl-6">
              <li>
                Un abonnement est renouvelé chaque mois jusqu’à sa résiliation.
                Le consommateur peut le résilier à tout moment depuis le
                portail de gestion de son espace paiements.
              </li>
              <li>
                Le remboursement intégral d’une facture d’abonnement résilie
                l’abonnement immédiatement. Un remboursement partiel ne résilie
                pas l’abonnement.
              </li>
              <li>
                Lors d’un remboursement intégral, les séances de la facture
                remboursée sont retirées du solde dans la limite des séances
                restantes. Les séances déjà consommées ne sont pas reprises
                au-delà du solde restant et aucune dette de séances n’est
                créée. Si le retrait dépasse le solde restant, une validation
                manuelle par l’éditeur est nécessaire ; le solde est retiré au
                maximum disponible et l’excédent est abandonné.
              </li>
              <li>
                La résiliation met fin aux renouvellements. Les séances encore
                disponibles restent utilisables selon les conditions de
                l’offre.
              </li>
            </ul>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">Garanties légales</h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Les offres vendues bénéficient de la garantie légale de
              conformité prévue aux articles L217-3 et suivants du Code de la
              consommation, ainsi que de la garantie contre les vices cachés
              prévue aux articles 1641 et suivants du Code civil. En cas de
              défaut de conformité, le consommateur peut choisir entre la
              réparation et le remplacement du service, ou obtenir une
              réduction du prix ou la résolution du contrat dans les cas prévus
              par la loi. Ces garanties s’appliquent sans frais et sans
              exclure les autres droits du consommateur.
            </p>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">
              Médiation de la consommation
            </h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Conformément aux articles L611-1 et suivants du Code de la
              consommation, le consommateur peut recourir gratuitement à un
              médiateur de la consommation pour résoudre un litige lié à une
              commande, après avoir tenté de le résoudre directement auprès de
              l’éditeur par e-mail ou depuis la page support. Les coordonnées
              du médiateur de la consommation compétent peuvent être obtenues
              auprès de l’éditeur à l’adresse{' '}
              <a href="mailto:sikaschoolservice@gmail.com" className={linkClass}>
                sikaschoolservice@gmail.com
              </a>
              .
            </p>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">
              Droit applicable et juridiction
            </h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Les présentes conditions sont soumises au droit français. En cas
              de litige, le consommateur peut saisir la juridiction de son
              domicile ou celle de l’éditeur. Le consommateur peut
              aussi recourir à la médiation de la consommation décrite
              ci-dessus ou à la plateforme européenne de règlement en ligne des
              litiges.
            </p>
          </article>

          <article>
            <h2 className="text-2xl font-semibold">Contact</h2>
            <p className="text-waterloo dark:text-manatee mt-2">
              Pour toute question sur une commande, un remboursement ou un
              abonnement, contacte l’éditeur depuis{' '}
              <Link href="/support" className={linkClass}>
                la page support
              </Link>{' '}
              ou par e-mail à{' '}
              <a href="mailto:sikaschoolservice@gmail.com" className={linkClass}>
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
