# Workflow : Kickoff Projet

## Objectif
Recueillir le contexte métier, visuel et technique d'un nouveau projet avant toute écriture de code, puis générer les deux fichiers de contexte permanents dans `.agents/context/`.

## Règles d'entretien
- Pose les questions **un bloc à la fois** (jamais les 3 blocs dans le même message).
- Propose toujours une option par défaut pragmatique si l'utilisateur hésite.
- Attends la réponse de l'utilisateur avant de passer au bloc suivant.
- À la fin du Bloc 3, génère les deux fichiers ci-dessous dans `.agents/context/` et demande validation.

---

## Bloc 1 : Produit & Scope
1. Quel est l'objectif principal de l'application en 2 phrases ?
2. Quels sont les rôles utilisateurs (ex: invité, utilisateur, admin) ?
3. Faut-il un système d'authentification (login/inscription, OAuth, ou accès libre) ?
4. Quelles sont les 3 fonctionnalités indispensables du MVP (et ce qui est explicitement hors scope) ?

## Bloc 2 : Design & Charte Graphique
1. As-tu une direction visuelle (minimaliste, SaaS moderne, dark mode par défaut) ?
2. Quelles sont les couleurs principales (Primary, Secondary, Background, Surface, Text, Error/Success) ?
3. Quelle typographie et quelle librairie UI / CSS utilises-tu (ex: Tailwind, Nuxt UI, CSS maison) ?
4. Support cible : Desktop-first, Mobile-first ou Responsive équilibré ?

## Bloc 3 : Technique & Contraintes
1. Stack Front-End et Back-End retenue ?
2. Base de données et ORM envisagés ?
3. Contraintes particulières (hébergement, SEO, temps réel, i18n, performances) ?

---

## Livrable 1 : Générer `.agents/context/project-brief.md`

Remplis et écris ce template dans `.agents/context/project-brief.md` :

```markdown
# Project Brief : [Nom du Projet]

## 1. Objectif & Vision
- **Description** : [Résumé en 2 phrases]
- **Utilisateurs cibles** : [Qui utilise l'application ?]

## 2. Rôles & Authentification
- **Authentification requise** : [Oui / Non]
- **Méthode d'auth** : [JWT / Session / OAuth / Aucune]
- **Rôles & Permissions** :
  - `Guest` : [Accès]
  - `User` : [Accès]
  - `Admin` : [Accès]

## 3. Périmètre MVP
### Inclus (Must-have)
1. [Fonctionnalité 1]
2. [Fonctionnalité 2]
3. [Fonctionnalité 3]

### Explicitement hors scope (V1)
- [À ne pas développer maintenant]

## 4. Stack Technique
- **Front-End** : [ex: Nuxt 3, Vue 3, TypeScript]
- **Back-End** : [ex: NestJS / Nitro]
- **Base de données & ORM** : [ex: PostgreSQL + Prisma / Drizzle]
- **Skills de stack actifs** :
  - `skills/stacks/typescript-strict.md`
  - `skills/stacks/[front-xxx.md]`
  - `skills/stacks/[back-xxx.md]`

## 5. Contraintes & Hébergement
- **Hébergement cible** : [ex: Docker, Vercel, VPS, GCP]
- **Contraintes spécifiques** : [SEO, i18n, temps réel, RGPD...]
```

---

## Livrable 2 : Générer `.agents/context/design-system.md`

Remplis et écris ce template dans `.agents/context/design-system.md` :

```markdown
# Design System : [Nom du Projet]

## 1. Direction Visuelle
- **Ambiance** : [ex: Minimaliste, SaaS moderne, Dark mode par défaut]
- **Mode** : [Light only / Dark only / Toggle Light & Dark]
- **Cible prioritaire** : [Desktop-first / Mobile-first / Responsive équilibré]

## 2. Palette de Couleurs
- **Primary** : `[#HEX]` (CTA, actions principales)
- **Secondary** : `[#HEX]` (Accents, actions secondaires)
- **Background** : `[#HEX]` (Fond de page)
- **Surface / Card** : `[#HEX]` (Cartes, modales, inputs)
- **Text Primary** : `[#HEX]`
- **Text Muted** : `[#HEX]`
- **Border** : `[#HEX]`
- **Sémantique** : Success `[#HEX]` | Warning `[#HEX]` | Error `[#HEX]`

## 3. Typographie
- **Titres** : [ex: Plus Jakarta Sans]
- **Corps** : [ex: Inter]
- **Code / Chiffres** : [ex: JetBrains Mono, tabular-nums]

## 4. Librairie UI & Styling
- **Framework CSS / Lib** : [ex: Tailwind CSS, Nuxt UI, PrimeVue]
- **Border Radius** : [ex: `rounded-lg` cartes, `rounded-md` boutons/inputs]
- **Élévation** : [ex: Flat avec bordures fines 1px / Ombres douces]

## 5. Conventions UI obligatoires
- Boutons d'action asynchrone : état de chargement (spinner + disabled).
- Formulaires : erreurs de validation affichées directement sous le champ concerné.
- Feedbacks globaux : Toasts non bloquants.
```