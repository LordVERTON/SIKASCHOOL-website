# Workflows produit et techniques — SikaSchool

## Rôle de ce document

Ce document complète `docs/workflows/` en étant l'**index visuel des parcours** : acteurs, étapes, états et frontières entre workflows. Il ne répète pas les constats ni les solutions détaillées : chaque écart renvoie à son ID dans les audits. L'ordre d'implémentation et les critères de recette contractuels restent dans [roadmap.md](roadmap.md).

## Réservation d'une première séance

Actualisation du 20 octobre 2026 : les entrées publiques utilisent `BookingContext/useBooking` et une seule modale dans `ClientProviders`. La sélection de matière du hero est transmise au formulaire ; `/booking` ouvre ce même parcours réel. `lead:open` subsiste uniquement comme adaptateur de compatibilité. Voir la [charte V2](BRAND_IDENTITY_V2.md) et la [recette](BRAND_V2_VERIFICATION.md).

Suite sur `feat(UX/UI)` : le formulaire présente successivement besoins, coordonnées et créneau. Retour arrière, fermeture/réouverture pendant la session et erreurs réseau conservent le brouillon. Une inscription reçue ne vaut pas réservation ; après la demande de créneau, la confirmation du tuteur reste attendue. La [recette UX/UI](UX_UI_IMPLEMENTATION_2026-10-20.md) simule les écritures API : elle ne valide pas les garanties transactionnelles du backend.

### Workflow actuel

```mermaid
flowchart LR
  A[Homepage / Header / Contact / Booking] --> X[BookingContext unique]
  X --> B[LeadCaptureModal]
  B --> C1[Étape 1 : niveau + matière + objectifs]
  C1 --> C[Étape 2 : coordonnées]
  C --> D[POST /api/leads]
  D --> E[Compte créé ou demande séparée si e-mail existant]
  E --> F[GET créneaux par matière]
  F --> G[Étape 3 : créneau et tuteur proposés]
  G --> H[POST first-session-slots]
  H --> I[Assignation + séance TRIAL PENDING]
  I --> J[Notifications / e-mail]
```

### Écarts référencés

| Écart | Source de détail |
| --- | --- |
| Duplication de modale supprimée localement ; recette et compatibilité | `UX-001` dans `roadmap.md` |
| Étapes découpées localement ; ordre cible et reprise sécurisée à compléter | `UX-003` dans `roadmap.md` |
| Compte existant non modifiable par un lead anonyme | `TECH-013` dans `roadmap.md` |
| Preuve d'identité et concurrence de créneau | `TECH-003` dans `TECHNICAL_AUDIT.md` |
| Calendrier public de démonstration | `TECH-008` dans `TECHNICAL_AUDIT.md` |

### Workflow recommandé

```mermaid
flowchart LR
  A[CTA unique] --> B[Niveau]
  B --> C[Matière]
  C --> D[Créneaux disponibles]
  D --> E[Coordonnées minimales]
  E --> F[Vérification e-mail / token court]
  F --> G[Réservation atomique]
  G --> H[Confirmation + prochaine étape]
```

**Décisions métier à valider :** durée de hold, attribution « meilleur tuteur » ou choix explicite, délai de confirmation tuteur, données nécessaires à l'essai, politique d'annulation. Les critères de recette sont centralisés dans `roadmap.md` (TECH-001 à TECH-003 et UX-003).

## Achat et crédits Stripe

### Workflow actuel

```mermaid
sequenceDiagram
  actor U as Élève/Parent
  participant UI as Packs / À la séance
  participant API as Checkout
  participant S as Stripe
  participant WH as Webhook
  participant DB as Supabase
  U->>UI: sélectionne un plan
  UI->>API: planId
  API->>S: Checkout Session
  S-->>U: paiement
  S->>WH: événement signé
  WH->>DB: payment / subscription / credits
```

### Écarts référencés

| Écart | Source de détail |
| --- | --- |
| Comparaison publique des offres | `UX-002` dans `UX_UI_AUDIT.md` |
| Idempotence et atomicité crédits | `TECH-002` dans `TECHNICAL_AUDIT.md` |
| Transition séance/consommation | tâche « Formaliser les transitions » de Phase 4 dans `roadmap.md` |

### Workflow recommandé

```mermaid
flowchart TD
  A[Stripe event signé] --> B{event_id déjà appliqué ?}
  B -- Oui --> C[200 sans effet]
  B -- Non --> D[Transaction: payment + ledger unique + solde]
  D --> E[Outbox notification / analytics]
  E --> F[200]
```

Les critères de recette paiement sont centralisés dans `roadmap.md` sous TECH-002.

## Authentification et autorisation

### État actuel

Les identités et mots de passe sont gérés par Supabase Auth dans `auth.users`. Auth.js fournit la session HttpOnly aux pages et routes Next.js ; les rôles métier proviennent de `public.profiles`. Parent → élève effectif est résolu dans `lib/student-access.ts`. Les routes API conservent leurs contrôles de rôle et de propriété. Le niveau d'assurance des routes API est la session Auth.js dont `session_version` correspond au profil ; si la 2FA SMS est activée, le JWT porte aussi `mfaAt`, posé uniquement après un code SMS valide et une preuve de connexion à usage unique consommée par Auth.js. Le navigateur n'ouvre plus de session Supabase directe avec le mot de passe et aucun jeton Supabase direct n'est accepté par les routes API (TECH-015). Les migrations `20270101230000_harden_sms_mfa_consumption.sql` et `20270101240000_close_direct_supabase_data_access.sql` doivent être appliquées avant la mise en service ; la seconde retire à `authenticated` tout accès aux tables, séquences, fonctions et schéma `public`.

**Règle extensions et privilèges par défaut :** créer les extensions dans le schéma `extensions` (`create extension ... with schema extensions;` ou via le Dashboard Database Extensions), jamais dans `public`. Les objets que `supabase_admin` crée dans `public` reçoivent ses privilèges par défaut, que `postgres` ne peut pas modifier. La migration `20270101250000_revoke_public_function_execute_default.sql` révoque globalement `EXECUTE ON FUNCTIONS FROM PUBLIC` pour `postgres` afin que les futures fonctions ne soient pas exécutables par `anon` ou `authenticated` ; `service_role` garde un droit explicite.

### Workflow recommandé

```mermaid
flowchart LR
  A[Requête] --> B[Session Auth.js valide]
  B --> C[Guard de capacité]
  C --> D[Résolution parent/élève si nécessaire]
  D --> E[Service métier]
  E --> F[Contrôle ownership + DB]
```

**Règle :** le frontend et middleware améliorent l'expérience ; la route/service vérifie systématiquement la permission et la propriété de la ressource. Les privilèges doivent provenir d'un rôle/permission stocké, non d'une liste d'e-mails.

## Cycle de séance

### États recensés

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> SCHEDULED: confirmation
  PENDING --> CANCELLED: annulation
  SCHEDULED --> IN_PROGRESS: début
  SCHEDULED --> CANCELLED: règle d'annulation
  IN_PROGRESS --> COMPLETED: fin / évaluation
  IN_PROGRESS --> CANCELLED: règle exceptionnelle à valider
```

### Référence d'implémentation

La formalisation des transitions est une tâche unique de Phase 4 dans `roadmap.md`; le choix d'un service et d'une machine d'états légère est motivé dans `DESIGN_PATTERNS.md`. Ne pas créer une seconde spécification dans ce document.

## Feedback et observabilité transverses

Références : `A11Y-002` pour les états UI et `TECH-011` pour les événements, logs et corrélation. Les définitions d'événements et critères d'acceptation ne figurent que dans `roadmap.md`.
