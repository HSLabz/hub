import type { AuthUser, UserRole, UserSummary } from '#shared/types/auth';
import type { Database } from '#shared/types/database';
import type { AppSupabaseClient } from '../utils/supabase';
import { throwIfPostgrestError, toDomainEnum, toIsoUtc } from './shared';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];

const USER_ROLES: readonly UserRole[] = ['FOUNDER'] as const;

export interface UserRepository {
  findById(id: string): Promise<AuthUser | null>;
  findAllSummaries(): Promise<UserSummary[]>;
}

function toAuthUser(row: ProfileRow): AuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: toDomainEnum(row.role, USER_ROLES, 'profiles.role'),
    avatarColor: row.avatar_color,
    createdAt: toIsoUtc(row.created_at),
    updatedAt: toIsoUtc(row.updated_at),
  };
}

function toUserSummary(
  row: Pick<ProfileRow, 'id' | 'email' | 'name' | 'role' | 'avatar_color'>,
): UserSummary {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: toDomainEnum(row.role, USER_ROLES, 'profiles.role'),
    avatarColor: row.avatar_color,
  };
}

export function createUserRepository(supabase: AppSupabaseClient): UserRepository {
  return {
    async findById(id: string): Promise<AuthUser | null> {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, name, role, avatar_color, created_at, updated_at')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      return data ? toAuthUser(data) : null;
    },

    async findAllSummaries(): Promise<UserSummary[]> {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, email, name, role, avatar_color')
        .order('created_at', { ascending: true })
        .order('name', { ascending: true });

      throwIfPostgrestError(error);
      return (data ?? []).map(toUserSummary);
    },
  };
}
