import { randomUUID } from 'node:crypto';
import type { PaginationMeta } from '#shared/types/api';
import {
  METRIC_PLATFORMS,
  type CreateMetricSnapshotInput,
  type MetricPlatform,
  type MetricSnapshot,
  type MetricSnapshotListQuery,
  type MetricSnapshotsOverview,
  type PlatformMetricSummary,
} from '#shared/types/goals';
import type { MetricSnapshotRepository } from '../repositories/metric-snapshot.repository';
import type { SocialNetworkSettingsRepository } from '../repositories/social-network-settings.repository';
import { notFoundError } from '../utils/api-error';

export interface MetricSnapshotServiceDeps {
  metricSnapshotRepository: MetricSnapshotRepository;
  socialNetworkSettingsRepository: Pick<
    SocialNetworkSettingsRepository,
    'listEnabledPlatforms'
  >;
  now?: () => Date;
}

export interface ListMetricSnapshotsResult {
  items: MetricSnapshot[];
  meta: PaginationMeta;
}

export function createMetricSnapshotService(deps: MetricSnapshotServiceDeps) {
  const snapshotRepo = deps.metricSnapshotRepository;
  const settingsRepo = deps.socialNetworkSettingsRepository;
  const getNow = deps.now ?? (() => new Date());

  return {
    async listSnapshots(query: MetricSnapshotListQuery): Promise<ListMetricSnapshotsResult> {
      const { items, total } = await snapshotRepo.list(query);
      return {
        items,
        meta: {
          total,
          page: query.page,
          limit: query.limit,
        },
      };
    },

    async getOverview(): Promise<MetricSnapshotsOverview> {
      const [snapshotsAsc, enabledPlatforms] = await Promise.all([
        snapshotRepo.listAllAsc(),
        settingsRepo.listEnabledPlatforms(),
      ]);
      const enabledSet = new Set<MetricPlatform>(enabledPlatforms);
      const byPlatform = new Map<MetricPlatform, MetricSnapshot[]>(
        METRIC_PLATFORMS.map((platform) => [platform, []]),
      );

      for (const snapshot of snapshotsAsc) {
        const list = byPlatform.get(snapshot.platform);
        if (list) {
          list.push(snapshot);
        }
      }

      let totalFollowers = 0;
      let totalMonthlyViews = 0;

      const platforms: PlatformMetricSummary[] = METRIC_PLATFORMS.map((platform) => {
        const history = byPlatform.get(platform) ?? [];
        const latest = history.length > 0 ? (history[history.length - 1] ?? null) : null;
        const previous = history.length > 1 ? (history[history.length - 2] ?? null) : null;

        const followersDelta =
          latest && previous ? latest.followersCount - previous.followersCount : null;
        const monthlyViewsDelta =
          latest &&
          previous &&
          latest.monthlyViews !== null &&
          previous.monthlyViews !== null
            ? latest.monthlyViews - previous.monthlyViews
            : null;

        if (latest && enabledSet.has(platform)) {
          totalFollowers += latest.followersCount;
          if (latest.monthlyViews !== null) {
            totalMonthlyViews += latest.monthlyViews;
          }
        }

        return {
          platform,
          latest,
          previous,
          followersDelta,
          monthlyViewsDelta,
          history,
        };
      });

      return {
        platforms,
        totalFollowers,
        totalMonthlyViews,
      };
    },

    async createSnapshot(
      input: CreateMetricSnapshotInput,
      currentUserId: string,
    ): Promise<MetricSnapshot> {
      const nowIso = getNow().toISOString();
      const recordedAt = input.recordedAt ?? nowIso;

      return snapshotRepo.create({
        id: randomUUID(),
        platform: input.platform,
        recordedAt,
        followersCount: input.followersCount,
        monthlyViews: input.monthlyViews ?? null,
        notes: input.notes ?? null,
        createdById: currentUserId,
        createdAt: nowIso,
      });
    },

    async deleteSnapshot(id: string): Promise<void> {
      const deleted = await snapshotRepo.deleteById(id);
      if (!deleted) {
        throw notFoundError('Relevé introuvable.');
      }
    },
  };
}

export type MetricSnapshotService = ReturnType<typeof createMetricSnapshotService>;
