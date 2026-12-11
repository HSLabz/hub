# Skill : Stratégie & Standards de Tests

## Règles d'écriture
- **Structure AAA** : Chaque test suit clairement `Arrange` (préparation), `Act` (exécution), `Assert` (vérification).
- **Nommage comportemental** : Le nom du test décrit le comportement attendu, pas le nom de la fonction (ex: *"renvoie 409 si l'email existe déjà"*).
- **Tester le comportement, pas l'implémentation** : Un refactoring interne sans changement de comportement ne doit pas casser les tests.

## Gestion des Mocks
- Mocker uniquement les frontières externes (API tierces, horloge système, envoi d'emails).
- Ne jamais mocker la logique métier testée.
- Privilégier les tests d'intégration sur les flux critiques (auth, paiements, écritures BDD).

## Checklist minimale par feature
1. **Happy path** : Le scénario nominal fonctionne.
2. **Validation** : Les entrées invalides ou manquantes sont rejetées proprement.
3. **Permissions** : Un utilisateur non autorisé est bloqué (401 / 403).
4. **Edge cases** : Liste vide, valeurs nulles, doublons, limites numériques.