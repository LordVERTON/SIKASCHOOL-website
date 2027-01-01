# Configuration Stripe SikaSchool

L’application utilise Stripe Checkout hébergé pour les packs, séances et abonnements fixes en EUR. Le catalogue partagé `lib/payments-catalog.ts` fournit les prix affichés et les `price_data` du serveur. Aucun tarif n’est modifié par ce lot.

## Environnements

| Cible | Mode et configuration |
| --- | --- |
| Local Docker | `STRIPE_MODE=test`, clé du sandbox, secret du listener local, configuration de portail de test |
| Vercel Development | Mêmes réglages Stripe test que le poste local |
| Vercel Preview | Site public uniquement : aucune variable Stripe, aucune API de paiement accessible |
| Vercel Production | `STRIPE_MODE=live`, clé serveur live, secret du webhook live, portail live distinct |

Le client serveur refuse une clé incompatible avec son mode, Stripe test dans Vercel Production et Stripe live avec une URL d’application ou une base locale. Le webhook vérifie la signature sur le corps brut puis refuse un événement dont `livemode` ne correspond pas au serveur, avant toute écriture métier.

Versions : SDK Node Stripe **23.4.0**, API snapshot **2026-12-16.endive**, Stripe CLI Docker **1.57.0**. Lors d’une mise à jour SDK, aligner la version API du client et du webhook hébergé et rejouer les tests.

## Développement local

Dans `.env.local` uniquement, conserver les clés du sandbox et renseigner :

```dotenv
STRIPE_MODE=test
STRIPE_SECRET_KEY=replace-with-test-server-key
STRIPE_WEBHOOK_SECRET=replace-with-local-listener-signing-secret
STRIPE_PORTAL_CONFIGURATION_ID=replace-with-test-portal-id
```

La clé publique Stripe.js n’est pas nécessaire au flux Checkout hébergé, qui redirige vers l’URL renvoyée par le serveur. Ne jamais placer la clé serveur dans une variable `NEXT_PUBLIC_`.

```bash
npm run stripe:listen
npm run stripe:status
npm run stripe:stop
```

Le wrapper refuse les clés live et les URL non locales, obtient le secret de signature sans l’afficher, met à jour `.env.local` et démarre le listener Docker. Son nom de périphérique est stable. Le conteneur ne reçoit que la clé Stripe de test. L’option de certificat concerne exclusivement le serveur Next.js local auto-signé, joint par `host.docker.internal:3000` ; aucun tunnel public n’est créé. Relancer Next.js si nécessaire après changement du secret.

Le portail utilise explicitement `STRIPE_PORTAL_CONFIGURATION_ID`, avec historique de factures, mise à jour du moyen de paiement et résiliation à la fin de période, sans changement de formule. Les retours restent dans l’espace élève ou famille du payeur. Les références `cus_demo_*` du seed sont remplacées idempotemment en test et refusées en live. Une association client non enregistrée en base fait échouer la préparation du paiement.

## Production

La connexion Stripe doit donner accès au **compte live SikaSchool** ; l’accès au seul sandbox ne suffit pas. Vérifier l’activation du compte et les éventuelles exigences Stripe avant d’annoncer un go-live.

État constaté dans Brave le 1er janvier 2027 : le compte live `acct_1TPH7N5qjnKGayrV` est encore en onboarding. France et le type « Particulier / Entrepreneur individuel / Micro-entrepreneur / Auto-entrepreneur » ont été confirmés par le propriétaire. L'étape suivante demande l'identité et les coordonnées personnelles du représentant ; le propriétaire les complète directement dans Stripe, ainsi que les étapes bancaires et de sécurité. Aucune activation, clé live ou destination live n'est prétendue validée à ce stade.

Créer une clé serveur avec les seules permissions nécessaires, la stocker comme variable sensible `STRIPE_SECRET_KEY` de **Production uniquement** dans Vercel et ne jamais la partager dans le chat. Le code utilise Customers et Checkout en écriture, Billing Portal en écriture, Invoices et Subscriptions en lecture. La configuration des webhooks et portails peut être faite séparément par l’opérateur ; la clé d’exécution n’a pas besoin de permissions de configuration ou de versement.

Destination webhook : `https://sikaschool.com/api/webhooks/stripe`, événements snapshot alignés sur l’API ci-dessus :

- `checkout.session.completed`, `checkout.session.async_payment_succeeded`
- `invoice.paid`, `invoice.payment_succeeded`, `invoice.payment_failed`
- `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
- `charge.refunded`

Stocker son secret dédié dans `STRIPE_WEBHOOK_SECRET` de Production. Configurer un portail live distinct et son identifiant dans `STRIPE_PORTAL_CONFIGURATION_ID`. Redéployer pour rendre les variables effectives. Ne jamais faire pointer un webhook de test vers la base de production.

## Preuves et limites

Le sandbox `acct_1TPH7c5SHhaSUru0` a été contrôlé le 1er janvier 2027 : portail créé, trois Checkout test (pack, séance, abonnement) préparés via l’API locale avec montants et métadonnées vérifiés, aucun crédit avant paiement, puis sessions expirées et compte de recette nettoyé. Un événement officiel de test Stripe a été reçu avec HTTP 200 via le listener. La recette HTTP signée synthétique vérifie également les signatures invalides, l’impayé, quatre replays et l’atomicité réelle Supabase. Rapports sans clés dans `artifacts/stripe-setup/`, ignorés par Git.

Le webhook est obligatoire et reste la source de vérité des crédits. Le retour navigateur ne crédite aucun achat. La RPC atomique est appliquée localement et en production ; aucun changement de schéma n’est nécessaire pour ce lot.

**SK-001 reste ouvert** : configuration live à confirmer tant que le compte et ses secrets ne sont pas accessibles, recette complète succès/refus/renouvellement/résiliation, contrepassation des crédits remboursés, litiges et signaux de fraude, conditions commerciales et fiscalité restent à valider. Aucune taxe automatique n’est activée sans vérification des obligations et inscriptions applicables. Aucun paiement réel n’est réalisé pour tester l’intégration.
