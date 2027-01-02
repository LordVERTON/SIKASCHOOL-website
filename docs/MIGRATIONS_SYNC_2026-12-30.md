# Synchronisation des migrations — 30 décembre 2026

Ce rapport conserve l'état du 30 décembre : **19 migrations locales et 19 versions en production** à cette date.

**État actuel au 2 janvier 2027 à 03:29 UTC (lecture seule) :** le dépôt contient **27 fichiers de migration** et la production `ozgfoygyhvhhemneiiny` a **26 versions appliquées**, de `20260101120000` à `20270102120000`. La migration `20270102130000_explicit_tutor_roles.sql` n'est pas appliquée en production. Aucune version de production n'est absente du dépôt. Le [rapport de parité](DEV_PROD_PARITY_2026-12-31.md) détaille cet état et ses limites ; la comparaison complète du schéma date du 1er janvier 2027 (20 migrations).

**19 migrations locales et 19 versions enregistrées en production**, sans version
manquante ou distante supplémentaire, contrôlées à **21:09:36 UTC** sur le projet
Supabase `ozgfoygyhvhhemneiiny` (PostgreSQL 17.6).

`supabase migration list --linked` présente les mêmes versions dans les deux
colonnes ; `supabase db push --linked --dry-run --skip-vault` retourne
`upToDate: true` et `migrations: []`. Aucune ancienne version n'a été marquée
appliquée sans exécuter son SQL. Le seed n'a pas été exécuté et les secrets Vault
n'ont pas été modifiés.

## Changements appliqués

| Version | Objet et résultat |
| --- | --- |
| `20261230160000` | TECH-006 : registre d'approbations familiales, RPC de validation/création de fil, grants et RLS ; entrée d'historique et DDL dans la même transaction |
| `20260605130000` | Avatars des avis publics ; aucun avatar manquant avant application |
| `20260605131500` | Liens des avis vers les comptes élèves/tuteurs ; deux clés étrangères vers `profiles` vérifiées |
| `20260611120000` | Remplacement des trois avis ciblés par les quatre témoignages prévus dans le fichier existant ; quatre avis approuvés après application |
| `20261021120000` | Corrections d'accents limitées aux identifiants de démonstration et à leurs valeurs originales |
| `20261114154431` | RPC Stripe atomique/idempotente, colonnes de référence ledger et trois index uniques valides ; droits d'exécution uniquement `service_role` |

Les treize autres versions figuraient déjà dans l'historique de production.

## Compatibilité des anciens scripts

Deux fichiers en attente demandaient une adaptation avant rattrapage :

- `20260605131500_link_reviews_to_students.sql` résout la table réelle : `users`
  avant la migration Auth, `profiles` après celle-ci. Il ne recrée pas l'ancien nom.
- `20261021120000_restore_french_accents.sql` accepte `sessions.topics_covered`
  sous forme de tableau `text[]` ou de texte séparé par des virgules. Les IDs et
  valeurs originales doivent toujours correspondre exactement. Le type texte
  existant en production est conservé ; aucune conversion globale de données.

Les trois premières migrations en attente ont réussi lors du premier passage.
La migration des accents a alors échoué sur la différence de type ; elle n'a pas
été enregistrée comme appliquée. Après correction et recette isolée des deux
formats, la CLI a appliqué les deux dernières migrations.

La synchronisation constatée porte sur l'historique des versions. Elle ne prétend
pas qu'un diff exhaustif des schémas local/production est vide ; le format historique
texte des sujets de séance reste explicitement pris en charge.

## Validation et sauvegardes

- Rejeu complet des 19 migrations sur PostgreSQL 17 temporaire ; nouvelle recette
  des liens d'avis après Auth et corrections d'accents en tableau/texte. Neuf
  groupes SQL réussis au total avec les contrôles TECH-006.
- Aucun doublon de facture avant migration Stripe ; aucun paiement, crédit ou
  élément de ledger avant et après. Aucun paiement Stripe ni replay financier
  n'a été lancé sur la production pour cette synchronisation.
- 24 fils et 605 messages conservés ; zéro lien familial existant et aucune
  validation familiale créée. Les contrôles SQL de permissions et les appels
  PostgREST négatifs réels sont détaillés dans le [rapport TECH-006](ACCESS_CONTROL_VERIFICATION_2026-12-30.md).
- Sauvegardes avant modification puis avant le rattrapage : schéma/data `public`
  et données `auth.users` (les corrections d'accents peuvent toucher les métadonnées
  de comptes de démonstration). Fichiers et preuves dans
  `artifacts/access-control-deploy-20261230/`, ignoré par Git ; aucune donnée de
  sauvegarde ni clé n'est ajoutée au dépôt.
- Le compte Management API ne permet pas Advisors (403). La connexion PostgreSQL
  configurée a permis les sauvegardes et vérifications ciblées ; un audit global
  des autres objets n'est pas revendiqué.

Ce déploiement ne clôture pas SK-001 : recette Stripe de test, factures, règles de
remboursement et validation du parcours complet restent à réaliser.
