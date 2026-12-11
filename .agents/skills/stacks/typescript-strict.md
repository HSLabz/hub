# Skill : TypeScript Strict

## Règles de typage
- **Zéro `any`** : Utiliser `unknown` suivi d'un type guard ou d'une validation de schéma (ex: Zod).
- **Zéro assertion abusive** : Éviter `as Type` et l'opérateur `!` (non-null assertion) sauf cas documenté.
- **Contrats explicites** : Typer explicitement les paramètres et types de retour des fonctions exportées et des services.
- **Unions discriminées** : Modéliser les états métier ou UI avec des unions discriminées plutôt que des booléens multiples (ex: `{ status: 'loading' } | { status: 'error', message: string } | { status: 'success', data: T }`).

## Gestion d'erreurs
- Ne jamais laisser un bloc `catch` vide.
- Typer les erreurs capturées en `unknown` et les normaliser avant de les logger ou de les remonter.