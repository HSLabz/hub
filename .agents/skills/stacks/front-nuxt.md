# Skill : Front-End Nuxt (Vue 3 / TypeScript)

## 1. Structure & Architecture
- **Composition API uniquement** : Toujours utiliser `<script setup lang="ts">`. Aucune Options API.
- **Découpage par responsabilité** :
  - `pages/` : Routage, meta (`definePageMeta`, `useSeoMeta`) et assemblage de haut niveau. Aucune logique métier lourde.
  - `components/` : Composants UI découplés (props in, emits out). Préfixer les composants métier par domaine si le projet grandit (ex: `components/editorial/VideoCard.vue`, `components/gear/GearItemRow.vue`).
  - `composables/` : Logique réactive réutilisable (`useXxx.ts`). Un composable ne retourne que ce dont l'appelant a besoin.
  - `stores/` : État global partagé uniquement (Pinia). Ne pas mettre d'état local ou de données de page jetables dans un store.
  - `utils/` : Fonctions pures sans réactivité Vue (formatage, calculs, helpers).

## 2. Data Fetching & SSR (Règle critique)
- **Chargement initial (SSR-safe)** : Toujours utiliser `useFetch` ou `useAsyncData` dans `<script setup>` pour éviter les doubles requêtes (serveur + client) et les erreurs d'hydratation.
- **Actions utilisateur (POST/PUT/DELETE ou clics)** : Utiliser `$fetch` (jamais `useFetch` dans un event handler).
- **Clés uniques** : Toujours fournir une clé explicite à `useAsyncData` quand les paramètres sont dynamiques.
- **Client API centralisé** : Encapsuler `$fetch` dans un plugin ou un composable dédié (ex: `useApi()`) qui gère `baseURL`, headers d'auth et normalisation des erreurs. Jamais d'URLs en dur dans les composants.
- **États obligatoires** : Exploiter `status` (`pending`, `error`, `success`) et `data` pour gérer systématiquement Loading, Empty, Error et Success.

## 3. Réactivité & État
- **État partagé SSR** : Utiliser `useState` (ou Pinia) plutôt qu'un `ref()` global hors fonction (un `ref()` au niveau module fuit entre les requêtes SSR de différents utilisateurs).
- **Props & Emits typés** : Utiliser les macros typées `defineProps<Props>()` (avec `withDefaults` si besoin) et `defineEmits<Emits>()`.
- **Two-way binding moderne** : Privilégier `defineModel<T>()` plutôt que le boilerplate manuel `modelValue` / `update:modelValue`.
- **Calculs dérivés** : Utiliser `computed()` plutôt que des `watch()` qui mutent un autre `ref()`. Réserver `watch()` aux vrais effets de bord (appels réseau, localStorage, synchro externe).
- **Préserver la réactivité** : Ne jamais déstructurer un store Pinia sans `storeToRefs()`.

## 4. Performance, Routing & SEO
- **Navigation** : Utiliser `<NuxtLink>` pour tous les liens internes (jamais de `<a>` pour du routing interne).
- **Code Client-Only** : Tout accès à `window`, `document` ou `localStorage` doit vivre dans `onMounted()`, derrière `import.meta.client`, ou dans un composant `<ClientOnly>`.
- **Médias & Assets** : Utiliser `<NuxtImg>` (si `@nuxt/image` est présent) avec dimensions explicites pour éviter le CLS.
- **SEO & Métadonnées** : Utiliser `useSeoMeta()` dans les pages pour les balises `<title>` et `<meta>`.

## 5. Interdictions strictes (Anti-patterns)
- Ne jamais appeler `useFetch` / `useAsyncData` à l'intérieur d'un `onMounted` ou d'un handler `@click`.
- Ne jamais muter une `prop` directement.
- Ne jamais utiliser `v-html` avec des données non sanitisées.
- Ne jamais désactiver les auto-imports manuellement en important `ref`, `computed`, `watch` si les auto-imports Nuxt sont actifs (garder la cohérence du projet).
- Ne jamais utiliser `process.client` / `process.server` (dépréciés) : utiliser `import.meta.client` / `import.meta.server`.