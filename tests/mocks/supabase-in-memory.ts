import { randomUUID } from 'node:crypto';
import { parseCookieHeader, serializeCookieHeader } from '@supabase/ssr';
import { appendHeader, getHeader, type H3Event } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import type { Database, Json } from '#shared/types/database';
import type { AppSupabaseClient } from '../../server/utils/supabase';

export const TEST_AUTH_COOKIE_NAME = 'sb-test-auth-token';

export function extractTestAuthCookie(setCookieHeader: string | null): string | null {
  if (!setCookieHeader) {
    return null;
  }
  const match = setCookieHeader.match(/sb-test-auth-token=([^;]+)/);
  return match && match[1] ? `${TEST_AUTH_COOKIE_NAME}=${match[1]}` : null;
}

export function extractTestAuthToken(setCookieHeader: string | null): string | null {
  if (!setCookieHeader) {
    return null;
  }
  const match = setCookieHeader.match(/sb-test-auth-token=([^;]+)/);
  return match && match[1] ? match[1] : null;
}

type PublicTables = Database['public']['Tables'];
type PublicViews = Database['public']['Views'];
type TableName = keyof PublicTables;
type ViewName = keyof PublicViews;
type RelationName = TableName | ViewName;

type RowFor<T extends RelationName> = T extends TableName
  ? PublicTables[T]['Row']
  : T extends ViewName
    ? PublicViews[T]['Row']
    : never;

interface PostgrestErrorShape {
  code: string;
  message: string;
  details: string | null;
  hint: string | null;
}

interface AuthErrorShape {
  message: string;
  status: number;
}

interface QueryResponse<T> {
  data: T;
  error: PostgrestErrorShape | null;
  count?: number | null;
}

export interface InMemoryAuthUser {
  id: string;
  email: string;
  password: string;
  email_confirmed_at: string | null;
  user_metadata: Record<string, Json>;
  created_at: string;
  updated_at: string;
}

export interface InMemoryAuthSession {
  token: string;
  userId: string;
  expiresAtMs: number;
  createdAt: string;
}

interface TableStore {
  profiles: PublicTables['profiles']['Row'][];
  content_items: PublicTables['content_items']['Row'][];
  publication_slots: PublicTables['publication_slots']['Row'][];
  shoot_sessions: PublicTables['shoot_sessions']['Row'][];
  shot_items: PublicTables['shot_items']['Row'][];
  gear_items: PublicTables['gear_items']['Row'][];
  shoot_gear_checks: PublicTables['shoot_gear_checks']['Row'][];
  goals: PublicTables['goals']['Row'][];
  metric_snapshots: PublicTables['metric_snapshots']['Row'][];
  social_network_settings: PublicTables['social_network_settings']['Row'][];
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const UUID_COLUMNS = new Set<string>([
  'id',
  'assignee_id',
  'created_by_id',
  'content_item_id',
  'shoot_session_id',
  'paid_by_user_id',
  'gear_item_id',
]);

const TIMESTAMP_COLUMNS = new Set<string>([
  'created_at',
  'updated_at',
  'scheduled_at',
  'published_at',
  'purchased_at',
  'deadline',
  'completed_at',
  'recorded_at',
]);

function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

function nowPgTimestamptz(): string {
  return new Date().toISOString().replace('Z', '+00:00');
}

function formatPgTimestamptz(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw createPgError('22007', `invalid input syntax for type timestamp with time zone: "${value}"`);
  }
  return parsed.toISOString().replace('Z', '+00:00');
}

function formatPgTimestamptzNullable(value: string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return formatPgTimestamptz(value);
}

function createPgError(code: string, message: string): PostgrestErrorShape {
  return {
    code,
    message,
    details: null,
    hint: null,
  };
}

function isPgError(error: unknown): error is PostgrestErrorShape {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    'message' in error &&
    typeof error.message === 'string'
  );
}

function cloneRow<T extends Record<string, unknown>>(row: T): T {
  return { ...row };
}

function cloneTableStore(store: TableStore): TableStore {
  return {
    profiles: store.profiles.map(cloneRow),
    content_items: store.content_items.map(cloneRow),
    publication_slots: store.publication_slots.map(cloneRow),
    shoot_sessions: store.shoot_sessions.map(cloneRow),
    shot_items: store.shot_items.map(cloneRow),
    gear_items: store.gear_items.map(cloneRow),
    shoot_gear_checks: store.shoot_gear_checks.map(cloneRow),
    goals: store.goals.map(cloneRow),
    metric_snapshots: store.metric_snapshots.map(cloneRow),
    social_network_settings: store.social_network_settings.map(cloneRow),
  };
}

function checkAllowed(value: string, allowed: readonly string[], constraintName: string): void {
  if (!allowed.includes(value)) {
    throw createPgError('23514', `new row violates check constraint "${constraintName}"`);
  }
}

function checkLength(value: string, min: number, max: number, constraintName: string): void {
  const len = value.trim().length;
  if (len < min || len > max) {
    throw createPgError('23514', `new row violates check constraint "${constraintName}"`);
  }
}

function checkIntRange(value: number, min: number, max: number, constraintName: string): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw createPgError('23514', `new row violates check constraint "${constraintName}"`);
  }
}

function requireUuid(value: unknown, column: string): string {
  if (typeof value !== 'string' || !isValidUuid(value)) {
    throw createPgError('22P02', `invalid input syntax for type uuid for column "${column}"`);
  }
  return value;
}

function optionalUuid(value: unknown, column: string): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== 'string' || !isValidUuid(value)) {
    throw createPgError('22P02', `invalid input syntax for type uuid for column "${column}"`);
  }
  return value;
}

function requireString(value: unknown, column: string): string {
  if (typeof value !== 'string') {
    throw createPgError('23502', `null value in column "${column}" violates not-null constraint`);
  }
  return value;
}

function optionalString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return String(value);
}

function requireNumber(value: unknown, column: string): number {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    throw createPgError('22P02', `invalid input syntax for type integer for column "${column}"`);
  }
  return value;
}

function optionalNumber(value: unknown, column: string): number | null {
  if (value === null || value === undefined) {
    return null;
  }
  return requireNumber(value, column);
}

function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ?? '';
    if (ch === '"' && input[i - 1] !== '\\') {
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }
    if (!inQuotes) {
      if (ch === '(') {
        depth += 1;
      } else if (ch === ')') {
        depth = Math.max(0, depth - 1);
      } else if (ch === ',' && depth === 0) {
        parts.push(current.trim());
        current = '';
        continue;
      }
    }
    current += ch;
  }

  if (current.trim().length > 0) {
    parts.push(current.trim());
  }
  return parts;
}

function compileIlikeRegex(rawValue: string): RegExp {
  let pattern = rawValue.trim();
  if (pattern.startsWith('"') && pattern.endsWith('"') && pattern.length >= 2) {
    pattern = pattern.slice(1, -1);
  }

  let regexSource = '^';
  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i] ?? '';
    if (ch === '\\' && i + 1 < pattern.length) {
      const next = pattern[i + 1] ?? '';
      regexSource += next.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      i += 1;
      continue;
    }
    if (ch === '%') {
      regexSource += '.*';
      continue;
    }
    if (ch === '_') {
      regexSource += '.';
      continue;
    }
    regexSource += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  regexSource += '$';

  return new RegExp(regexSource, 'is');
}

function compareFieldValues(
  column: string,
  aVal: unknown,
  bVal: unknown,
  ascending: boolean,
  nullsFirst: boolean,
): number {
  const aIsNull = aVal === null || aVal === undefined;
  const bIsNull = bVal === null || bVal === undefined;

  if (aIsNull && bIsNull) {
    return 0;
  }
  if (aIsNull) {
    return nullsFirst ? -1 : 1;
  }
  if (bIsNull) {
    return nullsFirst ? 1 : -1;
  }

  let cmp = 0;
  if (TIMESTAMP_COLUMNS.has(column) && typeof aVal === 'string' && typeof bVal === 'string') {
    cmp = Date.parse(aVal) - Date.parse(bVal);
  } else if (typeof aVal === 'number' && typeof bVal === 'number') {
    cmp = aVal - bVal;
  } else if (typeof aVal === 'boolean' && typeof bVal === 'boolean') {
    cmp = Number(aVal) - Number(bVal);
  } else {
    const aStr = String(aVal);
    const bStr = String(bVal);
    cmp = aStr < bStr ? -1 : aStr > bStr ? 1 : 0;
  }

  return ascending ? cmp : -cmp;
}

type FilterFn = (row: Record<string, unknown>) => boolean;

interface OrderSpec {
  column: string;
  ascending: boolean;
  nullsFirst: boolean;
}

interface EmbeddedSelectSpec {
  relation: string;
  inner: boolean;
  columns: string[];
}

interface ParsedSelect {
  allColumns: boolean;
  columns: string[];
  embeds: EmbeddedSelectSpec[];
}

function parseSelectClause(selectStr?: string): ParsedSelect {
  if (!selectStr || selectStr.trim() === '*') {
    return { allColumns: true, columns: [], embeds: [] };
  }

  const tokens = splitTopLevelCommas(selectStr);
  let allColumns = false;
  const columns: string[] = [];
  const embeds: EmbeddedSelectSpec[] = [];

  for (const token of tokens) {
    if (token === '*') {
      allColumns = true;
      continue;
    }

    const embedMatch = token.match(/^([a-zA-Z0-9_]+)(!inner)?\(([^)]+)\)$/);
    if (embedMatch) {
      const relation = embedMatch[1] ?? '';
      const inner = Boolean(embedMatch[2]);
      const subColumns = (embedMatch[3] ?? '')
        .split(',')
        .map((c) => c.trim())
        .filter((c) => c.length > 0);
      embeds.push({ relation, inner, columns: subColumns });
      continue;
    }

    columns.push(token);
  }

  return { allColumns, columns, embeds };
}

interface ClientAccessContext {
  bypassRls: boolean;
  getCurrentUserId: () => string | null;
  setCurrentUserId: (userId: string | null) => void;
  getCookieToken: () => string | null;
  setAuthCookie: (token: string) => void;
  clearAuthCookie: () => void;
}

export interface InMemorySessionClientExtras {
  getSessionToken(): string | null;
}

export class InMemorySupabaseStore {
  private authUsers = new Map<string, InMemoryAuthUser>();
  private authSessions = new Map<string, InMemoryAuthSession>();
  private pingError: PostgrestErrorShape | null = null;
  private tables: TableStore = {
    profiles: [],
    content_items: [],
    publication_slots: [],
    shoot_sessions: [],
    shot_items: [],
    gear_items: [],
    shoot_gear_checks: [],
    goals: [],
    metric_snapshots: [],
    social_network_settings: [],
  };

  resetBusinessTables(): void {
    this.tables.social_network_settings = [];
    this.tables.metric_snapshots = [];
    this.tables.goals = [];
    this.tables.gear_items = [];
    this.tables.shoot_gear_checks = [];
    this.tables.shot_items = [];
    this.tables.shoot_sessions = [];
    this.tables.publication_slots = [];
    this.tables.content_items = [];
  }

  resetAll(): void {
    this.resetBusinessTables();
    this.tables.profiles = [];
    this.authUsers.clear();
    this.authSessions.clear();
    this.pingError = null;
  }

  setPingError(error: PostgrestErrorShape | null): void {
    this.pingError = error;
  }

  seedFounders(): {
    alex: PublicTables['profiles']['Row'];
    hugo: PublicTables['profiles']['Row'];
  } {
    const founders = [
      {
        email: (process.env.SEED_ALEX_EMAIL ?? 'alex@socialmanager.local').trim().toLowerCase(),
        name: (process.env.SEED_ALEX_NAME ?? 'Alex').trim(),
        password: process.env.SEED_ALEX_PASSWORD ?? 'TrackStudio2026!',
        avatarColor: '#FF5A1F',
      },
      {
        email: (process.env.SEED_HUGO_EMAIL ?? 'hugo@socialmanager.local').trim().toLowerCase(),
        name: (process.env.SEED_HUGO_NAME ?? 'Hugo').trim(),
        password: process.env.SEED_HUGO_PASSWORD ?? 'TrackStudio2026!',
        avatarColor: '#06B6D4',
      },
    ] as const;

    const seededProfiles: PublicTables['profiles']['Row'][] = [];
    const nowPg = nowPgTimestamptz();

    for (const founder of founders) {
      let existingAuth = Array.from(this.authUsers.values()).find(
        (u) => u.email === founder.email,
      );
      if (!existingAuth) {
        const userId = randomUUID();
        existingAuth = {
          id: userId,
          email: founder.email,
          password: founder.password,
          email_confirmed_at: nowPg,
          user_metadata: { name: founder.name },
          created_at: nowPg,
          updated_at: nowPg,
        };
        this.authUsers.set(userId, existingAuth);
      }

      let existingProfile = this.tables.profiles.find((p) => p.id === existingAuth.id);
      if (!existingProfile) {
        existingProfile = {
          id: existingAuth.id,
          email: founder.email,
          name: founder.name,
          role: 'FOUNDER',
          avatar_color: founder.avatarColor,
          created_at: nowPg,
          updated_at: nowPg,
        };
        this.tables.profiles.push(existingProfile);
      }

      seededProfiles.push(cloneRow(existingProfile));
    }

    const [alex, hugo] = seededProfiles;
    if (!alex || !hugo) {
      throw new Error('Failed to seed in-memory founders.');
    }
    return { alex, hugo };
  }

  createAuthUserWithoutProfile(input: {
    email: string;
    password: string;
    name?: string;
  }): InMemoryAuthUser {
    const id = randomUUID();
    const nowPg = nowPgTimestamptz();
    const user: InMemoryAuthUser = {
      id,
      email: input.email.trim().toLowerCase(),
      password: input.password,
      email_confirmed_at: nowPg,
      user_metadata: { name: input.name ?? 'External User' },
      created_at: nowPg,
      updated_at: nowPg,
    };
    this.authUsers.set(id, user);
    return { ...user };
  }

  createAuthSession(userId: string, options?: { expiresAtMs?: number }): string {
    const token = `sb-sess-${randomUUID()}`;
    this.authSessions.set(token, {
      token,
      userId,
      expiresAtMs: options?.expiresAtMs ?? Date.now() + 24 * 60 * 60 * 1000,
      createdAt: nowPgTimestamptz(),
    });
    return token;
  }

  listAuthSessions(): InMemoryAuthSession[] {
    return Array.from(this.authSessions.values()).map((session) => ({ ...session }));
  }

  clearAuthSessions(): void {
    this.authSessions.clear();
  }

  createRequestClient(event: H3Event): AppSupabaseClient {
    let requestUserId: string | null = null;
    let requestToken: string | null = null;

    const readCookieToken = (): string | null => {
      if (requestToken) {
        return requestToken;
      }
      const rawCookie = getHeader(event, 'cookie');
      if (!rawCookie) {
        return null;
      }
      const parsed = parseCookieHeader(rawCookie);
      const match = parsed.find((c) => c.name === TEST_AUTH_COOKIE_NAME);
      return match?.value ?? null;
    };

    const isSecureCookie = (): boolean => {
      try {
        return Boolean(useRuntimeConfig(event).sessionCookieSecure);
      } catch {
        return false;
      }
    };

    return this.buildClient({
      bypassRls: false,
      getCurrentUserId: () => {
        if (requestUserId) {
          return requestUserId;
        }
        const token = readCookieToken();
        if (!token || !token.trim()) {
          return null;
        }
        const session = this.authSessions.get(token);
        if (!session || session.expiresAtMs <= Date.now()) {
          return null;
        }
        return session.userId;
      },
      setCurrentUserId: (userId) => {
        requestUserId = userId;
      },
      getCookieToken: readCookieToken,
      setAuthCookie: (token) => {
        requestToken = token;
        appendHeader(
          event,
          'Set-Cookie',
          serializeCookieHeader(TEST_AUTH_COOKIE_NAME, token, {
            httpOnly: true,
            sameSite: 'lax',
            path: '/',
            secure: isSecureCookie(),
          }),
        );
      },
      clearAuthCookie: () => {
        requestToken = null;
        appendHeader(
          event,
          'Set-Cookie',
          serializeCookieHeader(TEST_AUTH_COOKIE_NAME, '', {
            httpOnly: true,
            sameSite: 'lax',
            path: '/',
            secure: isSecureCookie(),
            maxAge: 0,
          }),
        );
      },
    });
  }

  createAnonClient(): AppSupabaseClient {
    return this.buildClient({
      bypassRls: false,
      getCurrentUserId: () => null,
      setCurrentUserId: () => {},
      getCookieToken: () => null,
      setAuthCookie: () => {},
      clearAuthCookie: () => {},
    });
  }

  createSessionClient(initialToken?: string): AppSupabaseClient & InMemorySessionClientExtras {
    let token: string | null = initialToken ?? null;
    let userId: string | null = null;

    const client = this.buildClient({
      bypassRls: false,
      getCurrentUserId: () => {
        if (userId) {
          return userId;
        }
        if (!token || !token.trim()) {
          return null;
        }
        const session = this.authSessions.get(token);
        if (!session || session.expiresAtMs <= Date.now()) {
          return null;
        }
        return session.userId;
      },
      setCurrentUserId: (id) => {
        userId = id;
      },
      getCookieToken: () => token,
      setAuthCookie: (nextToken) => {
        token = nextToken;
      },
      clearAuthCookie: () => {
        token = null;
      },
    });

    return Object.assign(client, {
      getSessionToken: () => token,
    });
  }

  createAdminClient(): AppSupabaseClient {
    return this.buildClient({
      bypassRls: true,
      getCurrentUserId: () => null,
      setCurrentUserId: () => {},
      getCookieToken: () => null,
      setAuthCookie: () => {},
      clearAuthCookie: () => {},
    });
  }

  private isDuoMember(userId: string | null): boolean {
    if (!userId) {
      return false;
    }
    return this.tables.profiles.some((p) => p.id === userId && p.role === 'FOUNDER');
  }

  private assertCanRead(access: ClientAccessContext, relation: RelationName): boolean {
    if (access.bypassRls) {
      return true;
    }
    const userId = access.getCurrentUserId();
    if (!userId) {
      throw createPgError('42501', `permission denied for relation ${relation}`);
    }
    // Authenticated non-duo members pass table GRANT, but RLS USING (is_duo_member()) filters rows out.
    return this.isDuoMember(userId);
  }

  private assertCanMutate(
    access: ClientAccessContext,
    table: TableName,
    rowOwnerIdForProfileUpdate?: string,
  ): void {
    if (access.bypassRls) {
      return;
    }
    const userId = access.getCurrentUserId();
    if (!userId) {
      throw createPgError('42501', `permission denied for table ${table}`);
    }
    if (!this.isDuoMember(userId)) {
      throw createPgError('42501', `new row violates row-level security policy for table "${table}"`);
    }
    if (table === 'profiles' && rowOwnerIdForProfileUpdate && rowOwnerIdForProfileUpdate !== userId) {
      throw createPgError('42501', 'new row violates row-level security policy for table "profiles"');
    }
  }

  private getRelationRows(relation: RelationName): Record<string, unknown>[] {
    if (relation === 'gear_items_sorted') {
      return this.tables.gear_items.map((row) => {
        const statusRank = row.status === 'OWNED' ? 0 : row.status === 'WISHLIST' ? 1 : 2;
        return {
          ...cloneRow(row),
          status_rank: statusRank,
        };
      });
    }
    if (relation === 'goals_sorted') {
      return this.tables.goals.map((row) => ({
        ...cloneRow(row),
        active_rank: row.status === 'ACTIVE' ? 0 : 1,
      }));
    }
    return this.tables[relation].map(cloneRow);
  }

  private resolveEmbeddedRelation(
    baseTable: RelationName,
    baseRow: Record<string, unknown>,
    embed: EmbeddedSelectSpec,
  ): Record<string, unknown> | null {
    let targetRow: Record<string, unknown> | undefined;

    if (baseTable === 'shot_items' && embed.relation === 'shoot_sessions') {
      const fk = baseRow['shoot_session_id'];
      targetRow = this.tables.shoot_sessions.find((s) => s.id === fk);
    } else if (baseTable === 'publication_slots' && embed.relation === 'content_items') {
      const fk = baseRow['content_item_id'];
      targetRow = this.tables.content_items.find((c) => c.id === fk);
    } else if (baseTable === 'content_items' && embed.relation === 'profiles') {
      const fk = baseRow['assignee_id'];
      targetRow = this.tables.profiles.find((p) => p.id === fk);
    } else {
      throw createPgError('PGRST200', `Could not find relationship '${embed.relation}' from '${baseTable}'`);
    }

    if (!targetRow) {
      return null;
    }

    const projected: Record<string, unknown> = {};
    for (const col of embed.columns) {
      projected[col] = targetRow[col];
    }
    return projected;
  }

  private normalizeAndValidateInsert(
    table: TableName,
    raw: Record<string, unknown>,
    targetTables: TableStore,
  ): Record<string, unknown> {
    const nowPg = nowPgTimestamptz();

    switch (table) {
      case 'profiles': {
        const id = requireUuid(raw['id'], 'profiles.id');
        if (!this.authUsers.has(id)) {
          throw createPgError('23503', 'profiles.id violates foreign key constraint on auth.users');
        }
        const email = requireString(raw['email'], 'profiles.email').trim().toLowerCase();
        const name = requireString(raw['name'], 'profiles.name');
        checkLength(name, 1, 120, 'profiles_name_check');
        const role = typeof raw['role'] === 'string' ? raw['role'] : 'FOUNDER';
        checkAllowed(role, ['FOUNDER'], 'profiles_role_check');
        const avatarColor =
          typeof raw['avatar_color'] === 'string' ? raw['avatar_color'] : '#FF5A1F';
        if (!HEX_COLOR_REGEX.test(avatarColor)) {
          throw createPgError('23514', 'profiles_avatar_color_check');
        }
        if (targetTables.profiles.some((p) => p.id === id || p.email === email)) {
          throw createPgError('23505', 'duplicate key value violates unique constraint on profiles');
        }
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          id,
          email,
          name,
          role,
          avatar_color: avatarColor,
          created_at: createdAt,
          updated_at: updatedAt,
        } satisfies PublicTables['profiles']['Row'];
      }

      case 'content_items': {
        const id = optionalUuid(raw['id'], 'content_items.id') ?? randomUUID();
        if (targetTables.content_items.some((c) => c.id === id)) {
          throw createPgError('23505', 'duplicate key value violates unique constraint on content_items');
        }
        const title = requireString(raw['title'], 'content_items.title');
        checkLength(title, 1, 160, 'content_items_title_check');
        const pillar = typeof raw['pillar'] === 'string' ? raw['pillar'] : 'ATHLETICS';
        checkAllowed(
          pillar,
          ['ATHLETICS', 'TRAINING', 'CHALLENGE', 'VLOG', 'GEAR_REVIEW', 'OTHER'],
          'content_items_pillar_check',
        );
        const format = typeof raw['format'] === 'string' ? raw['format'] : 'SHORT';
        checkAllowed(format, ['SHORT', 'LONG'], 'content_items_format_check');
        const status = typeof raw['status'] === 'string' ? raw['status'] : 'IDEA';
        checkAllowed(
          status,
          ['IDEA', 'SCRIPT', 'TO_SHOOT', 'EDITING', 'READY', 'PUBLISHED'],
          'content_items_status_check',
        );
        const priority = typeof raw['priority'] === 'string' ? raw['priority'] : 'MEDIUM';
        checkAllowed(priority, ['LOW', 'MEDIUM', 'HIGH'], 'content_items_priority_check');
        const rawTargetPlatforms = Array.isArray(raw['target_platforms'])
          ? raw['target_platforms']
          : [];
        const targetPlatforms = rawTargetPlatforms.map((value) => {
          const str = typeof value === 'string' ? value : '';
          checkAllowed(str, ['INSTAGRAM', 'TIKTOK', 'YOUTUBE'], 'content_items_target_platforms_check');
          return str;
        });
        const assigneeId = optionalUuid(raw['assignee_id'], 'content_items.assignee_id');
        if (assigneeId && !targetTables.profiles.some((p) => p.id === assigneeId)) {
          throw createPgError('23503', 'content_items_assignee_id_fkey');
        }
        const createdById = requireUuid(raw['created_by_id'], 'content_items.created_by_id');
        if (!targetTables.profiles.some((p) => p.id === createdById)) {
          throw createPgError('23503', 'content_items_created_by_id_fkey');
        }
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          id,
          title,
          pillar,
          format,
          status,
          priority,
          target_platforms: targetPlatforms,
          hook: optionalString(raw['hook']),
          script_notes: optionalString(raw['script_notes']),
          rush_link: optionalString(raw['rush_link']),
          assignee_id: assigneeId,
          created_by_id: createdById,
          created_at: createdAt,
          updated_at: updatedAt,
        } satisfies PublicTables['content_items']['Row'];
      }

      case 'publication_slots': {
        const id = optionalUuid(raw['id'], 'publication_slots.id') ?? randomUUID();
        if (targetTables.publication_slots.some((s) => s.id === id)) {
          throw createPgError('23505', 'duplicate key value on publication_slots');
        }
        const contentItemId = requireUuid(
          raw['content_item_id'],
          'publication_slots.content_item_id',
        );
        if (!targetTables.content_items.some((c) => c.id === contentItemId)) {
          throw createPgError('23503', 'publication_slots_content_item_id_fkey');
        }
        const platform = requireString(raw['platform'], 'publication_slots.platform');
        checkAllowed(
          platform,
          ['INSTAGRAM_REEL', 'INSTAGRAM_POST', 'TIKTOK', 'YOUTUBE_SHORT', 'YOUTUBE_LONG'],
          'publication_slots_platform_check',
        );
        const scheduledAt = formatPgTimestamptz(
          requireString(raw['scheduled_at'], 'publication_slots.scheduled_at'),
        );
        const status = typeof raw['status'] === 'string' ? raw['status'] : 'PLANNED';
        checkAllowed(status, ['PLANNED', 'PUBLISHED', 'SKIPPED'], 'publication_slots_status_check');
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          id,
          content_item_id: contentItemId,
          platform,
          scheduled_at: scheduledAt,
          status,
          caption: optionalString(raw['caption']),
          published_url: optionalString(raw['published_url']),
          published_at: formatPgTimestamptzNullable(optionalString(raw['published_at'])),
          created_at: createdAt,
          updated_at: updatedAt,
        } satisfies PublicTables['publication_slots']['Row'];
      }

      case 'shoot_sessions': {
        const id = optionalUuid(raw['id'], 'shoot_sessions.id') ?? randomUUID();
        if (targetTables.shoot_sessions.some((s) => s.id === id)) {
          throw createPgError('23505', 'duplicate key value on shoot_sessions');
        }
        const title = requireString(raw['title'], 'shoot_sessions.title');
        checkLength(title, 1, 160, 'shoot_sessions_title_check');
        const scheduledAt = formatPgTimestamptz(
          requireString(raw['scheduled_at'], 'shoot_sessions.scheduled_at'),
        );
        const status = typeof raw['status'] === 'string' ? raw['status'] : 'PLANNED';
        checkAllowed(status, ['PLANNED', 'DONE', 'CANCELLED'], 'shoot_sessions_status_check');
        const createdById = requireUuid(raw['created_by_id'], 'shoot_sessions.created_by_id');
        if (!targetTables.profiles.some((p) => p.id === createdById)) {
          throw createPgError('23503', 'shoot_sessions_created_by_id_fkey');
        }
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          id,
          title,
          scheduled_at: scheduledAt,
          location: optionalString(raw['location']),
          weather_notes: optionalString(raw['weather_notes']),
          status,
          created_by_id: createdById,
          created_at: createdAt,
          updated_at: updatedAt,
        } satisfies PublicTables['shoot_sessions']['Row'];
      }

      case 'shot_items': {
        const id = optionalUuid(raw['id'], 'shot_items.id') ?? randomUUID();
        if (targetTables.shot_items.some((s) => s.id === id)) {
          throw createPgError('23505', 'duplicate key value on shot_items');
        }
        const shootSessionId = requireUuid(raw['shoot_session_id'], 'shot_items.shoot_session_id');
        if (!targetTables.shoot_sessions.some((s) => s.id === shootSessionId)) {
          throw createPgError('23503', 'shot_items_shoot_session_id_fkey');
        }
        const contentItemId = optionalUuid(raw['content_item_id'], 'shot_items.content_item_id');
        if (contentItemId && !targetTables.content_items.some((c) => c.id === contentItemId)) {
          throw createPgError('23503', 'shot_items_content_item_id_fkey');
        }
        const description = requireString(raw['description'], 'shot_items.description');
        checkLength(description, 1, 300, 'shot_items_description_check');
        const shotType = typeof raw['shot_type'] === 'string' ? raw['shot_type'] : 'B_ROLL';
        checkAllowed(
          shotType,
          ['A_ROLL', 'B_ROLL', 'SLOW_MO', 'POV', 'DRONE_WIDE', 'AUDIO'],
          'shot_items_shot_type_check',
        );
        const durationSeconds = optionalNumber(
          raw['duration_seconds'],
          'shot_items.duration_seconds',
        );
        if (durationSeconds !== null) {
          checkIntRange(durationSeconds, 1, 3600, 'shot_items_duration_seconds_check');
        }
        const status = typeof raw['status'] === 'string' ? raw['status'] : 'TODO';
        checkAllowed(status, ['TODO', 'SHOT', 'RETAKE'], 'shot_items_status_check');
        const sortOrder =
          raw['sort_order'] === undefined || raw['sort_order'] === null
            ? 0
            : requireNumber(raw['sort_order'], 'shot_items.sort_order');
        checkIntRange(sortOrder, 0, Number.MAX_SAFE_INTEGER, 'shot_items_sort_order_check');
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          id,
          shoot_session_id: shootSessionId,
          content_item_id: contentItemId,
          description,
          shot_type: shotType,
          duration_seconds: durationSeconds,
          status,
          storage_ref: optionalString(raw['storage_ref']),
          sort_order: sortOrder,
          created_at: createdAt,
          updated_at: updatedAt,
        } satisfies PublicTables['shot_items']['Row'];
      }

      case 'gear_items': {
        const id = optionalUuid(raw['id'], 'gear_items.id') ?? randomUUID();
        if (targetTables.gear_items.some((g) => g.id === id)) {
          throw createPgError('23505', 'duplicate key value on gear_items');
        }
        const name = requireString(raw['name'], 'gear_items.name');
        checkLength(name, 1, 160, 'gear_items_name_check');
        const category = typeof raw['category'] === 'string' ? raw['category'] : 'OTHER';
        checkAllowed(
          category,
          ['CAMERA', 'AUDIO', 'TRIPOD', 'LIGHTING', 'ACCESSORY', 'OTHER'],
          'gear_items_category_check',
        );
        const status = typeof raw['status'] === 'string' ? raw['status'] : 'WISHLIST';
        checkAllowed(status, ['WISHLIST', 'OWNED', 'SOLD'], 'gear_items_status_check');
        const priceCents =
          raw['price_cents'] === undefined || raw['price_cents'] === null
            ? 0
            : requireNumber(raw['price_cents'], 'gear_items.price_cents');
        checkIntRange(priceCents, 0, 100_000_000, 'gear_items_price_cents_check');
        const paidByUserId = optionalUuid(raw['paid_by_user_id'], 'gear_items.paid_by_user_id');
        if (paidByUserId && !targetTables.profiles.some((p) => p.id === paidByUserId)) {
          throw createPgError('23503', 'gear_items_paid_by_user_id_fkey');
        }
        const shareMode =
          typeof raw['share_mode'] === 'string' ? raw['share_mode'] : 'SPLIT_50_50';
        checkAllowed(shareMode, ['SPLIT_50_50', 'PERSONAL', 'CUSTOM'], 'gear_items_share_mode_check');
        const payerSharePercent =
          raw['payer_share_percent'] === undefined || raw['payer_share_percent'] === null
            ? 50
            : requireNumber(raw['payer_share_percent'], 'gear_items.payer_share_percent');
        checkIntRange(payerSharePercent, 0, 100, 'gear_items_payer_share_percent_check');
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          id,
          name,
          category,
          status,
          price_cents: priceCents,
          purchase_url: optionalString(raw['purchase_url']),
          purchased_at: formatPgTimestamptzNullable(optionalString(raw['purchased_at'])),
          paid_by_user_id: paidByUserId,
          share_mode: shareMode,
          payer_share_percent: payerSharePercent,
          notes: optionalString(raw['notes']),
          created_at: createdAt,
          updated_at: updatedAt,
        } satisfies PublicTables['gear_items']['Row'];
      }

      case 'shoot_gear_checks': {
        const id = optionalUuid(raw['id'], 'shoot_gear_checks.id') ?? randomUUID();
        if (targetTables.shoot_gear_checks.some((c) => c.id === id)) {
          throw createPgError('23505', 'duplicate key value on shoot_gear_checks');
        }
        const shootSessionId = requireUuid(
          raw['shoot_session_id'],
          'shoot_gear_checks.shoot_session_id',
        );
        if (!targetTables.shoot_sessions.some((s) => s.id === shootSessionId)) {
          throw createPgError('23503', 'shoot_gear_checks_shoot_session_id_fkey');
        }
        const label = requireString(raw['label'], 'shoot_gear_checks.label');
        checkLength(label, 1, 120, 'shoot_gear_checks_label_check');
        const gearItemId = optionalUuid(raw['gear_item_id'], 'shoot_gear_checks.gear_item_id');
        if (gearItemId && !targetTables.gear_items.some((g) => g.id === gearItemId)) {
          throw createPgError('23503', 'shoot_gear_checks_gear_item_id_fkey');
        }
        const isChecked = typeof raw['is_checked'] === 'boolean' ? raw['is_checked'] : false;
        const sortOrder =
          raw['sort_order'] === undefined || raw['sort_order'] === null
            ? 0
            : requireNumber(raw['sort_order'], 'shoot_gear_checks.sort_order');
        checkIntRange(sortOrder, 0, Number.MAX_SAFE_INTEGER, 'shoot_gear_checks_sort_order_check');
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          id,
          shoot_session_id: shootSessionId,
          label,
          gear_item_id: gearItemId,
          is_checked: isChecked,
          sort_order: sortOrder,
          created_at: createdAt,
          updated_at: updatedAt,
        } satisfies PublicTables['shoot_gear_checks']['Row'];
      }

      case 'goals': {
        const id = optionalUuid(raw['id'], 'goals.id') ?? randomUUID();
        if (targetTables.goals.some((g) => g.id === id)) {
          throw createPgError('23505', 'duplicate key value on goals');
        }
        const title = requireString(raw['title'], 'goals.title');
        checkLength(title, 1, 160, 'goals_title_check');
        const platform = typeof raw['platform'] === 'string' ? raw['platform'] : 'GLOBAL';
        checkAllowed(platform, ['GLOBAL', 'INSTAGRAM', 'TIKTOK', 'YOUTUBE'], 'goals_platform_check');
        const metricType = typeof raw['metric_type'] === 'string' ? raw['metric_type'] : 'FOLLOWERS';
        checkAllowed(
          metricType,
          ['FOLLOWERS', 'POSTS_PER_WEEK', 'VIEWS', 'MILESTONE'],
          'goals_metric_type_check',
        );
        const targetValue = requireNumber(raw['target_value'], 'goals.target_value');
        checkIntRange(targetValue, 1, 1_000_000_000, 'goals_target_value_check');
        const currentValue =
          raw['current_value'] === undefined || raw['current_value'] === null
            ? 0
            : requireNumber(raw['current_value'], 'goals.current_value');
        checkIntRange(currentValue, 0, 1_000_000_000, 'goals_current_value_check');
        const status = typeof raw['status'] === 'string' ? raw['status'] : 'ACTIVE';
        checkAllowed(status, ['ACTIVE', 'COMPLETED', 'PAUSED'], 'goals_status_check');
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          id,
          title,
          platform,
          metric_type: metricType,
          target_value: targetValue,
          current_value: currentValue,
          deadline: formatPgTimestamptzNullable(optionalString(raw['deadline'])),
          completed_at: formatPgTimestamptzNullable(optionalString(raw['completed_at'])),
          status,
          created_at: createdAt,
          updated_at: updatedAt,
        } satisfies PublicTables['goals']['Row'];
      }

      case 'metric_snapshots': {
        const id = optionalUuid(raw['id'], 'metric_snapshots.id') ?? randomUUID();
        if (targetTables.metric_snapshots.some((m) => m.id === id)) {
          throw createPgError('23505', 'duplicate key value on metric_snapshots');
        }
        const platform = requireString(raw['platform'], 'metric_snapshots.platform');
        checkAllowed(
          platform,
          ['INSTAGRAM', 'TIKTOK', 'YOUTUBE'],
          'metric_snapshots_platform_check',
        );
        const recordedAt = formatPgTimestamptz(
          requireString(raw['recorded_at'], 'metric_snapshots.recorded_at'),
        );
        const followersCount = requireNumber(
          raw['followers_count'],
          'metric_snapshots.followers_count',
        );
        checkIntRange(followersCount, 0, 1_000_000_000, 'metric_snapshots_followers_count_check');
        const monthlyViews = optionalNumber(
          raw['monthly_views'],
          'metric_snapshots.monthly_views',
        );
        if (monthlyViews !== null) {
          checkIntRange(monthlyViews, 0, 1_000_000_000, 'metric_snapshots_monthly_views_check');
        }
        const createdById = requireUuid(raw['created_by_id'], 'metric_snapshots.created_by_id');
        if (!targetTables.profiles.some((p) => p.id === createdById)) {
          throw createPgError('23503', 'metric_snapshots_created_by_id_fkey');
        }
        const createdAt = formatPgTimestamptzNullable(optionalString(raw['created_at'])) ?? nowPg;
        return {
          id,
          platform,
          recorded_at: recordedAt,
          followers_count: followersCount,
          monthly_views: monthlyViews,
          notes: optionalString(raw['notes']),
          created_by_id: createdById,
          created_at: createdAt,
        } satisfies PublicTables['metric_snapshots']['Row'];
      }

      case 'social_network_settings': {
        const platform = requireString(raw['platform'], 'social_network_settings.platform');
        checkAllowed(
          platform,
          ['INSTAGRAM', 'TIKTOK', 'YOUTUBE'],
          'social_network_settings_platform_check',
        );
        if (targetTables.social_network_settings.some((s) => s.platform === platform)) {
          throw createPgError('23505', 'duplicate key value on social_network_settings');
        }
        const enabled = typeof raw['enabled'] === 'boolean' ? raw['enabled'] : true;
        const colorHex = requireString(raw['color_hex'], 'social_network_settings.color_hex');
        if (!HEX_COLOR_REGEX.test(colorHex)) {
          throw createPgError('23514', 'social_network_settings_color_hex_check');
        }
        const sortOrder =
          raw['sort_order'] === undefined || raw['sort_order'] === null
            ? 0
            : requireNumber(raw['sort_order'], 'social_network_settings.sort_order');
        const updatedAt = formatPgTimestamptzNullable(optionalString(raw['updated_at'])) ?? nowPg;
        return {
          platform,
          enabled,
          color_hex: colorHex,
          sort_order: sortOrder,
          updated_at: updatedAt,
        } satisfies PublicTables['social_network_settings']['Row'];
      }
    }
  }

  private validateAndMergeUpdate(
    table: TableName,
    existing: Record<string, unknown>,
    patch: Record<string, unknown>,
  ): Record<string, unknown> {
    const merged: Record<string, unknown> = { ...existing, ...patch };
    if (patch['updated_at'] === undefined && 'updated_at' in existing) {
      merged['updated_at'] = nowPgTimestamptz();
    }

    // Temporarily exclude existing row from self-uniqueness checks by checking on a filtered clone
    const withoutCurrent = cloneTableStore(this.tables);
    const pkCol = table === 'social_network_settings' ? 'platform' : 'id';
    const pkVal = existing[pkCol];

    switch (table) {
      case 'profiles':
        withoutCurrent.profiles = withoutCurrent.profiles.filter((r) => r.id !== pkVal);
        break;
      case 'content_items':
        withoutCurrent.content_items = withoutCurrent.content_items.filter((r) => r.id !== pkVal);
        break;
      case 'publication_slots':
        withoutCurrent.publication_slots = withoutCurrent.publication_slots.filter(
          (r) => r.id !== pkVal,
        );
        break;
      case 'shoot_sessions':
        withoutCurrent.shoot_sessions = withoutCurrent.shoot_sessions.filter((r) => r.id !== pkVal);
        break;
      case 'shot_items':
        withoutCurrent.shot_items = withoutCurrent.shot_items.filter((r) => r.id !== pkVal);
        break;
      case 'gear_items':
        withoutCurrent.gear_items = withoutCurrent.gear_items.filter((r) => r.id !== pkVal);
        break;
      case 'shoot_gear_checks':
        withoutCurrent.shoot_gear_checks = withoutCurrent.shoot_gear_checks.filter(
          (r) => r.id !== pkVal,
        );
        break;
      case 'goals':
        withoutCurrent.goals = withoutCurrent.goals.filter((r) => r.id !== pkVal);
        break;
      case 'metric_snapshots':
        withoutCurrent.metric_snapshots = withoutCurrent.metric_snapshots.filter(
          (r) => r.id !== pkVal,
        );
        break;
      case 'social_network_settings':
        withoutCurrent.social_network_settings = withoutCurrent.social_network_settings.filter(
          (r) => r.platform !== pkVal,
        );
        break;
    }

    return this.normalizeAndValidateInsert(table, merged, withoutCurrent);
  }

  private deleteWithCascades(table: TableName, idsToDelete: ReadonlyArray<string>): void {
    const idSet = new Set(idsToDelete);
    if (idSet.size === 0) {
      return;
    }

    switch (table) {
      case 'profiles': {
        for (const id of idSet) {
          if (
            this.tables.content_items.some((c) => c.created_by_id === id) ||
            this.tables.shoot_sessions.some((s) => s.created_by_id === id) ||
            this.tables.metric_snapshots.some((m) => m.created_by_id === id)
          ) {
            throw createPgError('23503', 'update or delete on table "profiles" violates foreign key constraint');
          }
        }
        this.tables.content_items = this.tables.content_items.map((c) =>
          c.assignee_id && idSet.has(c.assignee_id) ? { ...c, assignee_id: null } : c,
        );
        this.tables.gear_items = this.tables.gear_items.map((g) =>
          g.paid_by_user_id && idSet.has(g.paid_by_user_id)
            ? { ...g, paid_by_user_id: null }
            : g,
        );
        this.tables.profiles = this.tables.profiles.filter((p) => !idSet.has(p.id));
        break;
      }

      case 'content_items': {
        this.tables.publication_slots = this.tables.publication_slots.filter(
          (slot) => !idSet.has(slot.content_item_id),
        );
        this.tables.shot_items = this.tables.shot_items.map((shot) =>
          shot.content_item_id && idSet.has(shot.content_item_id)
            ? { ...shot, content_item_id: null }
            : shot,
        );
        this.tables.content_items = this.tables.content_items.filter((c) => !idSet.has(c.id));
        break;
      }

      case 'shoot_sessions': {
        this.tables.shot_items = this.tables.shot_items.filter(
          (shot) => !idSet.has(shot.shoot_session_id),
        );
        this.tables.shoot_gear_checks = this.tables.shoot_gear_checks.filter(
          (check) => !idSet.has(check.shoot_session_id),
        );
        this.tables.shoot_sessions = this.tables.shoot_sessions.filter((s) => !idSet.has(s.id));
        break;
      }

      case 'gear_items': {
        this.tables.shoot_gear_checks = this.tables.shoot_gear_checks.map((check) =>
          check.gear_item_id && idSet.has(check.gear_item_id)
            ? { ...check, gear_item_id: null }
            : check,
        );
        this.tables.gear_items = this.tables.gear_items.filter((g) => !idSet.has(g.id));
        break;
      }

      case 'publication_slots':
        this.tables.publication_slots = this.tables.publication_slots.filter(
          (s) => !idSet.has(s.id),
        );
        break;
      case 'shot_items':
        this.tables.shot_items = this.tables.shot_items.filter((s) => !idSet.has(s.id));
        break;
      case 'shoot_gear_checks':
        this.tables.shoot_gear_checks = this.tables.shoot_gear_checks.filter(
          (c) => !idSet.has(c.id),
        );
        break;
      case 'goals':
        this.tables.goals = this.tables.goals.filter((g) => !idSet.has(g.id));
        break;
      case 'metric_snapshots':
        this.tables.metric_snapshots = this.tables.metric_snapshots.filter(
          (m) => !idSet.has(m.id),
        );
        break;
      case 'social_network_settings':
        this.tables.social_network_settings = this.tables.social_network_settings.filter(
          (s) => !idSet.has(s.platform),
        );
        break;
    }
  }

  private pushRow(table: TableName, row: Record<string, unknown>, target: TableStore): void {
    switch (table) {
      case 'profiles':
        target.profiles.push(row as PublicTables['profiles']['Row']);
        break;
      case 'content_items':
        target.content_items.push(row as PublicTables['content_items']['Row']);
        break;
      case 'publication_slots':
        target.publication_slots.push(row as PublicTables['publication_slots']['Row']);
        break;
      case 'shoot_sessions':
        target.shoot_sessions.push(row as PublicTables['shoot_sessions']['Row']);
        break;
      case 'shot_items':
        target.shot_items.push(row as PublicTables['shot_items']['Row']);
        break;
      case 'gear_items':
        target.gear_items.push(row as PublicTables['gear_items']['Row']);
        break;
      case 'shoot_gear_checks':
        target.shoot_gear_checks.push(row as PublicTables['shoot_gear_checks']['Row']);
        break;
      case 'goals':
        target.goals.push(row as PublicTables['goals']['Row']);
        break;
      case 'metric_snapshots':
        target.metric_snapshots.push(row as PublicTables['metric_snapshots']['Row']);
        break;
      case 'social_network_settings':
        target.social_network_settings.push(
          row as PublicTables['social_network_settings']['Row'],
        );
        break;
    }
  }

  private replaceRow(
    table: TableName,
    pkCol: string,
    pkVal: unknown,
    updatedRow: Record<string, unknown>,
  ): void {
    const replaceIn = <T extends Record<string, unknown>>(rows: T[]): T[] =>
      rows.map((r) => (r[pkCol] === pkVal ? (updatedRow as T) : r));

    switch (table) {
      case 'profiles':
        this.tables.profiles = replaceIn(this.tables.profiles);
        break;
      case 'content_items':
        this.tables.content_items = replaceIn(this.tables.content_items);
        break;
      case 'publication_slots':
        this.tables.publication_slots = replaceIn(this.tables.publication_slots);
        break;
      case 'shoot_sessions':
        this.tables.shoot_sessions = replaceIn(this.tables.shoot_sessions);
        break;
      case 'shot_items':
        this.tables.shot_items = replaceIn(this.tables.shot_items);
        break;
      case 'gear_items':
        this.tables.gear_items = replaceIn(this.tables.gear_items);
        break;
      case 'shoot_gear_checks':
        this.tables.shoot_gear_checks = replaceIn(this.tables.shoot_gear_checks);
        break;
      case 'goals':
        this.tables.goals = replaceIn(this.tables.goals);
        break;
      case 'metric_snapshots':
        this.tables.metric_snapshots = replaceIn(this.tables.metric_snapshots);
        break;
      case 'social_network_settings':
        this.tables.social_network_settings = replaceIn(this.tables.social_network_settings);
        break;
    }
  }

  private createQueryBuilder<T extends RelationName>(
    relation: T,
    access: ClientAccessContext,
  ) {
    type Mode = 'select' | 'insert' | 'update' | 'upsert' | 'delete';

    let mode: Mode = 'select';
    let selectSpec: ParsedSelect = { allColumns: true, columns: [], embeds: [] };
    let hasSelectClause = false;
    let countExact = false;
    let headOnly = false;
    let insertPayload: Record<string, unknown>[] = [];
    let updatePayload: Record<string, unknown> = {};
    let upsertOptions: { onConflict?: string; ignoreDuplicates?: boolean } = {};
    const filters: FilterFn[] = [];
    const orders: OrderSpec[] = [];
    let rangeBounds: { from: number; to: number } | null = null;
    let limitCount: number | null = null;
    let cardinality: 'many' | 'single' | 'maybeSingle' = 'many';

    const validateFilterValue = (column: string, value: unknown): void => {
      if (UUID_COLUMNS.has(column) && value !== null && value !== undefined) {
        if (typeof value !== 'string' || !isValidUuid(value)) {
          throw createPgError('22P02', `invalid input syntax for type uuid: "${String(value)}"`);
        }
      }
    };

    const projectRow = (
      row: Record<string, unknown>,
      parsed: ParsedSelect,
    ): Record<string, unknown> | null => {
      const base: Record<string, unknown> = {};
      if (parsed.allColumns) {
        for (const [k, v] of Object.entries(row)) {
          base[k] = v;
        }
      } else {
        for (const col of parsed.columns) {
          base[col] = row[col];
        }
      }

      for (const embed of parsed.embeds) {
        const joined = this.resolveEmbeddedRelation(relation, row, embed);
        if (!joined && embed.inner) {
          return null;
        }
        base[embed.relation] = joined;
      }

      return base;
    };

    const execute = (): QueryResponse<unknown> => {
      try {
        if (mode === 'select') {
          const allowed = this.assertCanRead(access, relation);
          if (!allowed) {
            if (cardinality === 'single') {
              return {
                data: null,
                error: createPgError('PGRST116', 'JSON object requested, multiple (or no) rows returned'),
              };
            }
            return {
              data: cardinality === 'maybeSingle' || headOnly ? null : [],
              error: null,
              ...(countExact ? { count: 0 } : {}),
            };
          }

          let rows = this.getRelationRows(relation);
          for (const fn of filters) {
            rows = rows.filter(fn);
          }

          // Project (and apply !inner filter) before counting/sorting? Wait: !inner affects rows returned!
          let projectedRows: Record<string, unknown>[] = [];
          for (const row of rows) {
            const projected = projectRow(row, selectSpec);
            if (projected !== null) {
              projectedRows.push({ __raw: row, __projected: projected });
            }
          }

          if (orders.length > 0) {
            projectedRows.sort((aWrap, bWrap) => {
              const aRaw = aWrap['__raw'] as Record<string, unknown>;
              const bRaw = bWrap['__raw'] as Record<string, unknown>;
              for (const spec of orders) {
                const cmp = compareFieldValues(
                  spec.column,
                  aRaw[spec.column],
                  bRaw[spec.column],
                  spec.ascending,
                  spec.nullsFirst,
                );
                if (cmp !== 0) {
                  return cmp;
                }
              }
              return 0;
            });
          }

          const totalCount = projectedRows.length;
          let resultRows = projectedRows.map((w) => w['__projected'] as Record<string, unknown>);

          if (rangeBounds) {
            resultRows = resultRows.slice(rangeBounds.from, rangeBounds.to + 1);
          }
          if (limitCount !== null) {
            resultRows = resultRows.slice(0, limitCount);
          }

          if (headOnly) {
            return {
              data: null,
              error: null,
              ...(countExact ? { count: totalCount } : {}),
            };
          }

          if (cardinality === 'single') {
            if (resultRows.length !== 1) {
              return {
                data: null,
                error: createPgError('PGRST116', 'JSON object requested, multiple (or no) rows returned'),
              };
            }
            return {
              data: resultRows[0] ?? null,
              error: null,
              ...(countExact ? { count: totalCount } : {}),
            };
          }

          if (cardinality === 'maybeSingle') {
            if (resultRows.length > 1) {
              return {
                data: null,
                error: createPgError('PGRST116', 'JSON object requested, multiple rows returned'),
              };
            }
            return {
              data: resultRows[0] ?? null,
              error: null,
              ...(countExact ? { count: totalCount } : {}),
            };
          }

          return {
            data: resultRows,
            error: null,
            ...(countExact ? { count: totalCount } : {}),
          };
        }

        // Views are read-only
        const rel: RelationName = relation;
        if (rel === 'gear_items_sorted' || rel === 'goals_sorted') {
          return {
            data: null,
            error: createPgError('42809', `cannot modify view "${rel}"`),
          };
        }

        const table: TableName = rel;

        if (mode === 'insert') {
          this.assertCanMutate(access, table);
          const staged = cloneTableStore(this.tables);
          const inserted: Record<string, unknown>[] = [];

          for (const raw of insertPayload) {
            const normalized = this.normalizeAndValidateInsert(table, raw, staged);
            this.pushRow(table, normalized, staged);
            inserted.push(cloneRow(normalized));
          }

          this.tables = staged;
          return finalizeMutationResult(inserted);
        }

        if (mode === 'upsert') {
          this.assertCanMutate(access, table);
          const staged = cloneTableStore(this.tables);
          const conflictCols = (upsertOptions.onConflict ?? (table === 'social_network_settings' ? 'platform' : 'id'))
            .split(',')
            .map((c) => c.trim())
            .filter((c) => c.length > 0);
          const ignoreDuplicates = Boolean(upsertOptions.ignoreDuplicates);
          const affected: Record<string, unknown>[] = [];

          for (const raw of insertPayload) {
            const currentRows = staged[table] as Record<string, unknown>[];
            const existingIndex = currentRows.findIndex((row) =>
              conflictCols.every((col) => row[col] === raw[col]),
            );

            if (existingIndex >= 0) {
              if (ignoreDuplicates) {
                continue;
              }
              const existingRow = currentRows[existingIndex];
              if (!existingRow) {
                continue;
              }
              const merged = { ...existingRow, ...raw };
              const withoutCurrent = cloneTableStore(staged);
              const pkCol = table === 'social_network_settings' ? 'platform' : 'id';
              (withoutCurrent[table] as Record<string, unknown>[]) = (
                withoutCurrent[table] as Record<string, unknown>[]
              ).filter((r) => r[pkCol] !== existingRow[pkCol]);
              const validated = this.normalizeAndValidateInsert(table, merged, withoutCurrent);
              currentRows[existingIndex] = validated;
              affected.push(cloneRow(validated));
            } else {
              const normalized = this.normalizeAndValidateInsert(table, raw, staged);
              this.pushRow(table, normalized, staged);
              affected.push(cloneRow(normalized));
            }
          }

          this.tables = staged;
          return finalizeMutationResult(affected);
        }

        if (mode === 'update') {
          this.assertCanMutate(access, table);
          const existingRows = this.getRelationRows(table);
          const matching = existingRows.filter((row) => filters.every((fn) => fn(row)));
          const pkCol = table === 'social_network_settings' ? 'platform' : 'id';
          const updatedList: Record<string, unknown>[] = [];

          for (const row of matching) {
            if (table === 'profiles') {
              this.assertCanMutate(access, table, String(row['id']));
            }
            const updated = this.validateAndMergeUpdate(table, row, updatePayload);
            this.replaceRow(table, pkCol, row[pkCol], updated);
            updatedList.push(cloneRow(updated));
          }

          return finalizeMutationResult(updatedList);
        }

        // mode === 'delete'
        this.assertCanMutate(access, table);
        const existingRows = this.getRelationRows(table);
        const matching = existingRows.filter((row) => filters.every((fn) => fn(row)));
        const pkCol = table === 'social_network_settings' ? 'platform' : 'id';
        const pks = matching.map((row) => String(row[pkCol]));
        this.deleteWithCascades(table, pks);
        return finalizeMutationResult(matching.map(cloneRow));
      } catch (err: unknown) {
        if (isPgError(err)) {
          return { data: null, error: err };
        }
        return {
          data: null,
          error: createPgError('XX000', err instanceof Error ? err.message : 'Unknown error'),
        };
      }
    };

    const finalizeMutationResult = (rows: Record<string, unknown>[]): QueryResponse<unknown> => {
      if (!hasSelectClause) {
        return {
          data: null,
          error: null,
          ...(countExact ? { count: rows.length } : {}),
        };
      }

      const projected = rows
        .map((row) => projectRow(row, selectSpec))
        .filter((r): r is Record<string, unknown> => r !== null);

      if (cardinality === 'single') {
        if (projected.length !== 1) {
          return {
            data: null,
            error: createPgError('PGRST116', 'JSON object requested, multiple (or no) rows returned'),
          };
        }
        return { data: projected[0] ?? null, error: null };
      }

      if (cardinality === 'maybeSingle') {
        if (projected.length > 1) {
          return {
            data: null,
            error: createPgError('PGRST116', 'JSON object requested, multiple rows returned'),
          };
        }
        return { data: projected[0] ?? null, error: null };
      }

      return { data: projected, error: null };
    };

    const builder = {
      select(columns?: string, options?: { count?: 'exact'; head?: boolean }) {
        hasSelectClause = true;
        selectSpec = parseSelectClause(columns);
        if (options?.count === 'exact') {
          countExact = true;
        }
        if (options?.head) {
          headOnly = true;
        }
        return builder;
      },

      insert(values: Record<string, unknown> | Record<string, unknown>[]) {
        mode = 'insert';
        insertPayload = Array.isArray(values) ? values : [values];
        return builder;
      },

      update(values: Record<string, unknown>) {
        mode = 'update';
        updatePayload = values;
        return builder;
      },

      upsert(
        values: Record<string, unknown> | Record<string, unknown>[],
        options?: { onConflict?: string; ignoreDuplicates?: boolean },
      ) {
        mode = 'upsert';
        insertPayload = Array.isArray(values) ? values : [values];
        upsertOptions = options ?? {};
        return builder;
      },

      delete() {
        mode = 'delete';
        return builder;
      },

      eq(column: string, value: unknown) {
        filters.push((row) => {
          validateFilterValue(column, value);
          if (TIMESTAMP_COLUMNS.has(column) && typeof row[column] === 'string' && typeof value === 'string') {
            return Date.parse(row[column]) === Date.parse(value);
          }
          return row[column] === value;
        });
        return builder;
      },

      neq(column: string, value: unknown) {
        filters.push((row) => {
          validateFilterValue(column, value);
          return row[column] !== value;
        });
        return builder;
      },

      in(column: string, values: ReadonlyArray<unknown>) {
        filters.push((row) => {
          for (const val of values) {
            validateFilterValue(column, val);
          }
          return values.includes(row[column]);
        });
        return builder;
      },

      is(column: string, value: null | boolean) {
        filters.push((row) => row[column] === value);
        return builder;
      },

      gte(column: string, value: unknown) {
        filters.push((row) => {
          const rowVal = row[column];
          if (rowVal === null || rowVal === undefined) {
            return false;
          }
          if (TIMESTAMP_COLUMNS.has(column) && typeof rowVal === 'string' && typeof value === 'string') {
            return Date.parse(rowVal) >= Date.parse(value);
          }
          return Number(rowVal) >= Number(value);
        });
        return builder;
      },

      lte(column: string, value: unknown) {
        filters.push((row) => {
          const rowVal = row[column];
          if (rowVal === null || rowVal === undefined) {
            return false;
          }
          if (TIMESTAMP_COLUMNS.has(column) && typeof rowVal === 'string' && typeof value === 'string') {
            return Date.parse(rowVal) <= Date.parse(value);
          }
          return Number(rowVal) <= Number(value);
        });
        return builder;
      },

      or(expression: string) {
        const clauses = splitTopLevelCommas(expression);
        const matchers: FilterFn[] = [];

        for (const clause of clauses) {
          const dot1 = clause.indexOf('.');
          const dot2 = clause.indexOf('.', dot1 + 1);
          if (dot1 <= 0 || dot2 <= dot1 + 1) {
            continue;
          }
          const col = clause.slice(0, dot1);
          const op = clause.slice(dot1 + 1, dot2);
          const val = clause.slice(dot2 + 1);

          if (op === 'ilike') {
            const regex = compileIlikeRegex(val);
            matchers.push((row) => {
              const cell = row[col];
              return typeof cell === 'string' && regex.test(cell);
            });
          } else if (op === 'eq') {
            matchers.push((row) => String(row[col]) === val);
          }
        }

        filters.push((row) => matchers.some((fn) => fn(row)));
        return builder;
      },

      order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
        const ascending = options?.ascending ?? true;
        const nullsFirst = options?.nullsFirst ?? !ascending;
        orders.push({ column, ascending, nullsFirst });
        return builder;
      },

      range(from: number, to: number) {
        rangeBounds = { from, to };
        return builder;
      },

      limit(count: number) {
        limitCount = count;
        return builder;
      },

      single() {
        cardinality = 'single';
        return Promise.resolve(execute()) as Promise<QueryResponse<RowFor<T>>>;
      },

      maybeSingle() {
        cardinality = 'maybeSingle';
        return Promise.resolve(execute()) as Promise<QueryResponse<RowFor<T> | null>>;
      },

      then<TResult1 = QueryResponse<unknown>, TResult2 = never>(
        onfulfilled?: ((value: QueryResponse<unknown>) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ): Promise<TResult1 | TResult2> {
        return Promise.resolve(execute()).then(onfulfilled, onrejected);
      },
    };

    return builder;
  }

  private executeRpc(
    fnName: string,
    args: Record<string, unknown> | undefined,
    access: ClientAccessContext,
  ): Promise<QueryResponse<unknown>> {
    try {
      if (fnName === 'ping') {
        if (this.pingError) {
          return Promise.resolve({ data: null, error: this.pingError });
        }
        return Promise.resolve({ data: true, error: null });
      }

      if (
        fnName === 'create_shoot_session_with_children' ||
        fnName === 'create_shot_item' ||
        fnName === 'create_shoot_gear_check'
      ) {
        if (!access.bypassRls) {
          const userId = access.getCurrentUserId();
          if (!userId || !this.isDuoMember(userId)) {
            return Promise.resolve({
              data: null,
              error: createPgError('42501', `permission denied for function ${fnName}`),
            });
          }
        }
      }

      if (fnName === 'create_shoot_session_with_children') {
        const pSession = (args?.['p_session'] ?? {}) as Record<string, unknown>;
        const pShots = Array.isArray(args?.['p_shots'])
          ? (args['p_shots'] as Record<string, unknown>[])
          : [];
        const pChecks = Array.isArray(args?.['p_gear_checks'])
          ? (args['p_gear_checks'] as Record<string, unknown>[])
          : [];

        // Snapshot for atomic rollback
        const snapshot = cloneTableStore(this.tables);
        try {
          const sessionRow = this.normalizeAndValidateInsert(
            'shoot_sessions',
            pSession,
            this.tables,
          );
          this.pushRow('shoot_sessions', sessionRow, this.tables);
          const sessionId = String(sessionRow['id']);

          for (let i = 0; i < pShots.length; i += 1) {
            const shot = pShots[i] ?? {};
            const normalizedContentId =
              shot['content_item_id'] === '' ? null : shot['content_item_id'];
            const shotRow = this.normalizeAndValidateInsert(
              'shot_items',
              {
                ...shot,
                shoot_session_id: sessionId,
                content_item_id: normalizedContentId,
                sort_order: shot['sort_order'] ?? i,
              },
              this.tables,
            );
            this.pushRow('shot_items', shotRow, this.tables);
          }

          for (let i = 0; i < pChecks.length; i += 1) {
            const check = pChecks[i] ?? {};
            const normalizedGearId = check['gear_item_id'] === '' ? null : check['gear_item_id'];
            const checkRow = this.normalizeAndValidateInsert(
              'shoot_gear_checks',
              {
                ...check,
                shoot_session_id: sessionId,
                gear_item_id: normalizedGearId,
                sort_order: check['sort_order'] ?? i,
              },
              this.tables,
            );
            this.pushRow('shoot_gear_checks', checkRow, this.tables);
          }

          return Promise.resolve({ data: sessionId, error: null });
        } catch (err: unknown) {
          this.tables = snapshot;
          throw err;
        }
      }

      if (fnName === 'create_shot_item') {
        const pShot = (args?.['p_shot'] ?? {}) as Record<string, unknown>;
        const sessionId = requireUuid(pShot['shoot_session_id'], 'shot_items.shoot_session_id');
        let sortOrder =
          pShot['sort_order'] === undefined || pShot['sort_order'] === null
            ? null
            : requireNumber(pShot['sort_order'], 'shot_items.sort_order');

        if (sortOrder === null) {
          const existingForSession = this.tables.shot_items.filter(
            (s) => s.shoot_session_id === sessionId,
          );
          sortOrder =
            existingForSession.length === 0
              ? 0
              : Math.max(...existingForSession.map((s) => s.sort_order)) + 1;
        }

        const normalizedContentId =
          pShot['content_item_id'] === '' ? null : pShot['content_item_id'];
        const created = this.normalizeAndValidateInsert(
          'shot_items',
          {
            ...pShot,
            shoot_session_id: sessionId,
            content_item_id: normalizedContentId,
            sort_order: sortOrder,
          },
          this.tables,
        );
        this.pushRow('shot_items', created, this.tables);
        return Promise.resolve({ data: cloneRow(created), error: null });
      }

      if (fnName === 'create_shoot_gear_check') {
        const pCheck = (args?.['p_check'] ?? {}) as Record<string, unknown>;
        const sessionId = requireUuid(
          pCheck['shoot_session_id'],
          'shoot_gear_checks.shoot_session_id',
        );
        let sortOrder =
          pCheck['sort_order'] === undefined || pCheck['sort_order'] === null
            ? null
            : requireNumber(pCheck['sort_order'], 'shoot_gear_checks.sort_order');

        if (sortOrder === null) {
          const existingForSession = this.tables.shoot_gear_checks.filter(
            (c) => c.shoot_session_id === sessionId,
          );
          sortOrder =
            existingForSession.length === 0
              ? 0
              : Math.max(...existingForSession.map((c) => c.sort_order)) + 1;
        }

        const normalizedGearId = pCheck['gear_item_id'] === '' ? null : pCheck['gear_item_id'];
        const created = this.normalizeAndValidateInsert(
          'shoot_gear_checks',
          {
            ...pCheck,
            shoot_session_id: sessionId,
            gear_item_id: normalizedGearId,
            sort_order: sortOrder,
          },
          this.tables,
        );
        this.pushRow('shoot_gear_checks', created, this.tables);
        return Promise.resolve({ data: cloneRow(created), error: null });
      }

      return Promise.resolve({
        data: null,
        error: createPgError('42883', `function public.${fnName} does not exist`),
      });
    } catch (err: unknown) {
      if (isPgError(err)) {
        return Promise.resolve({ data: null, error: err });
      }
      return Promise.resolve({
        data: null,
        error: createPgError('XX000', err instanceof Error ? err.message : 'RPC error'),
      });
    }
  }

  private buildClient(access: ClientAccessContext): AppSupabaseClient {
    const clientImpl = {
      from: <T extends RelationName>(relation: T) => this.createQueryBuilder(relation, access),

      rpc: (fnName: string, args?: Record<string, unknown>) =>
        this.executeRpc(fnName, args, access),

      auth: {
        signInWithPassword: async (credentials: {
          email: string;
          password: string;
        }): Promise<{
          data: { user: InMemoryAuthUser | null; session: { access_token: string } | null };
          error: AuthErrorShape | null;
        }> => {
          const normalizedEmail = credentials.email.trim().toLowerCase();
          const user = Array.from(this.authUsers.values()).find(
            (u) => u.email === normalizedEmail,
          );
          if (!user || user.password !== credentials.password) {
            return {
              data: { user: null, session: null },
              error: { message: 'Invalid login credentials', status: 400 },
            };
          }

          const token = this.createAuthSession(user.id);
          access.setCurrentUserId(user.id);
          access.setAuthCookie(token);

          return {
            data: {
              user: { ...user },
              session: { access_token: token },
            },
            error: null,
          };
        },

        getUser: async (): Promise<{
          data: { user: InMemoryAuthUser | null };
          error: AuthErrorShape | null;
        }> => {
          const token = access.getCookieToken();
          if (!token || !token.trim()) {
            return {
              data: { user: null },
              error: { message: 'Auth session missing!', status: 400 },
            };
          }

          const session = this.authSessions.get(token);
          if (!session || session.expiresAtMs <= Date.now()) {
            if (session) {
              this.authSessions.delete(token);
            }
            return {
              data: { user: null },
              error: { message: 'Invalid Refresh Token', status: 401 },
            };
          }

          const user = this.authUsers.get(session.userId);
          if (!user) {
            return {
              data: { user: null },
              error: { message: 'User not found', status: 404 },
            };
          }

          access.setCurrentUserId(user.id);
          return {
            data: { user: { ...user } },
            error: null,
          };
        },

        getClaims: async (): Promise<{
          data: { claims: { sub: string; email: string } } | null;
          error: AuthErrorShape | null;
        }> => {
          const token = access.getCookieToken();
          if (!token || !token.trim()) {
            return {
              data: null,
              error: { message: 'Auth session missing!', status: 400 },
            };
          }

          const session = this.authSessions.get(token);
          if (!session || session.expiresAtMs <= Date.now()) {
            if (session) {
              this.authSessions.delete(token);
            }
            return {
              data: null,
              error: { message: 'Invalid Refresh Token', status: 401 },
            };
          }

          const user = this.authUsers.get(session.userId);
          if (!user) {
            return {
              data: null,
              error: { message: 'User not found', status: 404 },
            };
          }

          access.setCurrentUserId(user.id);
          return {
            data: {
              claims: {
                sub: user.id,
                email: user.email,
              },
            },
            error: null,
          };
        },

        signOut: async (): Promise<{ error: AuthErrorShape | null }> => {
          const token = access.getCookieToken();
          if (token) {
            this.authSessions.delete(token);
          }
          access.setCurrentUserId(null);
          access.clearAuthCookie();
          return { error: null };
        },

        admin: {
          listUsers: async (_params?: { page?: number; perPage?: number }) => ({
            data: {
              users: Array.from(this.authUsers.values()).map((u) => ({ ...u })),
            },
            error: null as AuthErrorShape | null,
          }),

          createUser: async (attrs: {
            email: string;
            password: string;
            email_confirm?: boolean;
            user_metadata?: Record<string, Json>;
          }) => {
            const email = attrs.email.trim().toLowerCase();
            if (Array.from(this.authUsers.values()).some((u) => u.email === email)) {
              return {
                data: { user: null },
                error: { message: 'User already registered', status: 422 } satisfies AuthErrorShape,
              };
            }
            const nowPg = nowPgTimestamptz();
            const user: InMemoryAuthUser = {
              id: randomUUID(),
              email,
              password: attrs.password,
              email_confirmed_at: attrs.email_confirm ? nowPg : null,
              user_metadata: attrs.user_metadata ?? {},
              created_at: nowPg,
              updated_at: nowPg,
            };
            this.authUsers.set(user.id, user);
            return { data: { user: { ...user } }, error: null as AuthErrorShape | null };
          },

          updateUserById: async (
            id: string,
            attrs: {
              password?: string;
              email_confirm?: boolean;
              user_metadata?: Record<string, Json>;
            },
          ) => {
            const existing = this.authUsers.get(id);
            if (!existing) {
              return {
                data: { user: null },
                error: { message: 'User not found', status: 404 } satisfies AuthErrorShape,
              };
            }
            const updated: InMemoryAuthUser = {
              ...existing,
              password: attrs.password ?? existing.password,
              email_confirmed_at:
                attrs.email_confirm === true
                  ? existing.email_confirmed_at ?? nowPgTimestamptz()
                  : existing.email_confirmed_at,
              user_metadata: attrs.user_metadata ?? existing.user_metadata,
              updated_at: nowPgTimestamptz(),
            };
            this.authUsers.set(id, updated);
            return { data: { user: { ...updated } }, error: null as AuthErrorShape | null };
          },
        },
      },
    };

    // Documented test-double boundary: implements the SupabaseClient<Database> surface
    // (`from`, `rpc`, `auth`) consumed by Nitro repositories, services, and seed script.
    return clientImpl as unknown as AppSupabaseClient;
  }
}

export function createInMemorySupabaseStore(): InMemorySupabaseStore {
  return new InMemorySupabaseStore();
}
