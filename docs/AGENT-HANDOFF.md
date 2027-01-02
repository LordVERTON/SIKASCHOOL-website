# Passation — chat capitaine Sika School

**Passation écrite puis mise à jour de clôture le 2 janvier 2027 (UTC).** Ce document transmet le contexte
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
- Le sujet « rôles explicites » est livré : décision de Dan appliquée,
  migration `20270102130000_explicit_tutor_roles.sql` appliquée en production.
  Il ne reste pas dans les décisions en attente ; la recette connectée est à
  confirmer par Dan.

## État réel du dépôt (vérifié le 2 janvier 2027 vers 13:57 UTC)

- `main` : dernier commit de code `02967ba` (`fix(db): keep explicit role
  migration safe on empty databases`), précédé de `85026df` (`fix(auth):
  remove admin e-mail tutor exceptions`) ; `origin/main` pointe sur `02967ba`.
  La branche locale `wip/explicit-tutor-roles` pointe sur `eb0638b` (correctif
  du rôle `ADMIN`), non poussée. Arbre de travail propre avant le commit
  documentaire local, aucun stash.
- Autres branches locales : `docs/consolidation-six-files` (`7c3f010`),
  `feat(UX/UI)` (`8e7bf00`), `test-ui` (`522129b`).
- Migrations : **27 fichiers sur `main`, 27 appliquées en local et en
  production**. `npm run supabase:check-parity` du 2 janvier à 13:56 UTC :
  27/27, 0 différence. La migration `20270102130000_explicit_tutor_roles.sql`
  est appliquée en production le 2 janvier après sauvegardes `public` et
  `auth.users` ; elle est enregistrée sous `explicit_tutor_roles`. Les deux
  comptes visés sont `ADMIN` et actifs : `daniel.verton@sikaschool.com`
  (16 élèves assignés) et `ruudy.mbouza-bayonne@sikaschool.com`. `ADMIN`
  inclut la capacité tuteur ; aucune ligne tuteur séparée n'a été créée. En
  production, les deux étaient déjà `ADMIN` : leurs sessions n'ont pas été
  révoquées. En local, ils sont passés de `TUTOR` à `ADMIN` et leurs sessions
  ont été révoquées.
- Production : dernier déploiement Vercel vérifié par API = `02967ba`
  (`dpl_7bZpZUvs5hEksiDMcD3VEgyQtD5g`), READY, PROMOTED ; le déploiement
  précédent `85026df` (`dpl_6JA1DQgNAkzKqo5zKXeixMRb7bKW`) était aussi READY
  et promu. Recette HTTP anonyme après déploiement : `/tutor/administration`
  sans session → 307 vers `/auth/signin` ;
  `/api/admin/assignments/available-users?role=TUTOR` sans session → 401 ;
  `GET /api/admin/users` sans session → 401 ; `/auth/signin` et `/` → 200.
  En-têtes lus : CSP en Report-Only, HSTS `max-age=31536000` sans
  `includeSubDomains` ni `preload`, `Server: Vercel`.
- Non prouvé à ce jour : recette Stripe sandbox/live complète, recette avec
  lecteur d'écran réel, restauration DB, validations juridiques et commerciales.
- **À confirmer par Dan :** connexion réelle avec son compte
  `daniel.verton@sikaschool.com` et parcours connecté d'assignation tuteur ;
  ces deux points ne sont pas testés.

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
  migration ; parité 27/27 vérifiée le 2 janvier à 13:56 UTC.
- **Décision ou incertitude :** `20270102130000` est appliquée en production
  et la parité est 27/27 ; la restauration DB et la recette connectée des
  rôles restent non prouvées.

### Sika · Auth & sécurité (cloud:2cbca32a…)

- **Tickets :** TECH-007 (en-têtes), TECH-006/TM-11 (origine), TECH-015,
  TM-07 ; rôles explicites livrés.
- **CSP et HSTS :** commit `3913ef3` (CSP Report-Only, HSTS un an, tests
  `scripts/security-headers.test.mjs`, `SECURITY.md`). Recette navigateur
  locale sans violation (`artifacts/security-headers-verify.json`, 2 janvier
  03:09 UTC). Commit, push et déploiement vérifiés ; en-têtes confirmés en
  direct sur le site en production.
- **Origine et sessions :** garde d'origine commun sur les mutations à cookie
  (`7708cf8`, 1er janvier) et révocation des sessions (to be continued dans la
  roadmap, TECH-006/TM-07).
- **Rôles explicites :** livré sur `main` dans `85026df` et `02967ba` ;
  migration `20270102130000_explicit_tutor_roles.sql` appliquée en production.
  Les deux comptes (`daniel.verton@sikaschool.com`,
  `ruudy.mbouza-bayonne@sikaschool.com`) sont `ADMIN`, actifs ; `ADMIN` inclut
  la capacité tuteur, sans ligne tuteur séparée ajoutée. Aucune exception par
  e-mail ne subsiste dans l'assignation, la liste des tuteurs disponibles, la
  synchronisation des profils ou la suppression. Tests : 16/16 dans
  `scripts/admin-security.test.mjs`, lint 0 erreur, `npx tsc --noEmit` et
  `npm run build` réussis. Recette HTTP anonyme : `/tutor/administration` → 307
  vers `/auth/signin`, API admin sans session → 401.
- **Reste ouvert :** passer la CSP en mode imposant après observation des
  violations ; activer `includeSubDomains` et `preload` pour HSTS après
  vérification des sous-domaines ; `jwt_expiry` Supabase hébergé (403 sur le
  jeton CLI actuel).
- **Incertitude :** aucune collecte de violations CSP en production ; connexion
  réelle de Dan et parcours connecté d'assignation tuteur non testés, à
  confirmer par Dan.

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
- **Rôles explicites (clôture) :** `85026df` rejoué sur `main` (rôles
  `ADMIN`/`TUTOR` persistés, capacité tuteur pour `ADMIN`), correctif
  `02967ba` pour une migration sûre sur base vide ; migration appliquée en
  production avant le push ; déploiement Vercel `02967ba` READY et promu.
  Détail dans « État réel du dépôt » et « Sika · Auth & sécurité ».
- **Passation :** création de ce document, mise à jour de clôture (rôles
  explicites, état prod, recette HTTP, file de tickets) et lien dans la
  roadmap. Documentation seule ; commit local non poussé.

## File de tickets (chat capitaine)

| Priorité | Ticket | État résumé | Prochaine action |
| --- | --- | --- | --- |
| P0 | TECH-006 | Partiel : guards, origine, messagerie/famille et rôles explicites livrés et déployés ; matrice d'accès incomplète | Finir la matrice et les recettes déployées, dont connexion/assignation confirmées par Dan |
| P0 | TECH-013, TECH-014 | Codes et tests partiels ; couverture globale incomplète | Recettes et preuves restantes |
| P0 | TECH-015 | MFA livré et contrôlé hors SMS réel ; `jwt_expiry` hébergé à régler | Régler `jwt_expiry` ; Twilio reporté par Dan |
| P0 | TECH-003, SK-011 | Inscription/réservation à sécuriser (e-mail, atomicité) | Identité vérifiée et réservation atomique |
| P0 | SK-001 | Code Stripe et migration en production ; recette complète, CGV et validation juridique ouvertes | Recette sandbox puis validation CGV |
| P0 | SK-008 | Sonde et runbook présents ; sauvegarde/restauration non prouvées | Exercice de restauration isolé, RPO/RTO |
| P0 | SK-003 | Lien d'historique corrigé ; incident tuteur sans preuve | Obtenir l'URL et reproduire |
| P0 | TECH-007 | CSP Report-Only et HSTS en production ; CSP imposée, sous-domaines et alertes npm à traiter | Observation CSP puis durcissement |
| P0 | A11Y-001 | Landmarks, labels, drawers corrigés ; lecteur d'écran réel non testé | Recette lecteur d'écran ; cible tactile du menu élève |
| P1 | TECH-010 | Parité 27/27 au 2 janvier ; migration 130000 appliquée ; CI distante et protection de branche non prouvées | CI et preuves restantes |
| P1 | TECH-016 | Limitation des abus et protections médias/IA partielles | Périmètre et tests restants |
| P1 | SK-002, SK-006, UI-001, A11Y-002 | Corrections du 2 janvier livrées ; recette globale et migration UI à finir | Recette rôles/mobile et contenus |
| P1 | UX-002, UX-003, UX-004, UX-005 | UX/UI partiels | Validation métier et recette |
| P1 | SK-015 | Visio, minuteur et évaluations présents ; tableau blanc non démontré | Qualifier le périmètre |
| P1 | SK-004, SK-009, SK-010 | Contenus et offres à valider par Dan | Décisions commerciales |

Détail, critères d'acceptation et preuves datées : [docs/roadmap.md](roadmap.md).

## Décisions attendues de Dan

1. **CGV et mentions légales :** fournir l'adresse réelle de l'éditeur, le
   régime TVA, le directeur de la publication, l'hébergeur, le médiateur de la
   consommation et les coordonnées de contact réelles ; confirmer
   `dpo@sikaschool.com` ; valider la relecture juridique.
2. **En-têtes :** décider du passage de la CSP en mode imposant après
   observation, puis de `includeSubDomains` et `preload` pour HSTS.
3. **Menu mobile élève :** valider la taille de cible tactile et la recette
   visuelle.
4. **Stripe :** valider la recette sandbox restante (3DS/refus, remboursements
   réels, abonnement) et les conditions commerciales/fiscales avant toute
   nouvelle action live.
5. **Autres arbitrages connus :** Twilio SMS reporté ; accès Supabase pour
   `jwt_expiry` ; décisions SK-004, SK-009, SK-010.

Le sujet « rôles explicites » n'est plus une décision en attente : il est
livré. La connexion réelle de Dan et le parcours connecté d'assignation tuteur
restent une recette à confirmer par Dan.

## Incertitudes et limites

- Les résultats de tests cités viennent des rapports, chats et contrôles datés
  du 2 janvier 2027 ; les tests du lot rôles explicites ont été exécutés avant
  le push (16/16 dans `scripts/admin-security.test.mjs`, lint 0 erreur,
  `npx tsc --noEmit` et `npm run build`), pas rejoués par cette mise à jour
  documentaire.
- `artifacts/production-release-report.json` est ancien (2 novembre 2026,
  domaine `.app`) et ne prouve pas l'état actuel de la production.
- Aucun test fonctionnel de l'interface ni de paiement n'a été fait en
  production ; la connexion réelle de Dan et le parcours connecté d'assignation
  tuteur ne sont pas testés et restent à confirmer par Dan. Seuls le
  déploiement Vercel, les profils en base et les requêtes HTTP anonymes ont été
  contrôlés.
- La migration `20270102130000` a été appliquée en production avant le retrait
  d'une assertion destinée aux bases vides (`02967ba`) ; les données et le
  schéma de production sont inchangés.

## Contrôles effectués pour cette passation

- Contrôles du lot rôles explicites, exécutés avant le push : `git status`,
  `git log`, `git branch -vv`, inspection SQL en lecture seule de la
  production (27 migrations, `20270102130000` enregistrée, deux comptes
  `ADMIN` actifs, 16 et 0 élèves assignés), `npm run supabase:check-parity`
  (27/27, 0 différence), `node --test scripts/admin-security.test.mjs` (16/16),
  `npm run lint` (0 erreur, 2 avertissements existants), `npx tsc --noEmit` et
  `npm run build`.
- API Vercel en lecture : `02967ba` READY et promu (`dpl_7bZpZUvs5hEksiDMcD3VEgyQtD5g`) ;
  `85026df` READY et promu avant lui.
- Requêtes HTTP anonymes sur `https://sikaschool.com` après déploiement :
  `/tutor/administration` → 307 vers `/auth/signin` ;
  `/api/admin/assignments/available-users?role=TUTOR` → 401 ;
  `GET /api/admin/users` → 401 ; `/auth/signin` et `/` → 200.
- Mise à jour documentaire de clôture : `git status` et `git branch -vv`
  relus avant écriture ; seuls `docs/AGENT-HANDOFF.md` et `docs/roadmap.md`
  sont modifiés puis commités localement, sans push, sans migration, sans
  modification de code ni de base.
