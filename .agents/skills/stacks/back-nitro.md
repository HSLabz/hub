# Skill : Back-End Nitro (Nuxt Server)

## 1. Structure du dossier `server/`
- `server/api/` : Endpoints HTTP uniquement (routage basé sur les fichiers + suffixe de méthode : `index.get.ts`, `[id].patch.ts`).
- `server/services/` : Logique métier pure et orchestration, réutilisable entre plusieurs endpoints.
- `server/repositories/` : Accès base de données isolé (Drizzle/Prisma).
- `server/utils/` : Helpers auto-importés (validation, auth, client DB, formatage d'erreurs).
- `server/middleware/` : Uniquement pour le traitement transverse léger (ex: attacher le contexte utilisateur). Ne jamais y retourner de réponse pour bloquer une route spécifique (utiliser un helper `requireAuth(event)` dans le handler).

## 2. Validation & Typage des Endpoints
- **Validation systématique** : Valider `body`, `query` et `params` avec Zod via `readValidatedBody`, `getValidatedQuery` et `getValidatedRouterParams`.
- **Contrats partagés** : Placer les schémas Zod et types DTO dans `shared/types/` pour qu'ils soient consommés à l'identique par le Front et le Back.

## 3. Gestion d'Erreurs
- **Erreurs HTTP normalisées** : Utiliser `createError({ statusCode, statusMessage, data: { code, details } })` pour respecter le format d'erreur du contrat API.
- **Catch propre** : Ne jamais laisser une erreur BDD brute (ex: contrainte unique PostgreSQL) remonter telle quelle au client ; la traduire en `409 Conflict` ou `400 Bad Request`.

## 4. Interdictions strictes
- Ne jamais écrire de requêtes SQL/ORM directement dans un fichier `server/api/*.ts` si la logique dépasse un CRUD trivial : déléguer à `server/services/` et `server/repositories/`.
- Ne jamais exposer `useRuntimeConfig()` (clés privées) au client : uniquement `runtimeConfig.public` pour les valeurs non sensibles.
- Ne jamais muter d'état global en mémoire dans Nitro (incompatible avec le serverless et le multi-instance).