import type { Database } from '#shared/types/database';
import {
  METRIC_PLATFORMS,
  type MetricPlatform,
  type MetricSnapshot,
  type MetricSnapshotListQuery,
} from '#shared/types/goals';
import type { AppSupabaseClient } from '../utils/supabase';
import {
  fetchUserSummariesMap,
  throwIfPostgrestError,
  toDomainEnum,
  toIsoUtc,
} from './shared';

type MetricSnapshotRow = Database['public']['Tables']['metric_snapshots']['Row'];

export interface NewMetricSnapshotRecord {
  id: string;
  platform: MetricPlatform;
  recordedAt: string;
  followersCount: number;
  monthlyViews: number | null;
  notes: string | null;
  createdById: string;
  createdAt: string;
}

export interface LatestPlatformMetricsMap {
  latestFollowersByPlatform: Map<MetricPlatform, number>;
  latestMonthlyViewsByPlatform: Map<MetricPlatform, number>;
}

export interface LightMetricSnapshot {
  followersCount: number;
  recordedAt: string;
}

export interface MetricSnapshotRepository {
  list(query: MetricSnapshotListQuery): Promise<{ items: MetricSnapshot[]; total: number }>;
  listAllAsc(): Promise<MetricSnapshot[]>;
  findLatestMetricsByPlatform(): Promise<LatestPlatformMetricsMap>;
  findLatestTwoByPlatform(): Promise<Record<MetricPlatform, LightMetricSnapshot[]>>;
  findById(id: string): Promise<MetricSnapshot | null>;
  create(input: NewMetricSnapshotRecord): Promise<MetricSnapshot>;
  deleteById(id: string): Promise<boolean>;
}

async function hydrateMetricSnapshots(
  supabase: AppSupabaseClient,
  rows: MetricSnapshotRow[],
): Promise<MetricSnapshot[]> {
  if (rows.length === 0) {
    return [];
  }

  const usersMap = await fetchUserSummariesMap(
    supabase,
    rows.map((row) => row.created_by_id),
  );

  return rows.map((row) => ({
    id: row.id,
    platform: toDomainEnum(row.platform, METRIC_PLATFORMS, 'metric_snapshots.platform'),
    recordedAt: toIsoUtc(row.recorded_at),
    followersCount: row.followers_count,
    monthlyViews: row.monthly_views,
    notes: row.notes,
    createdById: row.created_by_id,
    createdBy: usersMap.get(row.created_by_id) ?? null,
    createdAt: toIsoUtc(row.created_at),
  }));
}

export function createMetricSnapshotRepository(
  supabase: AppSupabaseClient,
): MetricSnapshotRepository {
  return {
    async list(
      query: MetricSnapshotListQuery,
    ): Promise<{ items: MetricSnapshot[]; total: number }> {
      const offset = (query.page - 1) * query.limit;

      let builder = supabase.from('metric_snapshots').select('*', { count: 'exact' });
      if (query.platform) {
        builder = builder.eq('platform', query.platform);
      }

      const { data, count, error } = await builder
        .order('recorded_at', { ascending: false })
        .order('created_at', { ascending: false })
        .range(offset, offset + query.limit - 1);

      throwIfPostgrestError(error);

      const items = await hydrateMetricSnapshots(supabase, data ?? []);
      return {
        items,
        total: count ?? 0,
      };
    },

    async listAllAsc(): Promise<MetricSnapshot[]> {
      const { data, error } = await supabase
        .from('metric_snapshots')
        .select('*')
        .order('recorded_at', { ascending: true })
        .order('created_at', { ascending: true });

      throwIfPostgrestError(error);
      return hydrateMetricSnapshots(supabase, data ?? []);
    },

    async findLatestMetricsByPlatform(): Promise<LatestPlatformMetricsMap> {
      const { data, error } = await supabase
        .from('metric_snapshots')
        .select('platform, followers_count, monthly_views')
        .order('recorded_at', { ascending: false })
        .order('created_at', { ascending: false });

      throwIfPostgrestError(error);

      const latestFollowersByPlatform = new Map<MetricPlatform, number>();
      const latestMonthlyViewsByPlatform = new Map<MetricPlatform, number>();

      for (const row of data ?? []) {
        const platform = toDomainEnum(
          row.platform,
          METRIC_PLATFORMS,
          'metric_snapshots.platform',
        );
        if (!latestFollowersByPlatform.has(platform)) {
          latestFollowersByPlatform.set(platform, row.followers_count);
        }
        if (row.monthly_views !== null && !latestMonthlyViewsByPlatform.has(platform)) {
          latestMonthlyViewsByPlatform.set(platform, row.monthly_views);
        }
      }

      return {
        latestFollowersByPlatform,
        latestMonthlyViewsByPlatform,
      };
    },

    async findLatestTwoByPlatform(): Promise<Record<MetricPlatform, LightMetricSnapshot[]>> {
      const results = await Promise.all(
        METRIC_PLATFORMS.map(async (platform) => {
          const { data, error } = await supabase
            .from('metric_snapshots')
            .select('followers_count, recorded_at')
            .eq('platform', platform)
            .order('recorded_at', { ascending: false })
            .order('created_at', { ascending: false })
            .limit(2);

          throwIfPostgrestError(error);
          return (data ?? []).map((row) => ({
            followersCount: row.followers_count,
            recordedAt: toIsoUtc(row.recorded_at),
          }));
        }),
      );

      return {
        INSTAGRAM: results[0] ?? [],
        TIKTOK: results[1] ?? [],
        YOUTUBE: results[2] ?? [],
      };
    },

    async findById(id: string): Promise<MetricSnapshot | null> {
      const { data, error } = await supabase
        .from('metric_snapshots')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!data) {
        return null;
      }

      const [hydrated] = await hydrateMetricSnapshots(supabase, [data]);
      return hydrated ?? null;
    },

    async create(input: NewMetricSnapshotRecord): Promise<MetricSnapshot> {
      const { data: created, error } = await supabase
        .from('metric_snapshots')
        .insert({
          id: input.id,
          platform: input.platform,
          recorded_at: input.recordedAt,
          followers_count: input.followersCount,
          monthly_views: input.monthlyViews,
          notes: input.notes,
          created_by_id: input.createdById,
          created_at: input.createdAt,
        })
        .select('*')
        .single();

      throwIfPostgrestError(error);
      if (!created) {
        throw new Error('Failed to insert metric snapshot record.');
      }

      const [hydrated] = await hydrateMetricSnapshots(supabase, [created]);
      if (!hydrated) {
        throw new Error('Failed to hydrate created metric snapshot record.');
      }
      return hydrated;
    },

    async deleteById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('metric_snapshots')
        .delete()
        .eq('id', id)
        .select('id');

      throwIfPostgrestError(error);
      return (data?.length ?? 0) > 0;
    },
  };
}
