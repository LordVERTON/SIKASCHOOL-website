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

## Options de règle à décider — crédits après remboursement

**Aucune option n'est choisie ici.** Cette section prépare la décision métier demandée pour SK-001. Les tests PostgreSQL de `scripts/stripe-credits.integration.mjs` n'ont pas été relancés dans cette vérification ; le code de migration et ces tests décrivent le comportement actuel.

### Comportement actuellement écrit dans le code

- `apply_stripe_refund` calcule les séances à retirer au prorata du montant remboursé cumulé, arrondi au nombre entier inférieur (`floor`). Un remboursement partiel cumulé augmente la révocation ; un remboursement total retire toutes les séances achetées.
- Le RPC accepte un solde insuffisant et rend `student_credits.remaining_sessions` négatif : les séances déjà consommées deviennent une dette, puis les achats suivants compensent ce solde négatif. Les tests PostgreSQL existants vérifient ce cas (`-1|20|13`).
- Le remboursement est idempotent par événement/charge et exige un ledger d'achat rapproché. `charge.refunded` ne modifie pas l'abonnement Stripe et ne l'annule pas.
- La consommation réelle d'un crédit à la réservation n'a pas été trouvée dans `app/` ou `lib/` pendant cette vérification ; les tests simulent un solde réduit. L'effet d'un solde négatif sur une réservation reste donc à vérifier avant de retenir l'option dette.

### Options proposées

| Option | Effet sur les crédits | Crédits consommés / solde insuffisant | Points à valider et risques |
| --- | --- | --- | --- |
| **A — Dette de séances (comportement actuel)** | Retrait proportionnel cumulé ; le solde peut devenir négatif ; les achats suivants compensent. | Les séances consommées sont reprises en dette ; aucune validation manuelle. | Simple et sans perte de recette ; nécessite d'afficher la dette, de définir l'accès aux réservations avec solde négatif et d'expliquer la règle dans les CGV. |
| **B — Plafond au solde disponible** | Retrait limité au solde restant ; le solde ne devient jamais négatif. | Les séances déjà consommées ne sont pas reprises ; un remboursement supérieur à la valeur des séances restantes doit être refusé, réduit ou validé à la main. | Évite la dette et les blocages ; peut laisser un remboursement Stripe sans contrepartie complète et demande une règle de calcul côté administration. |
| **C — Remboursement des seules séances non consommées** | Seules les séances non utilisées sont retirées ; le remboursement est validé par rapport à leur valeur. | Si le montant demandé dépasse la valeur des séances restantes, le remboursement automatique est bloqué et passe en validation manuelle. | Protège le service déjà rendu ; demande un suivi fiable de la consommation (non identifié aujourd'hui) et ajoute une étape manuelle. |
| **D — Validation manuelle des cas consommateurs** | Le remboursement partiel/total est enregistré, mais la révocation des crédits consommés reste en attente de décision administrative. | Aucune dette automatique ; un responsable choisit entre dette, abandon ou remboursement complémentaire. | Maîtrise les cas sensibles ; charge opérationnelle et risque de délai ou d'incohérence si le traitement n'est pas suivi. |

### Points à trancher avant modification du code

1. **Crédits consommés** : remboursables avec dette (A), non repris (B/C), ou décision manuelle (D).
2. **Solde négatif** : autorisé avec affichage et règle de réservation, ou interdit avec plafond/validation.
3. **Remboursement partiel** : conserver l'arrondi cumulatif inférieur actuel ou définir une autre règle ; préciser le traitement des petits montants.
4. **Abonnement** : après remboursement d'une facture, choisir entre maintien de l'abonnement (code actuel), résiliation à la fin de la période ou résiliation immédiate, et préciser l'effet sur les séances du mois.
5. **Information et preuve** : le libellé `PARTIALLY_REFUNDED` et les montants remboursés sont ajoutés dans l'espace paiements ; restent la facture/avoir et les mentions CGV à valider.
6. **Parcours d'achat** : le second abonnement est refusé par la garde `409` testée et le retour de connexion depuis l'espace paiements est corrigé ; reste à décider si un changement de formule doit être permis plus tard.

Après décision, adapter le RPC `apply_stripe_refund`, le webhook et les tests PostgreSQL/webhook concernés ; ne pas modifier la règle actuelle par défaut avant cette validation.
