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
