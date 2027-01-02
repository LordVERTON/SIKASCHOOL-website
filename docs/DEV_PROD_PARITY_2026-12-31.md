# Parité des environnements — 31 décembre 2026 (mis à jour le 2 janvier 2027)

## État vérifié le 2 janvier 2027

Contrôle en lecture seule du projet Supabase de production `ozgfoygyhvhhemneiiny`, exécuté le **2 janvier 2027 à 03:29 UTC** (PostgreSQL 17.6) :

- **26 versions de migration** sont enregistrées en production, de `20260101120000` à `20270102120000`.
- Le dépôt contient **27 fichiers de migration**. La seule migration locale non appliquée en production est `20270102130000_explicit_tutor_roles.sql`.
- Aucune version enregistrée en production n'est absente du dépôt.
- Les fonctions `public.apply_stripe_refund(text, uuid, jsonb, boolean)` (quatre arguments, avec `p_manual_approval`), `public.revoke_user_sessions(uuid)`, `public.apply_stripe_payment(text, jsonb)` et `public.record_stripe_failed_invoice(text, jsonb)` existent en production.
- La migration `20270102130000_explicit_tutor_roles.sql` n'a pas été appliquée. Elle attribue le rôle `TUTOR` aux profils `ADMIN` des comptes `daniel.verton@sikaschool.com` et `ruudy.mbouza-bayonne@sikaschool.com`, puis révoque leurs sessions. La portée exacte de cette migration figure en tête du fichier `supabase/migrations/20270102130000_explicit_tutor_roles.sql`.

Ce contrôle porte sur l'historique des migrations et sur quelques signatures de fonctions. `npm run supabase:check-parity` n'a pas été exécuté le 2 janvier (il exige Docker et `.env.operations.local`). L'égalité complète du schéma applicatif n'est donc pas revérifiée à cette date ; la dernière comparaison complète connue est celle du 1er janvier ci-dessous. Aucune migration, aucun fichier SQL et aucune donnée de production n'ont été modifiés.

## État historique du 31 décembre 2026 (validé le 1er janvier 2027)

Les **20 migrations** du dépôt décrites dans cette section étaient alors appliquées dans PostgreSQL Docker local et dans le projet Supabase de production `ozgfoygyhvhhemneiiny`. La comparaison réelle du schéma applicatif ne présentait alors **aucune différence**. Les données restent propres à chaque environnement ; aucune donnée de production n'a été importée en local.

Dernier contrôle de parité complet : **1er janvier 2027 à 13:41:42 UTC**. Migration appliquée le 31 décembre ; recette reprise le 1er janvier après redémarrage de Docker Desktop. Les sections suivantes décrivent cet état historique.

## Contrat de base de données

La migration `20261231122223_align_application_schema_contract.sql` corrige les écarts que l'égalité des 19 versions précédentes ne permettait pas de détecter :

- Séances : `topics_covered` texte, contraintes et nullabilité alignées, `completed_at` et note tuteur nullable de 1 à 5. Les sujets incompatibles interrompent la migration plutôt que d'être tronqués.
- Paiements de séances : noms canoniques `status`, `paid_at`, `platform_commission_cents`, commissions non nulles, statuts incluant `REFUNDED` pour conserver les fixtures existantes. Les alias financiers ambigus ou montants réglés manquants arrêtent la migration.
- Suppression des anciennes colonnes locales inutilisées et absentes de production ; reprise des trois politiques RLS existantes en production, sans élargir les grants des rôles navigateur.
- Affectations : identifiants élève/tuteur obligatoires. Les lectures financières admin/tuteur utilisent les colonnes réelles ; la synthèse annuelle ne masque plus une erreur DB par un résultat vide et conserve une commission de zéro.

Sauvegardes avant migration et snapshots conservés localement dans `artifacts/dev-schema-sync/`, ignorés par Git. Aucun seed n'a été exécuté en production. L'ajout d'un statut remboursé ne vaut pas implémentation du remboursement Stripe ni validation de SK-001.

`npm run supabase:check-parity` compare les tables et colonnes applicatives de `public`, types, contraintes, index, fonctions, triggers (dont les triggers applicatifs sur `auth.users`), politiques RLS, séquences sans leur valeur courante, grants pertinents et versions de migration. Les propriétaires, l'ordre physique des colonnes, les données, objets d'extensions et schémas internes Auth/Storage gérés par Supabase sont exclus. Cette preuve ne revendique donc pas l'identité de tous les composants internes de Supabase hébergé et local.

## Variables et services

| Cible | Configuration effective |
| --- | --- |
| Application locale | `.env.local` unique : Supabase Docker, secrets locaux indépendants, Mailpit SMTP, LiveKit et Mercure locaux ; clés Stripe de test et configuration IA locale existantes conservées |
| Exploitation cloud | `.env.operations.local` ignoré, chargé explicitement par les commandes liées ; jamais chargé par Next.js ni exporté vers Vercel |
| Vercel Production | 14 variables existantes conservées, mêmes noms et valeurs ; portée limitée à Production |
| Vercel Development | 25 variables correspondant à la configuration locale ; aucun `NODE_ENV` forcé |
| Vercel Preview | Uniquement `NEXT_PUBLIC_PREVIEW_PUBLIC_ONLY=true`, aucun identifiant de base, auth, mail, paiement ou média |

Les previews renvoient les espaces privés vers l'accueil et refusent les API privées avec HTTP 503. Seuls les GET FAQ, témoignages et matières publiques peuvent lire les endpoints HTTPS publics de `sikaschool.com`, sans transmettre cookies ni autorisation. Aucun client Supabase n'est construit en preview. Les pages sont marquées `noindex, nofollow`.

Cette politique s'applique aux nouveaux builds. L'ancien aperçu `GinLA2mw4RC89NFWDfUHuoAZfUv8` de la branche `vercel/react-server-components-cve-vu-1xdatu` a été supprimé le 1er janvier 2027, après vérification de son environnement Preview dans Brave et autorisation du propriétaire. L'API Vercel confirme HTTP 404 pour ce déploiement. La production `7dc0161` est restée Ready, sans changement lié à ce retrait. Vercel conserve sa possibilité normale de restauration pendant 30 jours ; aucun autre déploiement n'a été supprimé.

Les valeurs Production n'ont pas été renommées, remplacées ou complétées avec des clés locales. Les intégrations optionnelles absentes en production restent absentes ; aucune recette financière réelle ni requête IA payante n'est revendiquée.

Services locaux : application `https://localhost:3000`, API Supabase `http://127.0.0.1:54321`, Studio `http://127.0.0.1:54323`, Mailpit `http://127.0.0.1:8025`, LiveKit 7880 et Mercure 3001. Mailpit et Mercure sont liés à l'interface locale. `.env.development.local` redondant a été retiré après sauvegarde. Les exemples versionnés ne contiennent aucun secret.

## Reproduction des contrôles

```bash
npm test
npm run lint
npm run type-check
npm run build
npm run test:access-db
npm run test:db
npm run test:preview
npm run test:local-env
npm run test:webhook-local
npm run test:browser
npm run supabase:check-parity
```

`test:access-db` rejoue les 20 migrations, les tests de permissions/concurrence/RLS et le seed dans un conteneur PostgreSQL 17 jetable. Les tables Auth et `auth.uid()` sont des doublures dans ce test. Le seed validé contient 20 comptes, 15 séances, 15 paiements de séances et 6 approbations familiales. `test:db` emploie la vraie base Docker locale et nettoie ses fixtures ; il n'appelle pas Stripe.

`test:preview` compile avec des identifiants de services vides, démarre temporairement sur 3100 et vérifie accueil public, redirections, refus API et absence de requête navigateur vers une base. Il remplace le build `.next` courant ; relancer un build normal avant un `npm start` normal.

Résultats exécutés : **225 tests unitaires réussis**, lint sans avertissement, TypeScript et build Node 24.22.0 réussis ; compilation Preview sans clés et recette navigateur réussies. Les 27 contrôles HTTP réels sur les quatre rôles vérifient notamment les totaux financiers canoniques et les refus admin. Les 14 scénarios navigateur existants passent, avec comptes temporaires nettoyés ; les mutations de récupération/annulation y sont simulées. Le webhook HTTP signé synthétique vérifie le handler et la vraie RPC locale, avec signature invalide, impayé, quatre replays et échec sûr. Aucun paiement externe n'est effectué.

Les contrôles locaux ne clôturent pas TECH-006, TECH-010 ou SK-001 dans leur ensemble. Les critères non démontrés restent ouverts dans [la roadmap](roadmap.md).
