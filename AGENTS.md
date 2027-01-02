<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
- Lire le [guide de contribution](docs/CONTRIBUTING.md) pour le périmètre concerné et respecter les consignes imbriquées.
- Préserver le travail local. Commit, push, déploiement et écritures distantes exigent une demande explicite.
- Garder secrets et données privées hors des outils IA. Suivre [SECURITY.md](SECURITY.md) et le [runbook DB](docs/DATABASE_OPERATIONS.md) pour les migrations.
- Lire [PROJECT.md](.agents/agent-toolkit/PROJECT.md) avant code, tests ou roadmap. Charger seulement les skills et références utiles.

<!-- BEGIN:agent-toolkit -->
## Socle partagé agent-toolkit

- Agir dans le dépôt et le worktree réellement choisis. Préserver modifications, index, branches et historique existants ; ne pas interrompre un autre agent. Ne pas stasher, rebaser, committer, pousser ou déployer sans demande correspondante.
- Lire les consignes natives applicables, y compris les AGENTS.md imbriqués. En cas de contradiction, préserver le travail et signaler le point précis avant l’action concernée.
- Charger seulement les skills pertinents de `.agents/skills/at-*` (Claude : copies `.claude/skills/at-*`). Ne pas lire toutes les références au démarrage.
- Avant une tâche de code, tests ou roadmap, lire `.agents/agent-toolkit/PROJECT.md` et les scripts package.json concernés. Utiliser l’outillage déjà configuré ; adapter à ses capacités réelles et signaler les absences.
- Rechercher par chemins/motifs ciblés (rg/git ls-files), lire par portions, limiter les logs et réutiliser les résultats. Éviter scans, doublons et sous-agents inutiles ; déléguer seulement si explicitement autorisé. Après deux essais sans nouvelle preuve, réviser l’approche et signaler le blocage.
- Tester l’entrée réellement utilisée : contrôles ciblés puis suite appropriée. Les coûts ne justifient jamais de sacrifier sécurité, exactitude ou tests nécessaires ; aucun gain chiffré sans mesure.
- Secrets et données privées : ne pas lire/transmettre .env*, clés, dumps ou fichiers MCP secrets, ni données client/famille. Utiliser métadonnées et données synthétiques. Ne pas activer d’intégration, demander de jeton ou télécharger de script non examiné.
- Freebuff envoie code/messages aux modèles cloud : aucun secret ni fichier sensible, aucune donnée client ; aucun modèle entraînant sur des données privées. Vérifier les conditions actuelles avant utilisation ; sans garantie suffisante, suspendre l’envoi concerné. Ces consignes ne sont pas un contrôle technique d’exclusion.
- Ne pas lancer un test, une migration, un paiement ou une notification sur une cible réelle par supposition. Les lectures distantes restent limitées aux outils existants autorisés et aux métadonnées nécessaires.
- Pour finir : résultat, fichiers, preuves/tests réellement exécutés, limites et reste. Roadmap unique indiquée dans PROJECT.md ; modèle de passation et carte des outils dans `.agents/agent-toolkit/`, à ouvrir seulement si utile.
<!-- END:agent-toolkit -->
