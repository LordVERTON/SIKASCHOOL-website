---
name: "at-supabase-rls"
description: "Examiner ou faire évoluer schéma, accès Supabase, autorisation et policies RLS de DANEMO ou SIKASCHOOL."
---

Lire les consignes natives supabase/AGENTS.md si présentes, les migrations concernées et les accès DB côté application. Distinguer identité, rôle applicatif, privilèges SQL et RLS ; service-role contourne RLS et exige une autorisation serveur explicite.
Pour un audit, privilégier les migrations versionnées et métadonnées autorisées ; ne pas lire de lignes client. Toute nouvelle table ou opération sensible doit avoir une décision RLS explicite et des tests de refus pour anon, utilisateur d’autrui et rôles autorisés. Vérifier search_path et droits EXECUTE des fonctions sensibles.
Ne pas éditer une migration appliquée ; préparer un nouveau fichier et les types/contrats affectés. Seeds synthétiques uniquement. Pas de reset, push, link, seed ou migration distante sans demande explicite et cible confirmée. Utiliser uniquement les connexions existantes ; ne pas demander de jeton. Les commandes de statut peuvent afficher des clés : ne pas en recopier la sortie brute.
Voir `.agents/agent-toolkit/TOOLS.md` seulement si une vérification d’outil est nécessaire.
