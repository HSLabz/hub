# Project Brief : The Social Manager

## 1. Objectif & Vision
- **Description** : Cockpit privé partagé conçu pour un duo de créateurs de contenu **Athlétisme & Sport** afin de piloter l'ensemble de leur production sur Instagram (Reels/Posts), TikTok et à terme YouTube. L'application centralise le pipeline de vidéos, le planning éditorial, les sessions de tournage/rushs terrain, le suivi budgétaire du matériel partagé et les objectifs de croissance.
- **Utilisateurs cibles** : Les 2 co-fondateurs (l'utilisateur et son associé), sur desktop (préparation, montage, planning, finances) et sur mobile (check-list de plans et matos au bord de la piste).

## 2. Rôles & Authentification
- **Authentification requise** : Oui (accès privé au cockpit du duo, sans inscription publique ouverte).
- **Méthode d'auth** : Email + mot de passe avec cookie de session HTTP-only signé (hash scrypt/argon2 ou crypto Node natif). Comptes des 2 co-fondateurs pré-provisionnés via seed (et modifiables en profil).
- **Rôles & Permissions** :
  - `Guest` : Aucun accès aux données métier (redirection vers `/login`, API retourne `401 Unauthorized`).
  - `Co-fondateur` (`FOUNDER` - 2 comptes nominatifs) : Accès complet lecture/écriture à tous les modules, avec attribution individuelle sur les vidéos, plans et dépenses matériel.

## 3. Périmètre MVP
### Inclus (Must-have)
1. **Production Vidéos & Planning Éditorial** : Pipeline Kanban/liste (`IDEA → SCRIPT → TO_SHOOT → EDITING → READY → PUBLISHED`) avec hook, script, pilier athlé/sport et assignation au duo + calendrier éditorial multi-plateformes (`INSTAGRAM_REEL`, `INSTAGRAM_POST`, `TIKTOK`, `YOUTUBE_SHORT`, `YOUTUBE_LONG`).
2. **Sessions de Tournage & Rushs terrain** : Création de séances (stade, piste, salle, extérieur) avec météo/notes, shot list de plans liés aux vidéos en cours et check-list matériel à cocher sur mobile pendant la séance.
3. **Coût du Matos & Objectifs + Dashboard Cockpit** : Inventaire matériel (`WISHLIST` vs `OWNED`), partage des dépenses entre les deux potes (`SPLIT_50_50`, `PERSONAL`, `CUSTOM`) avec calcul de balance (*qui doit combien à qui*), objectifs followers/cadence/milestones avec relevés manuels datés (`MetricSnapshot`) et tableau de bord synthétique.

### Explicitement hors scope (V1)
- Synchronisation automatique via APIs Instagram / TikTok / YouTube (relevés saisis manuellement en V1).
- Hébergement ou montage des fichiers vidéo/rushs lourds dans l'application (liens externes optionnels type Drive/Frame.io).
- Gestion avancée YouTube long-format (chapitrage, A/B miniatures) et module sponsors/facturation.
- Notifications push/email automatiques.

## 4. Stack Technique
- **Front-End** : Nuxt 3 (Vue 3 Composition API `<script setup lang="ts">`, Tailwind CSS, Lucide Icons)
- **Back-End** : Nitro (`server/` intégré à Nuxt) avec architecture en couches (`api/` → `services/` → `repositories/`) et validation Zod
- **Base de données & ORM** : SQLite local zéro-config (`data/social-manager.db`) via Drizzle ORM (schéma compatible migration PostgreSQL ultérieure)
- **Tests** : Vitest (tests unitaires domaine/services & tests d'intégration API/repositories)
- **Skills de stack actifs** :
  - `.agents/skills/stacks/typescript-strict.md`
  - `.agents/skills/stacks/front-nuxt.md`
  - `.agents/skills/stacks/back-nitro.md`
  - `.agents/skills/architecture/api-contract.md`
  - `.agents/skills/architecture/clean-boundaries.md`

## 5. Contraintes & Hébergement
- **Hébergement cible** : Exécution locale immédiate (`npm run dev` / Node.js) et déployable sur VPS / Docker / Node server avec volume persistant pour SQLite (ou migration PostgreSQL).
- **Contraintes spécifiques** : Interface bilingue/FR claire, responsive équilibré (cockpit dense sur desktop + ergonomie tactile rapide sur mobile au bord de la piste), typage strict sans `any`, contrats partagés dans `shared/types/`.
