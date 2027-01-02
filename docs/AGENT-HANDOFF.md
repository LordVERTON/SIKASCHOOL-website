# Passation — chat capitaine Sika School

**Passation écrite le 2 janvier 2027 (UTC).** Ce document transmet le contexte
du chat capitaine de SIKASCHOOL-website (`sikaschool.com`) : file de tickets,
travaux des chats spécialisés et état réel vérifié. Les tickets et leurs
preuves détaillées restent dans [la roadmap](roadmap.md).

## Rôle du chat capitaine

- Un chat capitaine par projet : il garde le contexte, tient la file de
  tickets et lance à la demande des sous-agents spécialisés (frontend,
  backend/DB, sécurité, tests/revue). Aucun sous-agent n'a été créé à ce jour.
- Avant d'agir : lire [AGENTS.md](../AGENTS.md),
  [CONTRIBUTING.md](CONTRIBUTING.md), [PROJECT.md](../.agents/agent-toolkit/PROJECT.md)
  et [la roadmap](roadmap.md).
- Commit, push, déploiement, migration, paiement ou écriture distante exigent
  une demande explicite. Ne jamais écrire de secret, de donnée élève ni de
  numéro de sécurité sociale.
- Ne pas toucher à la branche `wip/explicit-tutor-roles` (commit `39cf938`,
  migration `20270102130000_explicit_tutor_roles.sql` non appliquée) : ce sujet
  attend une décision de Dan.

## État réel du dépôt (vérifié le 2 janvier 2027 vers 13:23 UTC)

- `main` : `3aa14e4` (`chore(toolkit): upgrade agent workflows to 1.2.0`),
  identique à `origin/main`. Arbre de travail propre, aucun stash.
- Autres branches locales : `docs/consolidation-six-files` (`7c3f010`),
  `feat(UX/UI)` (`8e7bf00`), `test-ui` (`522129b`),
  `wip/explicit-tutor-roles` (`39cf938`).
- Migrations : **26 fichiers sur `main`, 26 appliquées en local et en
  production**. `npm run supabase:check-parity` du 2 janvier à 03:57 UTC :
  0 différence de schéma applicatif. La 27e migration
  `20270102130000_explicit_tutor_roles.sql` n'existe que sur
  `wip/explicit-tutor-roles` (commit `39cf938`) et n'est appliquée ni en local
  ni en production. La roadmap parle encore de 27 fichiers locaux : écart de
  documentation à corriger quand la branche sera tranchée.
- Production : dernier déploiement Vercel vérifié par API =
  `3aa14e4` (`dpl_GP3rBjjR26TJ7ZfCoTspiVaZ7CLL`), READY, PROMOTED, créé le
  2 janvier à 12:41 UTC. Lecture directe de `https://sikaschool.com` le
  2 janvier vers 13:23 UTC : CSP en Report-Only, HSTS `max-age=31536000` sans
  `includeSubDomains` ni `preload`, `Server: Vercel`.
- Non prouvé à ce jour : recette Stripe sandbox/live complète, recette avec
  lecteur d'écran réel, restauration DB, validations juridiques et commerciales.

## Apports des chats spécialisés

### Sika · DB & migrations (cloud:7824d22d…)

- **Tickets :** TECH-010, TECH-006 (accès DB).
- **Migrations :** `20270102120000_cap_stripe_refund_without_debt.sql`
  (commit `06f5ed5`) appliquée en production le 2 janvier à 02:31 UTC
  (`artifacts/stripe-refund-deploy-20270102/after-migration.json` : RPC
  `apply_stripe_refund` à 4 arguments, `service_role` seule, 0 solde négatif).
  Rapports de parité actualisés dans `78a45b6` puis `a10c186`.
- **État :** local, testé (12 scénarios PostgreSQL et 5 scénarios webhook
  rapportés le 2 janvier), commité sur `main`, poussé sur `origin/main`,
  déployé (migration déjà en production ; code dans la livraison `3aa14e4`).
- **Prochaine action :** relancer `npm run supabase:check-parity` après toute
  migration ou décision sur `20270102130000`.
- **Décision ou incertitude :** appliquer ou non `20270102130000` (change des
  rôles et révoque des sessions). La comparaison complète du schéma date du
  2 janvier 03:57 UTC ; aucune nouvelle comparaison depuis.

### Sika · Auth & sécurité (cloud:2cbca32a…)

- **Tickets :** TECH-007 (en-têtes), TECH-006/TM-11 (origine), TECH-015,
  TM-07 ; rôles explicites en attente.
- **CSP et HSTS :** commit `3913ef3` (CSP Report-Only, HSTS un an, tests
  `scripts/security-headers.test.mjs`, `SECURITY.md`). Recette navigateur
  locale sans violation (`artifacts/security-headers-verify.json`, 2 janvier
  03:09 UTC). Commit, push et déploiement vérifiés ; en-têtes confirmés en
  direct sur le site en production.
- **Origine et sessions :** garde d'origine commun sur les mutations à cookie
  (`7708cf8`, 1er janvier) et révocation des sessions (to be continued dans la
  roadmap, TECH-006/TM-07).
- **Rôles explicites :** `39cf938` existe seulement sur
  `wip/explicit-tutor-roles` ; la migration `20270102130000` n'est appliquée
  nulle part.
- **Reste ouvert :** passer la CSP en mode imposant après observation des
  violations ; activer `includeSubDomains` et `preload` pour HSTS après
  vérification des sous-domaines ; décision et application éventuelle des rôles
  explicites ; `jwt_expiry` Supabase hébergé (403 sur le jeton CLI actuel).
- **Incertitude :** aucune collecte de violations CSP en production ; pas de
  recette des rôles explicites puisqu'ils ne sont pas déployés.

### Sika · Paiements Stripe (cloud:f1e22e28…)

- **Tickets :** SK-001, TECH-002, UX-002 (validation commerciale).
- **Remboursement des crédits :** règle validée par Dan = retrait
  proportionnel cumulé, plafonné au solde disponible, sans dette, validation
  admin si le retrait dépasse le solde (`06f5ed5`, migration
  `20270102120000` en production, route `POST /api/admin/payments/refund-approval`).
  Le remboursement intégral d'une facture d'abonnement résilie immédiatement
  l'abonnement (`132fb4c`).
- **Autres lots :** `89014d2` (six défauts historiques, affichage
  remboursements, `past_due`, `cancel_at`, bouton d'abonnement) ; `b6a3bd2`
  (libellé « Abonnement mensuel » dans `PlanCard`).
- **CGV :** `54a92b5`, `5a30284` (éditeur Ruudy-Rodney MBOUZA,
  auto-entrepreneur, SIREN 900696113, SIRET 90069611300019 ; ne jamais écrire
  de numéro de sécurité sociale).
- **État :** local, testé (tests unitaires et intégrations locales rapportés
  les 1er et 2 janvier ; `npm test` 364 puis 367 tests au dernier passage),
  commité, poussé, déployé dans `3aa14e4`.
- **Reste ouvert :** recetter en sandbox refus de carte/3DS, remboursements
  réels et validation admin, achat d'abonnement par le CTA ; recette hébergée
  non rejouée. CGV incomplètes : adresse réelle de l'éditeur (l'adresse
  « 27 rue des Tuteurs Solidaires, 75000 Paris » est probablement fictive et
  figure encore dans `/donnees-personnelles`), régime TVA, directeur de la
  publication, hébergeur, médiateur de la consommation, téléphone/e-mail de
  contact réels ; confirmer `dpo@sikaschool.com` ; relecture juridique ;
  page de mentions légales dédiée absente.
- **Incertitude :** aucun paiement réel ni remboursement live rejoué ; le suivi
  des événements en échec reste le tableau de bord Stripe.

### Sika · UI & design (cloud:7843f474…)

- **Ticket :** UI-001 (migration progressive des primitives UI).
- **Apport :** uniquement la consigne initiale ; aucune livraison dans ce chat.
- **Reste ouvert :** poursuivre la migration des écrans et valider les supports
  et la typographie display (addendum V2).

### Sika · UX & accessibilité (cloud:b6f46b52…)

- **Tickets :** A11Y-001, A11Y-002, UI-001, SK-006.
- **Commits :** `ca751e0` (un seul `main`, skip links, labels liés, drawer
  mobile élève accessible), `6b4154c` (drawer tuteur et champs mot de passe /
  2FA sur le profil tuteur), `5dac0d6` (avatar et confirmation de suppression
  du profil tuteur, contrôle de `/cgv`).
- **État :** local, testé (7/7 tests statiques `a11y-accessibility.test.mjs`
  et recette Playwright locale `artifacts/a11y-2027-01/report.json` : 9
  contrôles, 0 erreur, captures `/cgv` 1280/375/320), commité, poussé, déployé.
- **Bouton du menu mobile élève :** présent dans `StudentLayout` avec
  `aria-label="Ouvrir le menu"`, `aria-expanded`, `aria-controls`, focus trap
  testé par le test statique et la recette locale. Point ouvert : sa cible
  tactile mesure 40×40 px (`p-2` + icône 24 px), sous les 48 px visés ; à
  confirmer visuellement et corriger si besoin.
- **Reste ouvert :** recette avec lecteur d'écran réel ; autres formulaires
  métier à migrer (A11Y-002) ; `/cgv` contrôlée seulement en local.

### Chat capitaine (cet historique)

- **TECH-017 (coché) :** `2cbac85` ajoute `npm run ship`, allège `AGENTS.md`
  et crée `docs/CONTRIBUTING.md`. Testé en local (dépôt temporaire), commité,
  poussé, déployé.
- **Autres commits présents sur `main` :** `fc68fca` (toolkit 1.1.0),
  `3aa14e4` (toolkit 1.2.0), `b6a3bd2` (prix mensuel) ; ils ne viennent pas
  de cette passation mais sont poussés et déployés.
- **Passation :** création de ce document et ajout d'un lien dans la roadmap.
  Documentation seule, non commitée.

## File de tickets (chat capitaine)

| Priorité | Ticket | État résumé | Prochaine action |
| --- | --- | --- | --- |
| P0 | TECH-006 | Partiel : guards, origine, messagerie/famille livrés et déployés ; matrice d'accès incomplète | Finir la matrice et les recettes déployées |
| P0 | TECH-013, TECH-014 | Codes et tests partiels ; couverture globale incomplète | Recettes et preuves restantes |
| P0 | TECH-015 | MFA livré et contrôlé hors SMS réel ; `jwt_expiry` hébergé à régler | Régler `jwt_expiry` ; Twilio reporté par Dan |
| P0 | TECH-003, SK-011 | Inscription/réservation à sécuriser (e-mail, atomicité) | Identité vérifiée et réservation atomique |
| P0 | SK-001 | Code Stripe et migration en production ; recette complète, CGV et validation juridique ouvertes | Recette sandbox puis validation CGV |
| P0 | SK-008 | Sonde et runbook présents ; sauvegarde/restauration non prouvées | Exercice de restauration isolé, RPO/RTO |
| P0 | SK-003 | Lien d'historique corrigé ; incident tuteur sans preuve | Obtenir l'URL et reproduire |
| P0 | TECH-007 | CSP Report-Only et HSTS en production ; CSP imposée, sous-domaines et alertes npm à traiter | Observation CSP puis durcissement |
| P0 | A11Y-001 | Landmarks, labels, drawers corrigés ; lecteur d'écran réel non testé | Recette lecteur d'écran ; cible tactile du menu élève |
| P1 | TECH-010 | Parité 26/26 au 2 janvier ; CI distante et protection de branche non prouvées | Décision migration 130000 ; CI |
| P1 | TECH-016 | Limitation des abus et protections médias/IA partielles | Périmètre et tests restants |
| P1 | SK-002, SK-006, UI-001, A11Y-002 | Corrections du 2 janvier livrées ; recette globale et migration UI à finir | Recette rôles/mobile et contenus |
| P1 | UX-002, UX-003, UX-004, UX-005 | UX/UI partiels | Validation métier et recette |
| P1 | SK-015 | Visio, minuteur et évaluations présents ; tableau blanc non démontré | Qualifier le périmètre |
| P1 | SK-004, SK-009, SK-010 | Contenus et offres à valider par Dan | Décisions commerciales |

Détail, critères d'acceptation et preuves datées : [docs/roadmap.md](roadmap.md).

## Décisions attendues de Dan

1. **Rôles explicites :** appliquer ou non `39cf938` et la migration
   `20270102130000_explicit_tutor_roles.sql` (change des rôles et révoque des
   sessions). Tant que la décision n'est pas prise, ne pas toucher à la branche.
2. **CGV et mentions légales :** fournir l'adresse réelle de l'éditeur, le
   régime TVA, le directeur de la publication, l'hébergeur, le médiateur de la
   consommation et les coordonnées de contact réelles ; confirmer
   `dpo@sikaschool.com` ; valider la relecture juridique.
3. **En-têtes :** décider du passage de la CSP en mode imposant après
   observation, puis de `includeSubDomains` et `preload` pour HSTS.
4. **Menu mobile élève :** valider la taille de cible tactile et la recette
   visuelle.
5. **Stripe :** valider la recette sandbox restante (3DS/refus, remboursements
   réels, abonnement) et les conditions commerciales/fiscales avant toute
   nouvelle action live.
6. **Autres arbitrages connus :** Twilio SMS reporté ; accès Supabase pour
   `jwt_expiry` ; décisions SK-004, SK-009, SK-010.

## Incertitudes et limites

- Les résultats de tests cités viennent des rapports et chats datés du 2 janvier
  2027 ; ils n'ont pas été rejoués par cette passation, sauf les contrôles
  listés ci-dessous.
- `artifacts/production-release-report.json` est ancien (2 novembre 2026,
  domaine `.app`) et ne prouve pas l'état actuel de la production.
- Aucun test fonctionnel de l'interface ni de paiement n'a été fait en
  production ; seuls le dernier déploiement Vercel et les en-têtes HTTP ont été
  lus.
- La roadmap indique encore 27 migrations locales ; `main` en contient 26.

## Contrôles effectués pour cette passation

- `git status`, `git log`, `git branch -vv`, `git rev-parse HEAD origin/main`,
  `git ls-files supabase/migrations`, ancêtre des commits cités sur `main`.
- API Vercel en lecture : dernier déploiement de production de
  `sikaschool-website`.
- Lecture HTTP des en-têtes de `https://sikaschool.com`.
- Lecture de la roadmap, des migrations et des rapports locaux ; aucun code,
  aucune migration, aucune base, aucun commit, push ou déploiement modifié.
