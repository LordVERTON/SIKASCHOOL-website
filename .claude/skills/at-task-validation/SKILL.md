---
name: "at-task-validation"
description: "Réaliser une tâche autorisée et choisir des vérifications adaptées aux scripts réels et aux effets de bord du projet."
---

Lire `.agents/agent-toolkit/PROJECT.md` et package.json ; vérifier les scripts actuels avant exécution. Définir le résultat observable et la cible locale, relever l’état Git initial et préserver le travail existant.
Faire une modification limitée à l’objectif, puis vérifier par le point d’entrée réellement utilisé. Commencer par les tests ciblés pertinents ; étendre à lint, types, suite ou build quand les contrats et risques le demandent. Inspecter le script avant de supposer qu’un test est sans effet externe. Build, postbuild et typecheck peuvent créer des fichiers.
Ne pas installer, réparer des dépendances ou lancer un service par réflexe. Réutiliser l’outillage existant. Ne pas exécuter de test écrivant sur une base distante, envoyant un message ou facturant un service sans autorisation explicite.
Comparer le diff et l’état final ; expliquer changements, preuves, échecs préexistants et vérifications impossibles. Une commande préparée n’est pas un test exécuté.
