# Workflow : Feature Loop (Chaînage Multi-Agents)

## Objectif
Orchestrer le développement complet d'une feature de bout en bout en enchaînant les agents spécialisés avec des portes de validation strictes.

## Prérequis
- Vérifier que `.agents/context/project-brief.md` et `.agents/context/design-system.md` existent.
- Si absents : stopper ce workflow et exécuter `.agents/workflows/kickoff.md` d'abord.

---

## Étape 1 : Spécification (Agent `architect/agent.md`)
- **Action** : Charger `.agents/agents/architect/agent.md` en Mode Feature.
- **Entrée** : La demande utilisateur.
- **Livrable** : Générer `.agents/work/SPEC.md` (contrat d'interface, plan Back, plan Front, critères d'acceptation).
- **Porte de validation (Humain)** : Présenter un résumé court de `SPEC.md` à l'utilisateur et attendre un `OK` avant de lancer le code (évite de coder dans la mauvaise direction).

---

## Étape 2 : Implémentation (Agents `backend-dev/agent.md` et `implementer/agent.md`)
- **Ordre** :
  - Si la feature touche le Back et le Front : exécuter `backend-dev/agent.md` puis `implementer/agent.md` (ou en parallèle si le contrat dans `SPEC.md` est déjà figé).
  - Si la feature est uniquement Front ou uniquement Back : ne lancer que l'agent concerné.
- **Condition de sortie** : Chaque agent mobilisé doit renvoyer le statut `READY_FOR_REVIEW`.

---

## Étape 3 : Code Review (Agent `reviewer/agent.md`)
- **Action** : Charger `.agents/agents/reviewer/agent.md` et auditer tous les fichiers modifiés à l'Étape 2 par rapport à `SPEC.md`.
- **Routage selon le verdict** :
  - Si `APPROVED` : passer à l'Étape 4.
  - Si `CHANGES_REQUESTED` : renvoyer uniquement les items `[BLOQUANT]` à l'agent concerné (`backend-dev/agent.md` ou `implementer/agent.md`), puis relancer l'Étape 3.
- **Garde-fou** : Maximum **2 allers-retours** Review / Correction. Au 3e blocage, stopper et escalader à l'utilisateur.

---

## Étape 4 : Validation & Tests (Agent `tester/agent.md`)
- **Action** : Charger `.agents/agents/tester/agent.md`, écrire et exécuter les tests couvrant tous les critères d'acceptation de `SPEC.md`.
- **Routage selon le verdict** :
  - Si `QA_PASSED` : passer à l'Étape 5.
  - Si `QA_FAILED` : renvoyer le scénario de reproduction à l'agent responsable (`backend-dev/agent.md` ou `implementer/agent.md`), corriger, puis relancer uniquement l'Étape 4 (ou l'Étape 3 si le correctif est structurel).
- **Garde-fou** : Maximum **2 allers-retours** QA / Correction. Au 3e échec, stopper et escalader à l'utilisateur.

---

## Étape 5 : Clôture
Produire un récapitulatif final pour l'utilisateur :
1. **Résumé de la feature implémentée**
2. **Fichiers créés / modifiés** (Back, Front, Tests)
3. **Résultats** : Verdict Review (`APPROVED`) + Verdict QA (`QA_PASSED`)
4. **Actions manuelles éventuelles** (ex: lancer une migration, ajouter une variable d'environnement)