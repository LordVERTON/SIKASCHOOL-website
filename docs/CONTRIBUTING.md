# Contribuer à SikaSchool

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

## Next.js

Consulter le guide de la version installée dans `node_modules/next/dist/docs/` avant de toucher au code Next.js, notamment pour les API et conventions dépréciées. Dans un monorepo, le paquet peut se trouver au-dessus de la racine du projet. Conserver le bloc géré dans `AGENTS.md`. `next dev` le réinsère et le synchronise via `node_modules/next/dist/server/lib/generate-agent-files.js`.

## Sécurité et migrations

- Appliquer les règles de [sécurité](../SECURITY.md), les consignes Supabase et les étapes de sauvegarde et de vérification des runbooks [Supabase](../supabase/README.md) et [exploitation DB](DATABASE_OPERATIONS.md).
- Confirmer la cible et l’autorisation avant toute migration. Contrôler l’historique, la sauvegarde et le dry-run, puis vérifier le résultat. La migration des rôles `20270102130000_explicit_tutor_roles.sql` attend la décision de Dan.
- Suivre les tâches et leurs preuves dans la [roadmap](roadmap.md).

## Commit et push depuis Windows

Sur `main`, passer en revue `git status --short`, puis lancer dans PowerShell ou CMD avec Git déjà authentifié :

```powershell
npm run ship -- "message de commit"
```

La commande prépare toutes les modifications avec `git add -A`, vérifie TypeScript, crée le commit et pousse `main` vers `origin`. Un message vide donne `chore: mettre à jour le dépôt`. Un index vide arrête la commande avant tout push. Un push sur le dépôt GitHub déclenche Vercel.

En cas d’échec TypeScript, les modifications restent dans l’index. Si le commit a été créé mais que le push échoue, résoudre le problème puis relancer `git push origin main`.
