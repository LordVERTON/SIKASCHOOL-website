---
name: "at-code-review"
description: "Relire un diff, commit ou ensemble de fichiers demandé pour trouver des défauts concrets sans modifier le travail."
---

Délimiter la cible et sa base ; lire le diff puis les fonctions appelantes, contrats et tests nécessaires. Préserver index et fichiers. Vérifier régressions, autorisations, erreurs, concurrence, effets externes et compatibilité des données selon le changement.
Rapporter des défauts actionnables avec fichier, ligne, scénario déclencheur et conséquence. Séparer preuves et incertitudes ; ne pas inventer d’exploit ou supposer une configuration absente. Prioriser les défauts de comportement sur les préférences stylistiques. Signaler les tests manquants qui empêchent une conclusion.
Ne pas appliquer de correctif, publier de commentaire, committer ou ouvrir de PR dans une revue en lecture seule. Si aucun défaut n’est trouvé, l’indiquer avec la portée et les limites des vérifications.
