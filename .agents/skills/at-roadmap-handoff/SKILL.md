---
name: "at-roadmap-handoff"
description: "Mettre à jour la roadmap existante ou préparer une passation compacte entre agents sans exporter la conversation."
---

Lire la source de vérité indiquée dans `.agents/agent-toolkit/PROJECT.md` ; garder les identifiants, priorités et critères existants. Ne pas créer de second backlog ; les audits, archives et recettes sont des preuves liées depuis la roadmap. Cocher uniquement ce qui est établi, en distinguant local et production.
Pour une passation, utiliser `.agents/agent-toolkit/HANDOFF.template.md` et renseigner but, fichiers touchés, décisions, commandes et résultats réellement obtenus, reste et blocages. Indiquer dépôt/branche/HEAD et éventuel worktree pour éviter une reprise au mauvais endroit.
Le fichier de passation de travail est `docs/HANDOFF.local.md`, créé seulement si utile. N’y mettre que du contexte technique expurgé ; ne pas exporter le chat, les données client, les secrets ou de longues sorties. Vérifier son contenu avant tout ajout Git. Mettre à jour la roadmap existante seulement dans le périmètre autorisé.
