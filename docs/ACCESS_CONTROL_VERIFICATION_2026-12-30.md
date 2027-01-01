# TECH-006 — Contrôles d'accès, recette du 30 décembre 2026

Le lot traite TM-01 (messagerie tuteur sans session) et TM-02
(rattachement familial par connaissance d'e-mail), et une partie de TM-10/11
(frontière serveur et contrôle d'origine). **TECH-006 reste ouvert.**
Les 22 menaces du registre STRIDE restent une analyse historique de `8c6ccc3` ;
ce lot ne recote pas les risques. Les preuves locales et les contrôles de la
migration déployée sont distingués ci-dessous ; la recette complète des parcours
authentifiés en production reste ouverte.

## Comportement livré

- Les six routes de messagerie tuteur/élève/parent partagent les mêmes services.
  Chaque opération vérifie la session et le rôle ; chaque accès à un fil impose
  la participation de l'identité résolue côté serveur et un fil actif. L'absence
  de la table des participants et les erreurs de permissions refusent l'accès.
- Les identifiants `tutorId`/`senderId` transmis pour se faire passer pour un
  autre utilisateur ne déterminent plus ni l'auteur ni les droits d'accès.
  Un parent agit pour l'élève effectif approuvé, jamais pour un ID libre.
- GET collection/détail ne modifie rien et ne publie aucun événement. Le navigateur
  acquitte les seuls messages reçus qu'il a affichés via POST `.../[threadId]/read`.
  Le serveur limite cette écriture au fil autorisé, aux IDs demandés et aux
  messages reçus encore non lus. Le format historique `is_read` reste commun au
  message ; une refonte en accusés de lecture par participant n'est pas livrée.
- La RPC de création vérifie de nouveau les profils actifs, le lien approuvé et
  chaque assignation tuteur-élève. Fil, participants, premier message et
  notifications sont créés dans une seule transaction. Le compte réel est
  conservé dans `message_threads.created_by` lorsque le parent représente l'élève.
- Les mutations de ces routes et des routes de liens familiaux exigent une
  origine identique à celle de la requête ; les origines absentes, `null`, les
  autres sites et les autres sous-domaines sont refusés. Réponses privées
  `Cache-Control: no-store` ; erreurs de DB génériques, sans diagnostic SQL.
- `lib/supabase.ts` est marqué `server-only` ; les clients navigateur restent
  dans `lib/supabase-browser.ts`. Un rôle persisté inconnu ne produit aucune
  identité API. La vérification existante du rôle/profil actif reste appliquée.

## Matrice testée

| Action | Autorisation |
| --- | --- |
| Collection tuteur | Session TUTOR active, fils dont ce tuteur est participant |
| Détail/envoi/renommage/suppression/acquittement tuteur | Même rôle, participation au fil actif obligatoire |
| Collection et opérations élève | Session STUDENT active, participation de cet élève |
| Opérations parent | Session PARENT active, lien approuvé et actuel vers un STUDENT actif, participation de cet élève |
| Création d'un fil | Identité serveur, destinataires des rôles attendus, toutes les assignations actives ; RPC réservée à service_role |
| Lecture du lien familial | Session PARENT ; seuls les liens approuvés donnent une identité effective |
| POST parent par e-mail | Refus 403, aucune recherche de l'élève, aucune modification |
| Approbation d'un lien | Session ADMIN active, UUID parent/élève et référence de validation ; rôle ADMIN revérifié dans la transaction |
| Visiteur, mauvais rôle, participant tiers | 401/403 avant toute lecture de contenu, mutation ou publication |
| ADMIN dans la messagerie métier | Aucun passe-droit pour accéder aux fils d'autrui |

Une participation autorise toujours le renommage et la suppression du fil entier,
comme dans le comportement existant. Ce lot n'ajoute pas une notion de propriétaire
distincte des participants ni un journal global de suppression (TECH-011).

## Liens familiaux et migration

La migration est `supabase/migrations/20261230160000_secure_messages_family_links.sql`.
Elle ajoute `family_link_approvals` et deux RPC, réservées à `service_role` :
`approve_family_link` et `create_authorized_message_thread`.

La validation administrative exige un contrôle réel du lien familial. La raison
enregistrée doit référencer le dossier ou la preuve vérifiée, sans recopier de
pièce d'identité ni de données sensibles dans ce champ.

`POST /api/admin/family-links`, depuis une session ADMIN et la même origine :

```json
{
  "parentId": "UUID du compte PARENT",
  "studentId": "UUID du compte STUDENT",
  "reason": "Référence du dossier familial vérifié"
}
```

Ce sont des exemples de champs, à remplacer par des UUID réels. L'endpoint
administratif est livré ; aucun nouveau formulaire d'administration n'est ajouté.

Les profils sont verrouillés dans un ordre déterministe ; le lien et sa validation
sont enregistrés ensemble. Un autre parent ne peut pas remplacer le lien d'un
élève (409), même en concurrence. Valider un deuxième enfant ne supprime pas le
premier ; un échec d'insertion de la validation annule également le changement
de lien. Une répétition du même accord ne crée pas de doublon.

Les anciens liens restent en DB mais n'accordent aucun accès tant qu'ils ne sont
pas revus. Le résolveur intersecte approbations, `students.parents_linked` et profil
STUDENT actif. Parmi plusieurs enfants approuvés, il conserve la sélection
déterministe du parcours existant (ancienneté du profil élève).

Ordre de mise en service à préparer sur un environnement de recette :

1. Sauvegarder et inventorier les liens existants ; vérifier les éventuels conflits
   de comptes et leur légitimité avec l'équipe autorisée.
2. Appliquer la migration par le processus habituel de migrations. Ne pas exécuter
   le seed de démonstration sur une base de production.
3. Déployer l'API et les clients ensemble. Sans la migration, création des fils et
   résolution des liens parent échouent de manière fermée.
4. Faire valider chaque lien légitime par une session ADMIN via l'endpoint ci-dessus.
   Un ancien lien vers un autre parent demande une investigation ; cette API ne
   réalise pas de transfert ou d'effacement automatique.
5. Recetter messagerie/compteurs et parcours parent avec Auth.js, Supabase et le hub
   réels, puis consigner la migration, l'environnement et la décision du responsable.

La migration active la RLS sur les messages et les étudiants, retire aux rôles
navigateur les écritures de messagerie et d'étudiants, et impose un profil actif
aux lectures Realtime des trois tables de messagerie. Les écritures passent par
les API contrôlées. `students` reste lisible par l'élève actif concerné ; les
lectures parent passent par l'API avec approbation.
Les fixtures du seed local ajoutent les validations des liens de démonstration
avec l'administrateur de démonstration ; aucune validation automatique de données
de production n'est incluse dans la migration.

## Vérifications exécutées

| Vérification | Résultat et portée |
| --- | --- |
| Suite `npm test` | **190/190**, dont **44 nouveaux tests** dans `access-control.test.mjs` ; Node 26.8.2 puis Node 24.22.0 |
| Lint | Succès sans avertissement |
| TypeScript | Succès |
| Build Next 16.4.6 | Succès sous Node 26.8.2 puis Node 24.22.0, 100 pages générées |
| `npm run test:access-db` | **9 groupes réussis**, dont rejeu des **19 migrations**, PostgreSQL 17 temporaire, sans port hôte ni volume existant |

Les tests de handlers exécutent le TypeScript des routes et des guards, avec le
vrai client Supabase et un transport HTTP simulé. Ils vérifient les filtres,
identités, codes de refus, absence d'effets de bord, erreurs de schéma et CSRF.
La session est simulée ; ce ne sont pas des connexions navigateur réelles.

La recette SQL applique les 19 migrations réelles du dépôt dans leur ordre,
puis vérifie aussi le rattrapage des liens d'avis après renommage Auth et les
accents avec les deux types historiques de sujets de séance. Seules les tables externes `auth.users`/
`auth.identities` et la fonction `auth.uid()` sont remplacées par une structure
minimale ; les rôles `anon`, `authenticated`, `service_role`, les grants, la RLS,
les transactions et les verrous sont exécutés par PostgreSQL.

Groupes SQL :

1. Application des 19 migrations sur une base vide ; liens d'avis valides avant
   et après le renommage `users` → `profiles`.
2. Corrections d'accents avec sujets en `text[]` et en `text` ; seuls les IDs et
   contenus de démonstration exacts sont modifiés, type de colonne conservé.
3. RPC non exécutables par `anon`/`authenticated`, impossibilité de modifier les
   liens ou de lire le registre depuis ces rôles.
4. Refus d'un ancien lien non approuvé, répétition idempotente et plusieurs enfants.
5. Concurrence : conservation de deux enfants ; un seul parent gagne pour un élève.
6. Échec forcé du registre : rollback du lien.
7. Assignations requises, refus de l'identité falsifiée, parent approuvé et compte
   réel conservé comme créateur.
8. Échec forcé d'une notification initiale : rollback du fil, participants et message.
9. Lectures RLS limitées aux participants actifs ; compte désactivé et visiteur
   exclus ; insertions directes par un token navigateur refusées.

Le conteneur est supprimé après la recette locale. Celle-ci ne modifie aucune
base existante, transaction Stripe ou messagerie externe.

## Migration en production et contrôles du 30 décembre

Sur instruction du propriétaire, TECH-006 a été appliqué à **21:01:51 UTC** au
projet `ozgfoygyhvhhemneiiny`, PostgreSQL 17.6, après sauvegardes locales du schéma
et des données. DDL et entrée d'historique `20261230160000` ont été validés dans
la même transaction. Les cinq anciennes migrations manquantes ont ensuite été
appliquées : [historique synchronisé et limites](MIGRATIONS_SYNC_2026-12-30.md).

À **21:09 UTC**, contrôles SQL réels : RLS active sur les cinq tables concernées,
quatre policies présentes, aucune lecture `anon` sur ces tables, aucune écriture
des rôles navigateur sur étudiants/messagerie, RPC accessibles uniquement à
`service_role`. Les 24 fils et 605 messages sont conservés. Il n'existait aucun
lien familial ni approbation au moment du contrôle ; aucune relation réelle n'a
été validée ou attribuée par ce déploiement.

Contrôles PostgREST réels, sans création métier : lecture administrative du registre
et requête de relation familiale retournent 200 ; une identité inexistante est
refusée par la RPC de création de fil (`42501`) ; l'appel anonyme de la RPC de
rattachement est refusé avec HTTP 401 / `42501`. Cache de schéma rechargé.
Les parcours authentifiés et notifications via le hub réel restent à recetter.

Sauvegardes et réponses sont conservées dans `artifacts/access-control-deploy-20261230/`,
ignoré par Git. Les accès Management API/Advisors du compte connecté renvoient 403 ;
la connexion PostgreSQL configurée a permis la migration et les contrôles ciblés.
L'audit Advisors global n'est donc pas réputé effectué.

## Restant ouvert dans TECH-006

- Inventaire complet de l'ownership et matrice négative de tous les autres services.
- Révocation des JWT Auth.js et Supabase après reset, logout ou changement de
  sécurité (TM-07) : traitée par le lot du 1er janvier 2027 (`session_version`,
  `revoke_user_sessions`, TTL LiveKit 15 min). Voir la roadmap TECH-006 ; la
  migration est appliquée en production depuis le 1er janvier 2027 et la recette
  réelle (reset, bannissement, rôle, déconnexion globale) a réussi avec des
  comptes temporaires supprimés. Seul le réglage `jwt_expiry` hébergé reste à
  faire.
- Recette applicative déployée, relecture des grants/RLS de toutes les autres tables et recette
  réelle des anciens cookies/tokens ; tests DB/PostgREST et navigateur intégrés.
- Contrôles Origin/CSRF des autres routes, notamment multipart avatar (TM-11).
- Topics Mercure privés, jetons subscriber et refus SSE d'un topic tiers (TM-12).
- Fenêtres horaires/statuts, expiration et expulsion LiveKit, accès aux médias et
  contrôle du stockage existant (TM-13/TM-22).
- Revue des liens historiques et de l'éventuel accès indu antérieur à ce lot ;
  aucune légitimité rétroactive n'est supposée.

Le POST public de transitions globales de séances relève toujours de TECH-014.
Les leads et la réservation publique restent dans TECH-013/TECH-003/SK-011.
SK-001 et la page Stripe ouverte ne sont pas utilisés par cette recette.
