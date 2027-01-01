# SikaSchool

Plateforme de cours particuliers (**Next.js 16**, **React 19**, **TypeScript**) : portails élève / tuteur / admin, vidéo (**LiveKit**), messagerie temps réel (**Supabase**), **Sika AI** (assistant élève via LangChain / LangGraph). Production : [sikaschool.com](https://sikaschool.com).

---

## Identité visuelle V2

La [charte officielle SIKASCHOOL V2](docs/BRAND_IDENTITY_V2.md) prime sur les hypothèses graphiques historiques : bleu profond `#1E3A8A`, orange `#FFBC58`, Sensa Wild Fill en police primaire, Poppins en police secondaire sur le site public et Inter dans les espaces connectés. Les fichiers de polices sont servis par le site. La homepage et les pages publiques utilisent ces fondations, avec une réservation partagée et un catalogue de matières réel. [Roadmap courante](docs/roadmap.md) · [Recette et limites](docs/BRAND_V2_VERIFICATION.md).

## Fonctionnalités (résumé)

| Zone | Contenu |
|------|---------|
| **Élève** | Dashboard, agenda, historique, profil, messagerie, notifications realtime, tuteurs assignés, chat **Sika AI** |
| **Tuteur** | Dashboard, élèves, séances, paiements / commissions, messagerie |
| **Admin** | Utilisateurs (statut, reset MDP), séances, assignations tuteur ↔ élève |
| **Acquisition** | Leads homepage → compte Supabase Auth + lien sécurisé pour définir le mot de passe |
| **Auth** | Supabase Auth (`auth.users`) + sessions Auth.js HttpOnly, rôles métier dans `public.profiles` |
| **Temps réel** | Mercure (notifications, messagerie, calendrier), LiveKit pour les séances vidéo |

---

## Stack

- **Front** : Next.js App Router, Tailwind 4, Framer Motion, LiveKit Components  
- **Données** : Supabase (PostgreSQL, RLS, triggers, Realtime) ; routes API servies avec **`SUPABASE_SERVICE_ROLE_KEY`** là où il faut contourner la RLS  
- **IA** : LangGraph (`createReactAgent`), OpenAI (vision pour photos de copies). Détail : [docs/SIKA_AI_TUTOR.md](docs/SIKA_AI_TUTOR.md)  
- **Qualité** : ESLint (+ sécurité), Prettier, `tsc --noEmit`

---

## Arborescence utile

```
app/
  (site)/          Site public, auth
  api/             REST (auth, student, tutor, admin, livekit, …)
  student/ | tutor/   Espaces connectés
lib/
  ai-tutor/        Agent Sika AI
  auth.ts          Helpers de session Auth.js
  user-management.ts  Création et sécurité des comptes Supabase Auth
  supabase.ts      Clients anon + service role
supabase/
  migrations/      Schéma versionné (voir supabase/README.md)
  seed.sql         Données de démo (local uniquement, via db reset)
docs/              LiveKit, Sika AI, Supabase (résumés)
```

---

## Prérequis

- Node.js 24 (version déclarée par `package.json` et utilisée par la CI)
- **Docker** (Supabase local ou Mailpit pour les emails de dev)
- Comptes / clés selon usage : **Supabase**, **LiveKit**, **OpenAI** (optionnel pour Sika AI)

---

## Installation & dev local

```bash
git clone https://github.com/LordVERTON/SIKASCHOOL-website.git
cd SIKASCHOOL-website
npm install --legacy-peer-deps
cp .env.example .env.local
```

Renseigner au minimum **`AUTH_SECRET`**, **`JWT_SECRET`**, **`NEXT_PUBLIC_SUPABASE_*`**, **`SUPABASE_SERVICE_ROLE_KEY`** (voir `.env.example`).

### Supabase en local

```bash
npm run supabase:start
npm run supabase:reset    # migrations + seed.sql
```

Reporter l'URL et les clés de **cette instance locale**, obtenues avec `npm run supabase:status`, dans `.env.local`. Ce fichier est l'unique configuration locale de l'application ; ne pas créer de `.env.development.local` concurrent. `supabase:reset` efface les données locales : le réserver à une réinitialisation volontaire. Redémarrer **`npm run dev`** après modification des variables.

Le [rapport de parité du 31 décembre](docs/DEV_PROD_PARITY_2026-12-31.md) décrit les 20 migrations appliquées et le schéma applicatif comparé. `npm run supabase:check-parity` contrôle les structures sans copier de données. Les accès d'exploitation cloud sont isolés dans `.env.operations.local`, d'après `.env.operations.example`, et ne sont jamais chargés par Next.js.

Sur Vercel : Production conserve ses propres variables ; Development correspond à Docker local ; Preview ne reçoit que `NEXT_PUBLIC_PREVIEW_PUBLIC_ONLY=true`. Les previews affichent le site public, redirigent les espaces connectés et bloquent les API privées. `npm run test:preview` compile sans identifiants de services et vérifie ce comportement sur le port local 3100.

Détails migrations, `db push` cloud, dépannage : **[supabase/README.md](supabase/README.md)**.

### Stripe en développement

Avec les clés du sandbox et `STRIPE_MODE=test` dans `.env.local`, lancer `npm run stripe:listen`. Le wrapper Docker synchronise le secret du webhook local ; `npm run stripe:status` vérifie le listener et `npm run stripe:stop` l'arrête. Le portail test et les réglages live sont décrits dans [le guide Stripe](docs/STRIPE_SETUP.md). Les previews publiques ne reçoivent aucune variable Stripe.

### Emails en dev (Mailpit)

Le projet **ne** lance **pas** Mailpit avec `npm run dev`. À part :

```bash
npm run mailpit
npm run mailpit:down
```

Par defaut en developpement, l'app utilise SMTP/Mailpit (`127.0.0.1:1025`) meme si une cle Resend existe. Configurez au besoin :

```bash
MAIL_PROVIDER=smtp
MAIL_FROM_EMAIL="SikaSchool <noreply@sikaschool.com>"
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
ADMIN_NEW_STUDENT_NOTIFY_EMAILS=sikaschoolservice@gmail.com,mbouza.ruudy@gmail.com,dan.verton@pm.me
```

### Temps reel en dev (Mercure)

Le projet publie des evenements Mercure apres les changements de messages, notifications et seances. En local :

```bash
npm run mercure
```

Variables a ajouter dans `.env.local` :

```bash
NEXT_PUBLIC_MERCURE_URL=http://localhost:3001/.well-known/mercure
MERCURE_URL=http://localhost:3001/.well-known/mercure
MERCURE_JWT_SECRET=dev-mercure-secret
```

Le hub local est configure en abonnements anonymes et les payloads ne contiennent que des signaux de rafraichissement. En production, utilisez un secret fort et exposez `NEXT_PUBLIC_MERCURE_URL` vers votre hub HTTPS.

Supabase local expose aussi une UI mail sur un port dedie (`supabase status`).

### Emails en prod (Resend)

En production, l'app utilise Resend par defaut. Variables attendues :

```bash
MAIL_FROM_EMAIL="SikaSchool <noreply@sikaschool.com>"
RESEND_API_KEY=...
ADMIN_NEW_STUDENT_NOTIFY_EMAILS=sikaschoolservice@gmail.com,mbouza.ruudy@gmail.com,dan.verton@pm.me
```

### Lancer l’app

```bash
npm run dev          # https://localhost:3000
npm run build && npm run start   # prod locale
```

Le script `dev` utilise `next dev --experimental-https`. Next.js genere un certificat local auto-signe et le reutilise aux prochains demarrages. C'est utile pour tester les cookies `Secure`, OAuth, LiveKit, service workers et les APIs navigateur qui demandent un contexte securise.

Avec un certificat auto-signe, le navigateur peut afficher un avertissement de securite au premier acces. C'est normal en developpement local.

### Ouvrir le localhost sur un telephone mobile

Le telephone ne peut pas ouvrir `localhost`, car `localhost` pointe vers le telephone lui-meme. Il faut utiliser l'adresse IP locale du PC.

1. Connecter le PC et le telephone au meme reseau Wi-Fi.
2. Lancer Next.js en mode accessible sur le reseau :

```bash
npm run dev -- -H 0.0.0.0
```

3. Recuperer l'adresse IP locale du PC :

```powershell
ipconfig
```

Chercher l'adresse IPv4 de la carte **Wi-Fi**. Sur ce poste, l'adresse a utiliser est :

```text
172.20.10.3
```

Ne pas utiliser :

- `10.2.0.2` : adresse ProtonVPN ;
- `172.31.144.1` : adresse WSL / Hyper-V.

4. Sur le telephone, ouvrir dans le navigateur :

```text
https://172.20.10.3:3000
```

Si la page ne charge pas :

- verifier que le PC et le telephone sont bien sur le meme Wi-Fi ;
- accepter l'autorisation du pare-feu Windows pour Node.js / Next.js ;
- couper temporairement le VPN si le telephone n'arrive pas a joindre le PC ;
- verifier que l'adresse `Network` affichee par `npm run dev` correspond bien a la carte Wi-Fi, ici `https://172.20.10.3:3000` ;
- eviter les reseaux invites ou partages de connexion qui bloquent parfois les appareils entre eux.

---

## Variables d’environnement

Modèle complet : **`.env.example`**. En bref :

| Zone | Variables typiques |
|------|-------------------|
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| Session | `JWT_SECRET` (obligatoire) |
| LiveKit | `NEXT_PUBLIC_LIVEKIT_SERVER_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` |
| Sika AI | `OPENAI_API_KEY`, `SIKA_AI_MODEL` (optionnel) |
| Email | `MAIL_PROVIDER`, `MAIL_FROM_EMAIL`, `ADMIN_NEW_STUDENT_NOTIFY_EMAILS`, Resend ou SMTP/Mailpit |

Sans `OPENAI_API_KEY`, l’UI Sika AI reste chargée mais l’API renvoie un message d’indisponibilité contrôlé.

---

## Schéma base de données

Définition : **`supabase/migrations/`** (baseline `20260101120000_initial_schema.sql` + migrations suivantes).  
Tables centrales : `users`, `students`, `tutors`, `sessions`, `notifications`, `message_threads` / `messages`, paiements / crédits Stripe, `ai_tutor_conversations` / `ai_tutor_messages`.

---

## Scripts npm

| Commande | Rôle |
|----------|------|
| `npm run dev` | Next.js en développement |
| `npm run mailpit` | Démarre Mailpit (Docker Compose) pour SMTP local |
| `npm run mailpit:down` | Arrête Mailpit (Docker Compose) |
| `npm run mercure` / `npm run mercure:down` | Démarre / arrête le hub Mercure local |
| `npm run lint` / `npm run type-check` | Qualité |
| `npm test` | Tests de régression catalogue, auth, permissions, statuts et webhook |
| `npm run test:db` | Tests Stripe transactionnels sur le conteneur Supabase local ; fixtures temporaires nettoyées |
| `npm run test:access-db` | Recette TECH-006 : migrations, permissions, RLS et concurrence dans un PostgreSQL 17 temporaire ; Docker requis |
| `npm run test:webhook-local` | Webhook HTTP signé synthétique → RPC → ledger/solde sur le serveur et Supabase locaux, sans appel à Stripe |
| `npm run test:browser` | Recette locale sur `https://localhost:3000`, captures dans `artifacts/roadmap-2026-11/` ; comptes de test locaux nettoyés |
| `npm run supabase:types` | Génère les types TS depuis Supabase local |
| `npm run security:check` | Audit npm via script |

Pour la recette navigateur, installer Chromium avec `npx playwright install chromium`,
ou définir `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` vers un navigateur de test déjà installé.
Le script refuse les URLs d'application ou de Supabase distantes. Les envois du formulaire
de récupération sont interceptés ; seuls l'authentification et le contrôle DB sont réels,
sur des comptes temporaires de Supabase local. Aucune campagne ni transaction Stripe n'est lancée.

La CI `.github/workflows/quality.yml` vérifie lint, tests, build et types sous Node 24.
Son exécution distante reste à observer après ouverture d'une PR ; configurer la protection
de branche pour rendre ce contrôle obligatoire. Les tests DB/navigateur restent locaux
dans ce premier pipeline.

---

## Documentation

- [docs/roadmap.md](docs/roadmap.md) — Priorités, backlog d'exécution et [analyse STRIDE intégrée](docs/roadmap.md#analyse-stride)
- [docs/SIKA_AI_TUTOR.md](docs/SIKA_AI_TUTOR.md) — Sika AI  
- [docs/LIVEKIT_SETUP.md](docs/LIVEKIT_SETUP.md) — LiveKit  
- [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) — Pointeur Supabase  
- [supabase/README.md](supabase/README.md) — Migrations, `db reset`, cloud  
- [SECURITY.md](SECURITY.md)

---

## Déploiement

Variables d’environnement à reporter sur l’hébergeur (ex. Vercel). Instances Supabase et LiveKit **production** distinctes du local. Domaine + HTTPS gérés par l’hébergeur.

---

## Licence & crédits

Template de base **Solid** (Next.js Templates) ; personnalisations SikaSchool — voir `LICENSE`. Remerciements : [SikaSchool](https://www.sikaschool.com/), [LiveKit](https://livekit.io/), [Supabase](https://supabase.com/), [LangChain](https://js.langchain.com/) / [OpenAI](https://openai.com/).
