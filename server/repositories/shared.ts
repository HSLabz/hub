import type { UserRole, UserSummary } from '#shared/types/auth';
import {
  CONTENT_FORMATS,
  CONTENT_PILLARS,
  CONTENT_STATUSES,
  type ContentItemSummary,
} from '#shared/types/editorial';
import {
  AppError,
  conflictError,
  internalServerError,
  notFoundError,
  unauthorizedError,
  validationError,
} from '../utils/api-error';
import type { AppSupabaseClient } from '../utils/supabase';

const USER_ROLES: readonly UserRole[] = ['FOUNDER'] as const;

/**
 * Normalizes any Postgres `timestamptz` representation (`+00:00`, space separator, etc.)
 * into strict ISO 8601 UTC format (`YYYY-MM-DDTHH:mm:ss.sssZ`).
 */
export function toIsoUtc(timestamp: string): string {
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid timestamp value: "${timestamp}"`);
  }
  return parsed.toISOString();
}

export function toIsoUtcNullable(timestamp: string | null): string | null {
  return timestamp === null ? null : toIsoUtc(timestamp);
}

/**
 * Escapes `\`, `%`, `_`, and `"` for safe use inside PostgREST `.or(...)` `ilike` filters
 * with double-quoted values (e.g. `title.ilike."%escaped%"`).
 */
export function escapePostgrestIlike(term: string): string {
  return term.replace(/[\\%_"]/g, '\\$&');
}

/**
 * Narrows a database string column against a known literal union without unsafe type assertions.
 */
export function toDomainEnum<T extends string>(
  value: string,
  allowed: readonly T[],
  fieldName: string,
): T {
  const matched = allowed.find((candidate) => candidate === value);
  if (matched === undefined) {
    throw new Error(`Invalid enum value "${value}" for ${fieldName}.`);
  }
  return matched;
}

/**
 * Reads a non-null field from a Postgres view row where generated types mark columns nullable.
 */
export function requireViewField<T>(value: T | null, fieldName: string): T {
  if (value === null) {
    throw new Error(`Unexpected null value for view field "${fieldName}".`);
  }
  return value;
}

/**
 * Maps PostgreSQL / PostgREST errors to domain `AppError` instances without leaking SQL details.
 */
export function mapPostgrestError(error: unknown): AppError {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
      ? error.code
      : '';

  switch (code) {
    case '23505':
      return conflictError('Conflit avec une ressource existante.');
    case '23503':
      return notFoundError('Ressource liée introuvable.');
    case '23514':
    case '22P02':
      return validationError([], 'Les données soumises sont invalides.');
    case '42501':
    case 'PGRST301':
      return unauthorizedError('Authentification requise.');
    default:
      return internalServerError('Une erreur interne est survenue.');
  }
}

export function throwIfPostgrestError(error: unknown): void {
  if (error) {
    throw mapPostgrestError(error);
  }
}

export async function fetchUserSummariesMap(
  supabase: AppSupabaseClient,
  userIds: ReadonlyArray<string | null | undefined>,
): Promise<Map<string, UserSummary>> {
  const uniqueIds = Array.from(
    new Set(userIds.filter((id): id is string => typeof id === 'string' && id.length > 0)),
  );

  if (uniqueIds.length === 0) {
    return new Map();
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, name, role, avatar_color')
    .in('id', uniqueIds);

  throwIfPostgrestError(error);

  const map = new Map<string, UserSummary>();
  for (const row of data ?? []) {
    map.set(row.id, {
      id: row.id,
      email: row.email,
      name: row.name,
      role: toDomainEnum(row.role, USER_ROLES, 'profiles.role'),
      avatarColor: row.avatar_color,
    });
  }
  return map;
}

export async function fetchContentSummariesMap(
  supabase: AppSupabaseClient,
  contentItemIds: ReadonlyArray<string | null | undefined>,
): Promise<Map<string, ContentItemSummary>> {
  const uniqueIds = Array.from(
    new Set(
      contentItemIds.filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  );

  if (uniqueIds.length === 0) {
    return new Map();
  }

  const { data, error } = await supabase
    .from('content_items')
    .select('id, title, pillar, format, status, assignee_id')
    .in('id', uniqueIds);

  throwIfPostgrestError(error);

  const rows = data ?? [];
  const usersMap = await fetchUserSummariesMap(
    supabase,
    rows.map((row) => row.assignee_id),
  );

  const map = new Map<string, ContentItemSummary>();
  for (const row of rows) {
    map.set(row.id, {
      id: row.id,
      title: row.title,
      pillar: toDomainEnum(row.pillar, CONTENT_PILLARS, 'content_items.pillar'),
      format: toDomainEnum(row.format, CONTENT_FORMATS, 'content_items.format'),
      status: toDomainEnum(row.status, CONTENT_STATUSES, 'content_items.status'),
      assignee: row.assignee_id ? (usersMap.get(row.assignee_id) ?? null) : null,
    });
  }
  return map;
}
