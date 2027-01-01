---
name: "at-debugging"
description: "Diagnostiquer une erreur reproductible ou une régression avec une hypothèse et une preuve avant de corriger."
---

Noter comportement attendu, comportement observé, environnement et commande minimale. Lire l’erreur pertinente et suivre le flux depuis l’entrée jusqu’à la frontière fautive ; comparer avec les contrats et derniers changements sans déplacer le checkout.
Formuler une hypothèse falsifiable et choisir le plus petit contrôle qui la départage. N’ajouter qu’une instrumentation locale sans secret ni donnée client ; la retirer après diagnostic. Ne pas masquer l’erreur par un catch vide, un cast global ou un contournement d’autorisation.
Corriger la cause et vérifier la reproduction puis les contrats voisins. Ajouter un test de régression si son coût et sa portée le justifient. Après deux essais sans information nouvelle, réviser l’hypothèse ou documenter le blocage, sans multiplier les changements spéculatifs.
