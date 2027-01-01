---
name: "at-targeted-search"
description: "Trouver les fichiers et conventions utiles dans un dépôt avant une modification ou une enquête ciblée."
---

Partir du dépôt réellement ouvert : `git status --short --branch`, `git worktree list --porcelain`, puis `git ls-files` avec des motifs précis. Lire AGENTS.md racine et les consignes des répertoires concernés. Ne pas suivre un autre checkout parce que son nom ressemble au projet.
Utiliser `rg --files` pour localiser, puis `rg -n --max-count 12 -g <motif> <terme> <répertoire>` pour comprendre. Ajouter `--hidden` seulement pour les dossiers de configuration nécessaires. Exclure node_modules, .git, .next et sorties générées. Lire une portion autour des résultats, puis importeurs, contrats et tests pertinents. Si rg manque, utiliser git ls-files et Select-String sur les fichiers identifiés.
Ne pas scanner les secrets ou les données client. Résumer les chemins et éléments établis ; réutiliser cette carte au lieu de recommencer une exploration globale.
