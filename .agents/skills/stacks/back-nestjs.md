# Skill : Back-End NestJS (TypeScript / Architecture Modulaire)

## 1. Architecture & Découpage par Module
- **Découpage vertical par domaine** : Un module = un domaine métier (`users/`, `editorial/`, `rushes/`, `gear/`, `goals/`, `auth/`). Éviter les dossiers globaux fourre-tout (`controllers/`, `services/`).
- **Séparation stricte des couches dans chaque module** :
  - `domain/` : Entités métier, value objects, interfaces de repositories (ports) et erreurs métier. Zéro import NestJS ou ORM ici.
  - `application/` : Cas d'usage (Use Cases / Services applicatifs) qui orchestrent la logique métier.
  - `infrastructure/` : Implémentations des repositories (Prisma/TypeORM/Drizzle), clients externes, mappers.
  - `presentation/` (ou `http/`) : Contrôleurs, DTOs, Guards, Pipes.
- **Injection de dépendances** : Injecter les repositories via des tokens/interfaces plutôt que des classes concrètes pour garder le domaine testable.

## 2. Contrôleurs, DTOs & Validation
- **Contrôleurs ultra-minces** : Un contrôleur reçoit la requête, valide le DTO, appelle un Use Case et retourne un DTO de réponse. Aucune logique métier ni accès BDD.
- **Validation globale stricte** : Utiliser `ValidationPipe` global avec `whitelist: true`, `forbidNonWhitelisted: true` et `transform: true` (ou un pipe Zod équivalent).
- **DTOs dédiés** : Ne jamais exposer directement une entité BDD ou un modèle ORM en réponse HTTP. Toujours mapper vers un Response DTO explicite (évite les fuites de champs sensibles comme `passwordHash`).

## 3. Gestion d'Erreurs & Logging
- **Erreurs métier typées** : Le domaine lève des erreurs métier propres (ex: `VideoNotFoundError`, `GearItemNotFoundError`, `EmailAlreadyUsedError`), jamais des `HttpException` NestJS.
- **Exception Filter global** : Un filtre global traduit les erreurs métier en réponses HTTP conformes au contrat API (`{ error: { code, message, details } }`) et masque les stack traces en production.
- **Logging structuré** : Logger les erreurs 5xx avec contexte (requestId, userId, action) sans jamais logger de secrets, tokens ou mots de passe.

## 4. Base de Données & Sécurité
- **Transactions explicites** : Toute opération modifiant plusieurs agrégats ou tables critiques doit être encapsulée dans une transaction.
- **Requêtes optimisées** : Éviter les requêtes N+1 (utiliser des jointures ou du batching). Paginer systématiquement les endpoints de liste.
- **Guards & Permissions** : Authentification (JWT/Session) et autorisation (RBAC/Ownership) gérées par Guards dédiés, jamais par des `if` manuels éparpillés dans les services.

## 5. Interdictions strictes
- Ne jamais importer `Request` ou `Response` d'Express/Fastify dans un service métier.
- Ne jamais utiliser `forwardRef()` pour contourner une dépendance circulaire : revoir le découpage des modules ou passer par un événement.
- Ne jamais faire de requêtes SQL/ORM directement depuis un contrôleur ou contourner la couche repository.