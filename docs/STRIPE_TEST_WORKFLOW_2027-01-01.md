# Recette du workflow Stripe — 1er janvier 2027

**Conclusion provisoire : la recette globale n'est pas validée.** Le paiement d'un pack et le cycle Billing fonctionnent dans le sandbox, mais six défauts sont reproduits. Le refus de carte et le 3D Secure dans Checkout, puis le règlement d'une séance par un parent, restent à terminer dans le navigateur.

## Cible et méthode

- Application : `https://localhost:3000`, base Supabase Docker sur `127.0.0.1:54321`, Mailpit local. Aucun accès à la base de production.
- Stripe : sandbox SikaSchool `acct_1TPH7c5SHhaSUru0`, clé test chargée par le processus sans affichage. API `2026-12-16.endive`, listener Docker existant.
- Huit comptes synthétiques locaux : élève, parent, enfant approuvé, élève tiers, tuteur, parent sans enfant approuvé, administrateur d'approbation et nouvel inscrit. Aucune identité de famille réelle.
- Les événements de paiement et de Billing sont émis par Stripe test et reçus par le webhook local. Les replays signalés ci-dessous reprennent un événement réel du sandbox, signé à nouveau localement.
- Le pack est réglé dans Checkout hébergé avec la carte fictive `4242`. Le cycle d'abonnement est créé par l'API Billing avec le catalogue et les métadonnées de l'application, puis avancé par une horloge Stripe. Il ne prouve pas l'achat d'un abonnement par un bouton de l'interface, ce bouton étant absent.
- Aucun paiement réel, modification de Vercel, migration ou changement de production pendant cette recette.

## Vérifications exécutées

**31 contrôles du workflow réussis**, **45 tests unitaires ciblés réussis sous Node 24.22.0**, plus les recettes PostgreSQL Docker et webhook HTTP local. Le détail des contrôles et les preuves locales sont dans `artifacts/stripe-e2e/workflow-report.json`, ignoré par Git.

| Parcours | Résultat observé | État |
| --- | --- | --- |
| Inscription élève | Formulaire public local, session ouverte, retour vers le pack initial, Checkout séance prêt, zéro crédit avant règlement. | Réussi |
| Connexion parent sur mobile | Choix d'une formule sans session → connexion → retour à l'offre. Vue de 375 px. | Réussi |
| Catalogue | Les 12 formules créent un Checkout avec prix en centimes, EUR, quantité, mode et élève attendus. | Réussi |
| Pack élève | 144 EUR payés en test → webhook officiel → exactement 8 crédits → historique et facture PDF HTTP 200. | Réussi |
| Retour après paiement | Page de retour élève, lien vers l'historique et facture visibles. Une fausse visite de la page succès ne crédite rien. | Réussi |
| Séance achetée par le parent | Checkout mobile de 30 EUR préparé : client Stripe du parent, attribution à l'enfant approuvé. Règlement encore attendu. | Partiel |
| Abandon | Retour étudiant sans crédit ; retour depuis le Checkout parent dans `/family/paiements/cancel`, puis dans les paiements famille. | Réussi |
| Autorisations | Achat refusé au visiteur, tuteur, parent sans enfant approuvé et origine tierce. Prix, devise et élève injectés par le client sont ignorés au profit du catalogue et du lien approuvé. | Réussi |
| Confidentialité famille | Parent approuvé : crédits et abonnement de l'enfant visibles. Élève tiers : aucun de ces paiements ni abonnement. | Réussi |
| Abonnement initial, via Billing API | Facture test de 79 EUR, événements officiels, exactement 4 crédits malgré les deux événements de succès d'une facture. | Réussi côté API |
| Renouvellement | Horloge Stripe : deuxième facture réglée, solde 4 → 8. | Réussi |
| Renouvellement refusé | Carte de test refusant le prélèvement : `past_due`, aucun crédit supplémentaire, solde 8. Historique et affichage incorrects, voir ci-dessous. | Partiel |
| Reprise de l'impayé | Moyen de paiement de test remplacé par API, facture réglée, abonnement de nouveau actif, solde 8 → 12. | Réussi |
| Idempotence | Quatre replays concurrents du véritable événement Stripe : HTTP 200, solde toujours 12. Rejeu du paiement du pack après remboursement : statut `REFUNDED` conservé, aucun crédit supplémentaire. | Réussi |
| Portail et résiliation | Portail réellement ouvert depuis l'application, résiliation confirmée dans son interface. À l'échéance simulée : Stripe `canceled`, projection locale terminée, aucun renouvellement ni crédit supplémentaire. L'indicateur local de résiliation planifiée reste incorrect. | Partiel |
| Remboursement partiel du pack | 5 EUR remboursés en test ; le paiement n'est pas classé à tort comme totalement remboursé. La règle de reprise partielle des crédits n'est pas validée. | Partiel |
| Remboursement total du pack | Stripe rembourse le reste ; statut local `REFUNDED`, mais les 8 crédits restent disponibles. | Échec métier |
| Remboursement d'abonnement | Stripe confirme le remboursement ; webhook HTTP 200, mais paiement local toujours `PAID`, sans référence PaymentIntent. | Échec |
| Refus de carte et 3D Secure dans Checkout | Formulaire ouvert en environnement de test ; saisie automatisée bloquée par perte de focus dans l'iframe sécurisée. | En attente manuelle |

La recette PostgreSQL existante vérifie également 12 replays concurrents, deux types d'événements pour une seule facture, des achats concurrents distincts, un rollback forcé suivi d'une reprise, le blocage des paiements historiques non réconciliés et le refus d'une quantité négative. La recette HTTP locale vérifie signature invalide, impayé, quatre replays, écritures atomiques et échec sûr.

## Défauts reproduits dans SK-001

| Défaut | Preuve et conséquence |
| --- | --- |
| Crédits conservés après remboursement total du pack | Après remboursement intégral, le paiement est `REFUNDED` et le solde reste à 8 séances. La contrepassation atomique/idempotente et la politique sur les crédits déjà consommés restent à définir et implémenter. |
| Remboursement d'abonnement non projeté | Sur l'API actuelle, la facture expose ses paiements via Invoice Payments. Le handler lit l'ancien `invoice.payment_intent`, stocke une référence nulle, puis ne retrouve aucun paiement lors de `charge.refunded`. Le webhook répond pourtant 200. |
| Facture refusée absente de l'historique | `invoice.payment_failed` ne fait qu'une mise à jour des lignes existantes. La nouvelle facture de renouvellement refusée n'a pas encore de ligne locale et reste absente jusqu'à son règlement. |
| Impayé affiché actif | Un abonnement Stripe/local `past_due` affiche « Abonnement actif » dans l'espace paiements. |
| Résiliation planifiée masquée | Le portail programme ici `cancel_at` à la fin de période, avec `cancel_at_period_end=false`. La projection ignore `cancel_at` et n'indique pas la résiliation prévue, même si Stripe l'exécute correctement à l'échéance. |
| Aucun point d'entrée d'achat d'abonnement | Le catalogue et l'API proposent les abonnements, mais aucun bouton utilisateur ne permet de les souscrire dans le parcours public ou l'espace paiements. |

Sources concernées : `lib/stripe-webhook.ts`, `app/student/paiements/page.tsx`, `components/Pricing`, `components/Packs`, `components/BookOnline` et leur catalogue partagé. Ce rapport constitue une preuve pour la [roadmap unique](roadmap.md#sk-001), sans clôturer SK-001.

## Limites et reprise

Le navigateur automatisé Playwright charge le résumé du Checkout mais pas ses champs de paiement. Le navigateur intégré affiche ces champs ; ses commandes de saisie perdent cependant le focus. Aucun contournement de CAPTCHA, de certificat ou de contrôle Stripe n'a été appliqué. Le paiement du pack assisté par le propriétaire est confirmé indépendamment par l'API Stripe et par le ledger local.

Le Checkout parent de recette reste ouvert pour vérifier une carte refusée, une authentification 3DS et l'attribution de la séance payée. Les fixtures locales sont conservées temporairement pour cette étape. Leur manifeste technique, sans mot de passe ni clé, est dans `artifacts/stripe-e2e/fixture-manifest.json` ; leur nettoyage doit suivre la fin ou l'abandon de cette recette. Les paiements et remboursements fictifs restent dans l'historique du sandbox.

Les moyens de paiement différés n'ont pas fait l'objet d'un parcours bancaire hébergé complet ; leurs gardes sont couvertes par les tests de handlers et événements synthétiques. Les promotions, litiges/fraude, fiscalité et conditions commerciales ne sont pas validés par cette recette. Aucune taxe automatique n'a été activée.

## Vérification du parcours d'abonnement — 2 janvier 2027

- Points d'entrée vérifiés dans le code : `SubscriptionOffers` est rendu dans `/packs` et dans l'espace paiements (`/student/paiements`, réexporté pour `/family/paiements`) lorsque l'overview ne renvoie aucun abonnement actif. Chaque carte appelle `/api/student/payments/checkout` via `usePlanCheckout`.
- Contrôle automatisé sans paiement réel : `node --test scripts/checkout-return.test.mjs` donne **9 tests réussis, 0 échec**. Quatre tests ajoutés couvrent élève et parent : session `mode: 'subscription'`, prix `7900` centimes/mois pour `sub_college`, métadonnées `plan_kind=SUBSCRIPTION`, `sessions_count=4` et élève effectif, URLs de retour et d'annulation dans le bon espace ; puis refus `409` si l'élève effectif a déjà un abonnement actif, sans création de session Stripe. Le test utilise un Stripe simulé ; aucun appel réseau Stripe n'est fait.
- Garde ajoutée dans `app/api/student/payments/checkout/route.ts` : pour un plan `SUBSCRIPTION`, l'API interroge les abonnements de l'élève effectif dans les statuts `active`, `trialing`, `past_due`, `unpaid`, `incomplete` et `paused` et répond `409` si un abonnement existe ; `usePlanCheckout` affiche le message. Limite : vérification avant création, sans contrainte atomique contre deux requêtes simultanées.
- Retour de connexion corrigé le 2 janvier 2027 : `SubscriptionOffers` transmet le chemin de la page (`getCheckoutReturnPath`), et `getPublicOfferReturnPath` accepte `/student/paiements` et `/family/paiements` puis renvoie l'espace correspondant au rôle. `node --test scripts/payments-catalog.test.mjs` donne **16 tests réussis, 0 échec**, dont le retour paiements après connexion.
- Affichage des remboursements ajouté le 2 janvier 2027 : `PARTIALLY_REFUNDED` est libellé « Partiellement remboursé » dans `lib/status-labels.ts` ; l'API overview renvoie `refunded_amount_cents` et l'historique des paiements affiche « Remboursé : … ». Les tests `status-labels`, `payments-catalog` et `payments-overview.test.mjs` passent.
- Constat restant à qualifier avant de clôturer SK-001 : `charge.refunded` ne change pas le statut de l'abonnement.

## Règle de remboursement des crédits — décision du 2 janvier 2027

**Option retenue : B + garde-fou C.** Le remboursement reste calculé au prorata du montant remboursé cumulé, mais le retrait des crédits est plafonné au solde restant et ne crée jamais de dette. Si le retrait dépasse le solde restant, une validation manuelle explicite est obligatoire.

### Règle appliquée

- `apply_stripe_refund` calcule les séances à retirer au prorata du montant remboursé cumulé, arrondi au nombre entier inférieur (`floor`). Un remboursement partiel cumulé augmente la révocation ; un remboursement total retire jusqu'à toutes les séances achetées.
- Le retrait est plafonné au solde disponible du niveau : `student_credits.remaining_sessions` ne devient jamais négatif et les achats suivants ne compensent aucune dette.
- Si le nombre de séances à retirer dépasse le solde restant, le RPC refuse sans validation (`Refund exceeds remaining credits; manual approval required`). Un responsable peut valider explicitement l'appel avec `p_manual_approval = true` : le solde est retiré au maximum disponible, l'excédent est abandonné, sans dette.
- Le webhook appelle le RPC sans validation. Un remboursement hors plafond échoue donc en HTTP 500 et Stripe réessaie jusqu'à la validation manuelle ; une fois validé, les replays sont idempotents.
- `payments.refunded_sessions` reste la cible cumulative correspondant au montant remboursé ; `student_credits.total_refunded` et le ledger ne comptent que les séances effectivement retirées. `charge.refunded` ne modifie toujours pas l'abonnement Stripe.

Exemple de référence : pack de 8 séances payé 144,00 €, 5 séances consommées, 3 restantes. Un remboursement de 72,00 € correspond à 4 séances. Sans validation, le RPC refuse. Avec validation, il retire 3 séances : solde 0, aucune dette, et un prochain pack de 5 séances donne bien 5 séances utilisables. Un remboursement limité à 54,00 € (3 séances) passe sans validation.

Implémentation : migration `supabase/migrations/20270102120000_cap_stripe_refund_without_debt.sql` ; tests PostgreSQL dans `scripts/stripe-credits.integration.mjs` (remboursement dans le solde, plafonnement avec validation, refus sans validation, replay et absence de dette) et scénario webhook local dans `scripts/stripe-webhook.integration.mjs` (refus HTTP 500, validation manuelle, replay HTTP 200). Résultat local du 2 janvier 2027 : 12 scénarios PostgreSQL et 5 scénarios webhook réussis, 0 échec.

### Options examinées pour la décision

| Option | Effet sur les crédits | Crédits consommés / solde insuffisant | Statut |
| --- | --- | --- | --- |
| **A — Dette de séances** | Retrait proportionnel cumulé ; le solde peut devenir négatif ; les achats suivants compensent. | Les séances consommées sont reprises en dette ; aucune validation manuelle. | Écartée : retire le comportement de dette du RPC. |
| **B — Plafond au solde disponible** | Retrait limité au solde restant ; le solde ne devient jamais négatif. | Les séances déjà consommées ne sont pas reprises ; un remboursement supérieur à la valeur restante est refusé ou validé à la main. | **Retenue, avec le garde-fou C.** |
| **C — Remboursement des seules séances non consommées** | Seules les séances non utilisées sont retirées ; le remboursement est validé par rapport à leur valeur. | Si le montant demandé dépasse la valeur des séances restantes, le remboursement automatique est bloqué et passe en validation manuelle. | **Garde-fou retenu avec B** : validation explicite au-delà du solde. |
| **D — Validation manuelle des cas consommateurs** | Le remboursement est enregistré, mais la révocation des crédits consommés reste en attente de décision administrative. | Aucune dette automatique ; un responsable choisit. | Non retenue comme règle générale ; la validation manuelle de B/C couvre le cas hors plafond. |

### Validation manuelle d'un remboursement hors plafond — 2 janvier 2027

Le webhook automatique ne pose jamais de validation manuelle : un remboursement qui dépasse le solde restant échoue en HTTP 500 et Stripe réessaie. Un responsable (rôle `ADMIN` actif) peut valider ce remboursement depuis l'administration (`/tutor/administration`, onglet Paiements, section « Remboursement hors plafond ») ou avec la route `POST /api/admin/payments/refund-approval`.

Procédure :

1. Ouvrir dans le tableau de bord Stripe l'événement `charge.refunded` en échec (ou le lire avec `GET /v1/events/:id`), vérifier le paiement et le remboursement, puis copier l'identifiant `evt_...`.
2. Se connecter avec un compte `ADMIN`, saisir cet identifiant dans l'onglet Paiements et confirmer. Une session `ADMIN` du même site peut aussi appeler la route : `fetch('/api/admin/payments/refund-approval', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ eventId: 'evt_...' }) })`.
3. La route vérifie la session `ADMIN` active, l'origine du site, le format de l'identifiant, l'environnement Stripe et le type d'événement. Elle relit l'événement directement chez Stripe : le corps de la requête ne contient qu'un identifiant `evt_...`, jamais un paiement ou un montant. Elle appelle ensuite `apply_stripe_refund` avec `p_manual_approval = true` via `service_role` : retrait plafonné au solde restant, aucune dette. Réponse 200 : `paymentId`, `applied`, `revokedSessions`.
4. Le prochain essai Stripe du webhook retrouve un paiement déjà projeté (`refunded_sessions` à jour) : il ne retire plus rien et répond 200 (idempotent). Les événements en échec restent visibles dans le tableau de bord Stripe.

Limites : la route exige une session `ADMIN` et ne remplace pas la décision métier (montant remboursé, séances consommées). Test unitaire : `scripts/refund-approval.test.mjs` (accès non admin refusé, origine refusée, identifiant invalide, type/environnement refusés, succès avec `p_manual_approval = true`, erreurs 404/409/500 sans fuite de détail).

### Résiliation d'abonnement par remboursement — décision du 2 janvier 2027

- Le remboursement intégral d'une facture d'abonnement résilie l'abonnement. Un remboursement partiel ne résilie rien.
- Moment retenu : **résiliation immédiate**, après la projection réussie du remboursement dans `processStripeRefund` (`lib/stripe-webhook.ts`). Un remboursement au-delà du solde sans validation échoue avant la résiliation ; la validation manuelle (`/api/admin/payments/refund-approval`) projette le remboursement puis résilie.
- `stripe.subscriptions.cancel` est appelé avec l'abonnement local (`payments.stripe_subscription_id`, sinon relu sur la facture Stripe). La projection locale `subscriptions` est mise à `canceled`, puis l'événement officiel `customer.subscription.deleted` la confirme.
- Un rejeu sur un abonnement déjà résilié est idempotent. Un échec de résiliation rejette l'événement pour que Stripe réessaie.
- Effet sur les séances du mois : le remboursement intégral retire toutes les séances de la facture plafonnées au solde (règle B + C).

### Points encore ouverts

1. **Abonnement** : effet des séances déjà consommées lors d'un remboursement de facture d'abonnement : règle B + C appliquée, validation juridique à confirmer.
2. **Suivi des événements Stripe en échec** : le tableau de bord Stripe reste la source ; aucun stockage local ni alerte n'est ajouté. La validation manuelle est décrite ci-dessous.
3. **Information et preuve** : le libellé `PARTIALLY_REFUNDED` et les montants remboursés sont ajoutés dans l'espace paiements ; restent la facture/avoir et les mentions CGV à valider.
4. **Parcours d'achat** : le second abonnement est refusé par la garde `409` testée et le retour de connexion depuis l'espace paiements est corrigé ; reste à décider si un changement de formule doit être permis plus tard.
5. **Déploiement** : la migration locale n'est pas appliquée en production ; recette sandbox/production à effectuer avant mise en service.


## Reprise locale et sandbox — 2 janvier 2027

- Règle métier reconfirmée : plafond au solde restant, aucune dette, validation admin si la reprise proportionnelle excède ce solde. L’ancienne option de dette est abandonnée.
- Cartes d’abonnement corrigées dans `components/Pricing/PlanCard.tsx` : type mensuel, prix par mois et quatre séances par mois, FR/EN. Quatre nouveaux tests rendent réellement les cartes React pour les douze formules et protègent aussi les packs/séances ; capture mobile de l’espace famille inspectée.
- Validation Node 24.22.0 : **81 tests ciblés réussis**, lint ciblé sur le composant et son test, TypeScript sans erreur. **12 scénarios PostgreSQL locaux** et **5 scénarios HTTP du webhook signé** réussis, dont contrepassations cumulées, refus hors plafond, approbation manuelle, replay et abonnement. Ces scénarios HTTP utilisent des événements synthétiques, sans appel Stripe live.
- Paiement parent historique confirmé indépendamment dans Stripe sandbox : Checkout `cs_test_[identifiant masque]`, séance Lycée 30 EUR, `complete/paid`, PaymentIntent `succeeded`, bon enfant dans les métadonnées ; overview local du parent : paiement PAID et une séance Lycée. Carte fictive terminant par 4242, aucune authentification 3DS : ce résultat ne valide pas les cas refus/3DS.
- Limites actuelles : PostgreSQL Docker est retombé en récupération après un redémarrage limité à son conteneur ; création d’une nouvelle fixture interrompue. Brave ne fournit pas son état accessible et l’ouverture du Checkout dans le navigateur intégré expire. Un nouveau Checkout carte sandbox de 30 EUR a été créé via API en reprenant les métadonnées de la séance parent ; il reste un test distinct du clic applicatif. Refus de carte, 3DS et achat d’abonnement hébergé **non validés** à ce stade.
- Aucune migration, configuration ou transaction en production ; aucun commit/push pendant cette reprise. Les preuves synthétiques restent sous `artifacts/stripe-e2e/`, ignorées par Git.
