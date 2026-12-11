# SPEC — Migration Complète vers Supabase (PostgreSQL 17.12 + Supabase Auth + RLS)

**Projet** : The Social Manager (*Track & Studio*)  
**Cible Supabase** :
- Organisation : `hslab` (`ctikmzwmnhewnolsxjye`)
- Projet : `Social Manager` (`ncnnbgipvzdajfwqzuhc`)
- URL : `https://ncnnbgipvzdajfwqzuhc.supabase.co`
- Publishable Key : `sb_publishable_LwK1lX_OeuXPTQmo_vK5tA_zbIixRy6`
- Postgres : `17.12`

**Statut** : Validé pour exécution (`backend-dev` / `qa`)  
**Références** : `.agents/skills/architecture/api-contract.md`, `.agents/skills/architecture/clean-boundaries.md`, `.agents/skills/stacks/back-nitro.md`, `.agents/skills/stacks/typescript-strict.md`

---

## 1. Objectif & Scope

### Inclus
1. Remplacement complet de SQLite / `@libsql/client` / `drizzle-orm` / `drizzle-kit` par **Supabase PostgreSQL 17.12** via `@supabase/supabase-js` + `@supabase/ssr`.
2. Remplacement du système d'authentification custom (`users.passwordHash`, `sessions`, `scrypt`, cookie `sm_session`) par **Supabase Auth** (`auth.users` + `public.profiles` + cookies HTTP-only gérés par `@supabase/ssr`).
3. **Zero `service_role` / `sb_secret` au runtime** : toutes les requêtes Nitro utilisent la `publishableKey` (`sb_publishable_...`) + le JWT utilisateur issu des cookies `@supabase/ssr`, avec **RLS activée sur 100 % des tables `public`** et `REVOKE ALL` sur `anon, PUBLIC`.
4. Préservation stricte de tous les endpoints `/api/v1/*`, schémas Zod `shared/types/*`, formats de réponse (`{ data }`, `{ data, meta }`, `{ error }`) et timestamps ISO 8601 UTC (`YYYY-MM-DDTHH:mm:ss.sssZ`). Le front-end (`composables/`, `pages/`, `components/`, `middleware/`) reste 100 % inchangé.
5. Suite de tests Vitest **100 % offline** grâce à un simulateur `SupabaseClient` en mémoire (`tests/mocks/supabase-in-memory.ts`), plus vérification live sur Supabase (advisors + E2E).

### Exclus
- Aucune refonte UI/UX front-end.
- Pas d'inscription publique ouverte (cockpit privé réservé au duo `alex@socialmanager.local` & `hugo@socialmanager.local`).
- Pas de client Supabase côté navigateur (`app/` / `composables/`) : toute la communication passe par Nitro `/api/v1/*`.

---

## 2. Schéma PostgreSQL, Fonctions, Triggers, Grants & RLS

Fichier de migration : `supabase/migrations/20261211000000_initial_schema.sql`.

### 2.1 Décisions de mapping SQLite → PostgreSQL 17
| Table SQLite | Table Postgres | Notes clés |
|---|---|---|
| `users` | `public.profiles` | `id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` (pas de `gen_random_uuid()`, pas de `password_hash`). |
| `sessions` | *(Supprimée)* | Gérée nativement par `auth.sessions` + `@supabase/ssr`. |
| `content_items` | `public.content_items` | `uuid` PK, `timestamptz`, `CHECK` enums, index FK sur `assignee_id` et `created_by_id`. |
| `publication_slots` | `public.publication_slots` | `uuid` PK, `timestamptz` pour `scheduled_at` / `published_at`, `ON DELETE CASCADE` sur `content_item_id`. |
| `shoot_sessions` | `public.shoot_sessions` | `uuid` PK, `timestamptz`, index FK `created_by_id`. |
| `shot_items` | `public.shot_items` | `uuid` PK, `integer` bornés (`duration_seconds` 1..3600, `sort_order >= 0`). |
| `gear_items` | `public.gear_items` | `price_cents integer` conservé (arithmétique exacte en centimes), `payer_share_percent integer` `0..100`. |
| `shoot_gear_checks` | `public.shoot_gear_checks` | `is_checked boolean`, `gear_item_id uuid REFERENCES public.gear_items(id) ON DELETE SET NULL` + index FK. |
| `goals` | `public.goals` | Inclut `deadline timestamptz` et `completed_at timestamptz`. |
| `metric_snapshots` | `public.metric_snapshots` | `followers_count integer >= 0`, `monthly_views integer >= 0`, index FK `created_by_id`. |
| `social_network_settings` | `public.social_network_settings` | PK `platform text`, `enabled boolean`, `color_hex text` avec `CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$')`. |

Vues triées sécurisées (`WITH (security_invoker = true)`) : `public.gear_items_sorted` et `public.goals_sorted`.
Fonctions RPC atomiques (`SECURITY INVOKER`, `SET search_path = ''`) : `public.ping()`, `public.create_shoot_session_with_children()`, `public.create_shot_item()`, `public.create_shoot_gear_check()`.

---

## 3. Architecture Supabase Auth & `@supabase/ssr` dans Nitro

- Dépendances à installer : `@supabase/supabase-js`, `@supabase/ssr`.
- Dépendances/fichiers à supprimer : `@libsql/client`, `drizzle-orm`, `drizzle-kit`, `drizzle.config.ts`, `server/db/*`, `server/utils/db.ts`, `server/utils/crypto.ts`, `server/repositories/session.repository.ts`, `server/plugins/01.db-init.ts`.
- `server/utils/supabase.ts` : `getServerSupabase(event)` utilisant `createServerClient<Database>` avec `parseCookieHeader` + `serializeCookieHeader` (`httpOnly: true`, `sameSite: 'lax'`, `path: '/'`, `secure: Boolean(config.sessionCookieSecure)`).
- `server/middleware/01.auth.ts` : résout `supabase.auth.getUser()` + `public.profiles` par ID pour attacher `event.context.user` sans confiance dans `user_metadata`.
- `server/utils/services.ts` : `useServerServices(event)` instancie les dépôts et services liés au `SupabaseClient` de la requête (mémorisé sur `event.context.services`).
- Contrôleurs `server/api/v1/**/*.ts` : appellent `requireAuth(event)` puis `useServerServices(event)`.
- `GET /api/v1/health` : sonde `supabase.rpc('ping')` (accessible anonymement sans exposer aucune table).

---

## 4. Mapping Repositories & Contrats

- `toIsoUtc(ts)` dans `server/repositories/shared.ts` normalise tous les `timestamptz` PostgREST (`+00:00`) vers ISO UTC `.toISOString()`.
- `mapPostgrestError(err)` convertit `23505` -> 409, `23503` -> 404, `23514`/`22P02` -> 400, `42501`/`PGRST301` -> 401, autre -> 500.
- `escapePostgrestIlike(term)` échappe `\`, `%`, `_`, `"` pour les filtres `.or(...)` sur `content_items` et `gear_items`.
- `findDetailById` de `content_items` joint `shoot_sessions!inner(title, scheduled_at, status)` et trie côté TypeScript.
- `rushesService` valide l'UUID et l'existence de `gearItemId` (`404` si introuvable).

---

## 5. Tests Offline (`tests/mocks/supabase-in-memory.ts`) & Vérification Live

- Simulateur `SupabaseClient` en mémoire couvrant auth SSR cookies + 10 tables + 2 vues + 4 RPCs + contraintes Postgres + RLS `is_duo_member()`.
- Vérification live : `apply_migration`, `get_advisors` (`security` & `performance`), seed `alex` + `hugo` + données initiales sur `ncnnbgipvzdajfwqzuhc`, `npm.cmd run typecheck`, `npm.cmd run test`, `npm.cmd run build`, et parcours E2E navigateur sur `http://localhost:3000/`.
