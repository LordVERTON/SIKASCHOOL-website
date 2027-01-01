---
name: "at-playwright-checks"
description: "Vérifier un parcours visuel ou une interaction locale avec Playwright déjà installé et des effets réseau maîtrisés."
---

Lire le script navigateur existant et `.agents/agent-toolkit/PROJECT.md` avant de choisir la commande. Vérifier URL locale, navigateur disponible et isolation des mutations. Ne pas installer de navigateur ou serveur MCP sans demande.
Préférer les scénarios réels réutilisables ; tester desktop/mobile/clavier selon le changement. Intercepter les envois contact, paiement, notification et autres écritures avec des réponses synthétiques. Des tests déjà nommés browser ou smoke peuvent créer des fixtures en base : ne pas les lancer pour une simple inspection.
Capturer uniquement les écrans et erreurs nécessaires sans compte réel, cookie, secret ou donnée client. Ne pas désactiver globalement TLS ; une exception de certificat localhost doit rester limitée au contexte de test. Rapporter entrée, assertions, erreurs et limites. Si Playwright MCP manque, utiliser l’API/CLI existante dans le projet ; ne pas prétendre avoir testé l’interface.
