---
name: "at-security-review"
description: "Examiner un changement sensible touchant authentification, autorisation, secrets, données privées ou effets externes."
---

Relier chaque entrée non fiable à ses validations, autorisations serveur et effets ; vérifier les refus, limites, répétitions et journaux. Préserver les contrôles métier existants. Éviter les retours de stack, clés et données personnelles vers le navigateur ou les rapports.
Ne pas ouvrir ni transmettre .env*, clés PEM, dumps, fichiers MCP contenant des secrets, données de clients/familles ou exports de conversations. Préférer schémas, noms de variables et données synthétiques ; une consigne écrite ne garantit pas l’exclusion technique de ces fichiers.
Freebuff transmet du code et des messages à des modèles cloud. Ne lui donner aucun secret, fichier sensible ou donnée client ; ne pas utiliser de modèle pouvant entraîner sur du code privé. Vérifier les conditions et le sélecteur courant avant emploi ; l’absence d’avertissement n’est pas une garantie. Si la confidentialité requise n’est pas établie, suspendre l’envoi et utiliser un environnement approuvé.
Pas de nouveau jeton, autorisation, intégration, script téléchargé ou outil tiers automatiquement activé. Signaler un risque sans publier d’élément sensible ; toute rotation ou action en production reste une opération séparée autorisée.
