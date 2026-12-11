import type { Database } from '#shared/types/database';
import {
  GOAL_METRIC_TYPES,
  GOAL_PLATFORMS,
  GOAL_STATUSES,
  type GoalListQuery,
  type GoalMetricType,
  type GoalPlatform,
  type GoalStatus,
} from '#shared/types/goals';
import type { AppSupabaseClient } from '../utils/supabase';
import {
  requireViewField,
  throwIfPostgrestError,
  toDomainEnum,
  toIsoUtc,
  toIsoUtcNullable,
} from './shared';

type GoalTableRow = Database['public']['Tables']['goals']['Row'];
type GoalSortedRow = Database['public']['Views']['goals_sorted']['Row'];
type GoalUpdateRow = Database['public']['Tables']['goals']['Update'];

export interface GoalRecord {
  id: string;
  title: string;
  platform: GoalPlatform;
  metricType: GoalMetricType;
  targetValue: number;
  currentValue: number;
  deadline: string | null;
  completedAt: string | null;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export type GoalUpdatePatch = Partial<Omit<GoalRecord, 'id' | 'createdAt'>>;

export interface GoalRepository {
  list(query: GoalListQuery): Promise<{ items: GoalRecord[]; total: number }>;
  listActiveByMetricType(
    metricType: GoalMetricType,
    allowedPlatforms?: ReadonlyArray<GoalPlatform>,
  ): Promise<GoalRecord[]>;
  listTopActive(
    limit: number,
    allowedPlatforms?: ReadonlyArray<GoalPlatform>,
  ): Promise<GoalRecord[]>;
  findById(id: string): Promise<GoalRecord | null>;
  create(input: GoalRecord): Promise<GoalRecord>;
  update(id: string, patch: GoalUpdatePatch): Promise<GoalRecord | null>;
  deleteById(id: string): Promise<boolean>;
}

function toGoalRecord(row: GoalTableRow): GoalRecord {
  return {
    id: row.id,
    title: row.title,
    platform: toDomainEnum(row.platform, GOAL_PLATFORMS, 'goals.platform'),
    metricType: toDomainEnum(row.metric_type, GOAL_METRIC_TYPES, 'goals.metric_type'),
    targetValue: row.target_value,
    currentValue: row.current_value,
    deadline: toIsoUtcNullable(row.deadline),
    completedAt: toIsoUtcNullable(row.completed_at),
    status: toDomainEnum(row.status, GOAL_STATUSES, 'goals.status'),
    createdAt: toIsoUtc(row.created_at),
    updatedAt: toIsoUtc(row.updated_at),
  };
}

function toGoalRecordFromView(row: GoalSortedRow): GoalRecord {
  return {
    id: requireViewField(row.id, 'goals_sorted.id'),
    title: requireViewField(row.title, 'goals_sorted.title'),
    platform: toDomainEnum(
      requireViewField(row.platform, 'goals_sorted.platform'),
      GOAL_PLATFORMS,
      'goals_sorted.platform',
    ),
    metricType: toDomainEnum(
      requireViewField(row.metric_type, 'goals_sorted.metric_type'),
      GOAL_METRIC_TYPES,
      'goals_sorted.metric_type',
    ),
    targetValue: requireViewField(row.target_value, 'goals_sorted.target_value'),
    currentValue: requireViewField(row.current_value, 'goals_sorted.current_value'),
    deadline: toIsoUtcNullable(row.deadline),
    completedAt: toIsoUtcNullable(row.completed_at),
    status: toDomainEnum(
      requireViewField(row.status, 'goals_sorted.status'),
      GOAL_STATUSES,
      'goals_sorted.status',
    ),
    createdAt: toIsoUtc(requireViewField(row.created_at, 'goals_sorted.created_at')),
    updatedAt: toIsoUtc(requireViewField(row.updated_at, 'goals_sorted.updated_at')),
  };
}

export function createGoalRepository(supabase: AppSupabaseClient): GoalRepository {
  return {
    async list(query: GoalListQuery): Promise<{ items: GoalRecord[]; total: number }> {
      const offset = (query.page - 1) * query.limit;

      let builder = supabase.from('goals_sorted').select('*', { count: 'exact' });

      if (query.status) {
        builder = builder.eq('status', query.status);
      }
      if (query.platform) {
        builder = builder.eq('platform', query.platform);
      }
      if (query.metricType) {
        builder = builder.eq('metric_type', query.metricType);
      }

      const { data, count, error } = await builder
        .order('active_rank', { ascending: true })
        .order('deadline', { ascending: true, nullsFirst: false })
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false })
        .range(offset, offset + query.limit - 1);

      throwIfPostgrestError(error);

      return {
        items: (data ?? []).map(toGoalRecordFromView),
        total: count ?? 0,
      };
    },

    async listActiveByMetricType(
      metricType: GoalMetricType,
      allowedPlatforms?: ReadonlyArray<GoalPlatform>,
    ): Promise<GoalRecord[]> {
      if (allowedPlatforms && allowedPlatforms.length === 0) {
        return [];
      }

      let builder = supabase
        .from('goals_sorted')
        .select('*')
        .eq('status', 'ACTIVE')
        .eq('metric_type', metricType);

      if (allowedPlatforms) {
        builder = builder.in('platform', [...allowedPlatforms]);
      }

      const { data, error } = await builder
        .order('deadline', { ascending: true, nullsFirst: false })
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false });

      throwIfPostgrestError(error);
      return (data ?? []).map(toGoalRecordFromView);
    },

    async listTopActive(
      limit: number,
      allowedPlatforms?: ReadonlyArray<GoalPlatform>,
    ): Promise<GoalRecord[]> {
      if (allowedPlatforms && allowedPlatforms.length === 0) {
        return [];
      }

      let builder = supabase.from('goals_sorted').select('*').eq('status', 'ACTIVE');

      if (allowedPlatforms) {
        builder = builder.in('platform', [...allowedPlatforms]);
      }

      const { data, error } = await builder
        .order('deadline', { ascending: true, nullsFirst: false })
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit);

      throwIfPostgrestError(error);
      return (data ?? []).map(toGoalRecordFromView);
    },

    async findById(id: string): Promise<GoalRecord | null> {
      const { data, error } = await supabase
        .from('goals')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      return data ? toGoalRecord(data) : null;
    },

    async create(input: GoalRecord): Promise<GoalRecord> {
      const { data: created, error } = await supabase
        .from('goals')
        .insert({
          id: input.id,
          title: input.title,
          platform: input.platform,
          metric_type: input.metricType,
          target_value: input.targetValue,
          current_value: input.currentValue,
          deadline: input.deadline,
          completed_at: input.completedAt,
          status: input.status,
          created_at: input.createdAt,
          updated_at: input.updatedAt,
        })
        .select('*')
        .single();

      throwIfPostgrestError(error);
      if (!created) {
        throw new Error('Failed to insert goal record.');
      }
      return toGoalRecord(created);
    },

    async update(id: string, patch: GoalUpdatePatch): Promise<GoalRecord | null> {
      const updatePayload: GoalUpdateRow = {};
      if (patch.title !== undefined) updatePayload.title = patch.title;
      if (patch.platform !== undefined) updatePayload.platform = patch.platform;
      if (patch.metricType !== undefined) updatePayload.metric_type = patch.metricType;
      if (patch.targetValue !== undefined) updatePayload.target_value = patch.targetValue;
      if (patch.currentValue !== undefined) updatePayload.current_value = patch.currentValue;
      if (patch.deadline !== undefined) updatePayload.deadline = patch.deadline;
      if (patch.completedAt !== undefined) updatePayload.completed_at = patch.completedAt;
      if (patch.status !== undefined) updatePayload.status = patch.status;
      if (patch.updatedAt !== undefined) updatePayload.updated_at = patch.updatedAt;

      const { data: updated, error } = await supabase
        .from('goals')
        .update(updatePayload)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      throwIfPostgrestError(error);
      return updated ? toGoalRecord(updated) : null;
    },

    async deleteById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('goals')
        .delete()
        .eq('id', id)
        .select('id');

      throwIfPostgrestError(error);
      return (data?.length ?? 0) > 0;
    },
  };
}
