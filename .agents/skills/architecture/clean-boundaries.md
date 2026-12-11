# Skill : Frontières d'Architecture & Séparation des Responsabilités

## Principes directeurs
- **Domaine isolé** : La logique métier ne doit jamais dépendre directement du framework web, de l'ORM ou de la couche HTTP.
- **Sens des dépendances** : L'infrastructure (contrôleurs, repositories, clients API) dépend du domaine. Jamais l'inverse.
- **Fonctions courtes et lisibles** : Une fonction = une responsabilité. Privilégier les *early returns* plutôt que les `if/else` imbriqués.

## Règles Back-End
- **Contrôleurs minces** : Un contrôleur valide l'entrée, appelle un cas d'usage / service métier, et formate la réponse HTTP. Aucune règle métier dedans.
- **Accès données encapsulé** : Les requêtes SQL/ORM vivent uniquement dans les repositories. Jamais de requête directe depuis un contrôleur.
- **Validation aux frontières** : Toute donnée entrante (body, params, query, webhooks) est validée par schéma avant d'entrer dans le domaine.

## Règles Front-End
- **Composants stupides vs intelligents** : Séparer les composants d'affichage pur (props in, events out) de la logique d'état et des appels API (composables / hooks / stores).
- **Couche API dédiée** : Aucun `fetch` ou appel HTTP brut dans un composant UI. Tout passe par un client typé.