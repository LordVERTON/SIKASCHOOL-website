---
name: "at-vercel-inspection"
description: "Diagnostiquer un build ou inspecter une configuration Vercel existante sans lancer de déploiement."
---

Confirmer le dépôt, le projet lié et l’environnement via les métadonnées existantes ; ne pas copier les variables d’environnement. Lire le script build/postbuild, la version Node et la configuration Next.js avant d’interpréter un échec.
Utiliser les outils Vercel déjà connectés pour métadonnées et logs ciblés, ou la CLI déjà authentifiée en lecture seule. Les logs peuvent contenir des données sensibles : limiter et expurger. Ne pas exécuter vercel seul, deploy, redeploy, promotion ou env pull dans une enquête.
Un build local réussi ne prouve ni le déploiement ni la santé de production. Rapporter l’environnement, la preuve et les limites. Aucun changement de domaine, secret ou service de production sans nouvelle demande explicite. Correspondances d’outils : `.agents/agent-toolkit/TOOLS.md`.
