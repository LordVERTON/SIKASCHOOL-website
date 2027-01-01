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

État vérifié le 1er janvier 2027 : le compte live `acct_1TPH7N5qjnKGayrV` est activé. Stripe renvoie `charges_enabled=true`, `payouts_enabled=true` et `details_submitted=true`, sans exigence actuellement due ni vérification en attente. L'accès live du connecteur est enregistré ; aucune donnée d'identité ou bancaire n'est conservée dans ce guide.

La ressource officielle Vercel `stripe-live-sikaschool` importe ce compte existant et fournit une clé gérée. `STRIPE_SECRET_KEY` est une variable sensible de **Production uniquement** ; aucune clé live n'est copiée localement ou dans Preview/Development. Les droits d'administration de l'intégration sur les clés, secrets et ressources de provisionnement du compte ont été explicitement autorisés par le propriétaire ; ils sont distincts de la portée des variables du projet. Les rotations passent par les paramètres de la ressource Vercel, sans partager les secrets dans le chat ou Git.

Le code utilise Customers et Checkout en écriture, Billing Portal en écriture, Invoices et Subscriptions en lecture. Pour une future clé restreinte gérée manuellement, limiter les droits à ces opérations ; la clé d'exécution n'a pas besoin de permissions de configuration ou de versement. Les variables de clé publiable provisionnées par l'intégration ne sont pas nécessaires au flux Checkout hébergé actuel.

Destination webhook : `https://sikaschool.com/api/webhooks/stripe`, événements snapshot alignés sur l’API ci-dessus :

- `checkout.session.completed`, `checkout.session.async_payment_succeeded`
- `invoice.paid`, `invoice.payment_succeeded`, `invoice.payment_failed`
- `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`
- `charge.refunded`

La destination live `we_1Ut5iD5qjnKGayrVCI3Q7xPz` est activée avec exactement ces neuf événements et la version API `2026-12-16.endive`. Son secret dédié est enregistré dans `STRIPE_WEBHOOK_SECRET`, variable sensible de Production uniquement. Le portail live `bpc_1Ut5iI5qjnKGayrVkPcBJpwQ` est actif et référencé par `STRIPE_PORTAL_CONFIGURATION_ID` ; `STRIPE_MODE=live` est explicite. Le déploiement Production `dpl_EP7pbcxbsUezGxzDosYZyNXZxgQ6` est READY et sert `sikaschool.com` après raccordement des variables. Toute rotation ou modification des variables exige un nouveau déploiement. Ne jamais faire pointer un webhook de test vers la base de production.

## Preuves et limites

Le sandbox `acct_1TPH7c5SHhaSUru0` a été contrôlé le 1er janvier 2027 : portail créé, trois Checkout test (pack, séance, abonnement) préparés via l’API locale avec montants et métadonnées vérifiés, aucun crédit avant paiement, puis sessions expirées et compte de recette nettoyé. Un événement officiel de test Stripe a été reçu avec HTTP 200 via le listener. La recette HTTP signée synthétique vérifie également les signatures invalides, l’impayé, quatre replays et l’atomicité réelle Supabase. Rapports sans clés dans `artifacts/stripe-setup/`, ignorés par Git.

Après activation live : **40 tests locaux ciblés réussis** (`stripe-environment`, `stripe-webhook`, `payments-catalog`), sans appel de paiement externe. **13 contrôles HTTP réussis** sur la production et le Preview public : accueil/FAQ 200, webhook sans signature ou avec signature invalide 400, Checkout/portail sans origine ou d'origine tierce 403, même origine sans session 401, administration anonyme 403, Preview public 200 et Checkout Preview désactivé 503. Le portail live expose les factures, la mise à jour du moyen de paiement et la résiliation en fin de période, sans changement de formule. Les métadonnées Vercel confirment les portées isolées ; les valeurs des clés ne sont pas relues.

Ces contrôles établissent la configuration et les refus d'accès. Aucun Checkout live authentifié, paiement réel, événement financier live signé ou renouvellement live n'a été exécuté ; ils ne constituent donc pas une recette transactionnelle live de bout en bout. La réception positive signée et les écritures de crédits restent démontrées en local/sandbox, pas par un événement financier de production.

Une [recette étendue du workflow en sandbox](STRIPE_TEST_WORKFLOW_2027-01-01.md) a ensuite reproduit l'achat d'un pack, les factures et crédits, le cycle d'abonnement, le refus/retry d'un renouvellement et la résiliation depuis le portail. Elle révèle six défauts, notamment les crédits conservés après remboursement, les références de paiement manquantes sur les factures d'abonnement et des états d'abonnement mal affichés. La validation globale reste refusée ; le refus de carte/3DS et le règlement de la séance parent restent à terminer manuellement. Aucun paiement réel n'est impliqué.

Le webhook est obligatoire et reste la source de vérité des crédits. Le retour navigateur ne crédite aucun achat. La RPC atomique est appliquée localement et en production ; aucun changement de schéma n’est nécessaire pour ce lot.

**SK-001 reste ouvert** : la configuration live est raccordée, mais la recette complète succès/refus/renouvellement/résiliation, la contrepassation des crédits remboursés, les litiges et signaux de fraude, les conditions commerciales et la fiscalité restent à valider. Aucune taxe automatique n’est activée sans vérification des obligations et inscriptions applicables. Aucun paiement réel n’est réalisé pour tester l’intégration.
