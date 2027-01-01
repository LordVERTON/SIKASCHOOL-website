---
name: "at-next-react"
description: "Modifier pages, composants, handlers ou configuration Next.js et React dans ces trois projets."
---

Vérifier la version réellement installée et le lockfile, puis les guides locaux `node_modules/next/dist/docs/` indiqués par les consignes natives. Si absents, consulter la documentation officielle correspondant à la version et signaler la limite ; ne pas supposer les anciennes API.
Lire `.agents/agent-toolkit/PROJECT.md`. Identifier App Router/Pages Router, proxy.ts, composants client/serveur et conventions de styles existantes. Vérifier les importeurs avant de déplacer du code ; garder secrets, service-role et intégrations privées côté serveur. Les contrôles visuels ne remplacent pas une autorisation dans le handler.
Réutiliser les composants et contrats du projet, préserver accessibilité, loading/empty/error, locales et rendu responsive. Ne pas modifier l’architecture ou les dépendances sans lien avec la demande. Choisir les scripts réels de lint, types et tests ; vérifier les interactions par le navigateur local lorsque le changement est visuel.
