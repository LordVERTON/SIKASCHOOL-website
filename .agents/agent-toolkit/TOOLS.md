# Outils : correspondances et limites

Consulter uniquement pour une tâche qui en a besoin. Les connexions Codex ne sont pas transférées à Freebuff ou Claude par une copie de skills. Ne pas copier .mcp.json, .agents/mcp.json, paramètres globaux, jetons ou variables. Cette installation ne configure aucun MCP et n’active aucun hook.

| Besoin | Outil connecté en lecture seule si disponible | Équivalent existant / solution locale | Limite |
| --- | --- | --- | --- |
| GitHub | get_repo, fetch_pr, fetch_file | git status, git diff, git log, git show ; gh repo view seulement si déjà installé/authentifié | Git local ne prouve pas la visibilité distante ; aucun fetch/push nécessaire à l’audit |
| Supabase | get_project, list_migrations, list_tables (métadonnées), get_issues | migrations versionnées ; lire node_modules/supabase/package.json pour la version ; migration list --local seulement après vérification de cible et des effets de la CLI | Même --version a tenté d’écrire une télémétrie globale sur ce poste et a été bloqué. Pas de get_publishable_keys, status brut, SQL client, reset/push/link |
| Vercel | list_projects/get_project, list_deployments, get_deployment, logs de build ciblés | vercel --version ; vercel inspect <URL> / vercel list si déjà authentifié | Aucun vercel seul, deploy, env pull, promotion, ni modification de domaine. Expurger les logs |
| Playwright | outil navigateur MCP déjà présent : lire page locale/console ciblée | scripts navigateur existants, API Playwright locale | Aucun MCP Playwright identifié dans cette session ; ne rien installer. Une interaction peut écrire : contrôler les requêtes |

Le nom exact des outils dépend du client : découvrir leurs capacités avant appel. Ne pas inventer un outil absent. Pour npm, `npm run` liste les scripts sans les exécuter ; consulter PROJECT.md et le fichier du script avant un test d’intégration.

## Agents et reprise en lecture seule

- Codex : les skills projet sont découverts dans .agents/skills entre cwd et racine Git. Dans une nouvelle session ouverte à la bonne racine, sélectionner le skill disponible ou mentionner `$at-targeted-search`. Vérifier qu’il cite le chemin effectivement lu. La session ayant créé les fichiers n’a pas forcément rechargé sa liste.
- Freebuff Desktop : documentation officielle, Settings > Skills et invocation `/name` ; les skills projet .agents/skills sont lus. Certains clients CLI exposent `/skill:<name>` : utiliser ce que propose le menu réel. Pour une session déjà ouverte, ne pas arrêter son agent : attendre son terme puis ouvrir une nouvelle conversation dans le même checkout, et sélectionner `/at-targeted-search` si proposé. Demander seulement git status, git worktree list et les métadonnées du SKILL.md, sans édition. Aucun hot reload garanti par cet audit.
- Claude Code : adaptateur .claude/skills ; CLAUDE.md importe une seule fois `@AGENTS.md`. Les fichiers CLAUDE.md existants sont conservés. Les versions récentes peuvent aussi lire AGENTS.md ; la documentation décrit la déduplication d’un import déjà chargé. Les versions et politiques d’entreprise peuvent désactiver les personnalisations : vérifier la mémoire chargée et `/at-targeted-search` dans une nouvelle session. Claude n’est ni installé ni configuré ici.
- Les worktrees n’héritent pas automatiquement des fichiers non commités. Aucune copie n’est faite dans un worktree secondaire : l’ajouter explicitement à une future configuration auditée après coordination.

## Confidentialité Freebuff

Code et messages peuvent quitter la machine. Vérifier la politique et les notices du modèle courant ; ne pas transmettre des données privées à un modèle pouvant les utiliser pour entraînement. Pas de secrets, données client, fichiers sensibles, conversation exportée ou nouvelles connexions. Les règles dans AGENTS.md ne constituent pas une barrière d’accès ; si le client ne peut pas exclure techniquement des données nécessaires à protéger, ne pas ouvrir ce contexte avec lui. La validation des modèles et exclusions dans le client reste à effectuer par l’utilisateur, sans perturber un agent actif.

## Sources officielles consultées le 2027-01-01

- https://learn.chatgpt.com/docs/build-skills — découverte .agents/skills et divulgation progressive.
- https://freebuff.com/docs/skills — Desktop, emplacement et sélection des skills.
- https://freebuff.com/perspectives/which-coding-agents-remember-my-notes-and-project-instructions-between-sessions — AGENTS.md au démarrage du chat.
- https://freebuff.com/perspectives/blog/solution-recommendation/try-freebuff-before-you-sign-up-for-an-annual-coding-agent-subscription — notices de rétention/entraînement ; vérifier le sélecteur actuel, sans figer une liste de modèles.
- https://code.claude.com/docs/en/skills — .claude/skills.
- https://code.claude.com/docs/en/memory — imports @path et déduplication AGENTS.md.

Les pages /privacy et /docs/privacy Freebuff n’étaient pas accessibles via l’outil web lors de l’audit : aucune attestation de confidentialité contractuelle n’est fournie.
