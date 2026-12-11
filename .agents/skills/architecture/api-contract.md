# Skill : Conventions de Contrat API

## Nommage & Structure
- **URLs** : Pluralisées, en `kebab-case`, orientées ressources (ex: `GET /api/v1/editorial-items/:id`, `GET /api/v1/shoot-sessions/:id`).
- **Payloads JSON** : Toujours en `camelCase` côté requête et réponse.
- **Dates** : Format ISO 8601 UTC obligatoire (`2026-11-19T10:30:00Z`).
- **Identifiants** : Privilégier les UUID ou IDs opaques en string dans les contrats publics.

## Format de réponse standardisé
- **Liste paginée** :
  `{ "data": [...], "meta": { "total": 42, "page": 1, "limit": 20 } }`
- **Format d'erreur unique** (obligatoire pour tous les statuts 4xx/5xx) :
  `{ "error": { "code": "RESOURCE_NOT_FOUND", "message": "Message lisible", "details": [] } }`

## Codes HTTP stricts
- `200 OK` : Lecture ou mise à jour réussie.
- `201 Created` : Ressource créée (renvoyer la ressource créée).
- `204 No Content` : Suppression réussie.
- `400 Bad Request` : Erreur de validation (remplir `details` avec les champs en erreur).
- `401 Unauthorized` : Non authentifié.
- `403 Forbidden` : Authentifié mais sans permission.
- `404 Not Found` : Ressource introuvable.
- `409 Conflict` : Conflit d'état (ex: email déjà utilisé).