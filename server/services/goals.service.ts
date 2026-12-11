import { randomUUID } from 'node:crypto';
import type { PaginationMeta } from '#shared/types/api';
import {
  METRIC_PLATFORMS,
  type CreateGoalInput,
  type Goal,
  type GoalListQuery,
  type GoalMetricType,
  type GoalPlatform,
  type GoalValueSource,
  type MetricPlatform,
  type UpdateGoalInput,
} from '#shared/types/goals';
import type {
  GoalRecord,
  GoalRepository,
  GoalUpdatePatch,
} from '../repositories/goal.repository';
import type {
  LatestPlatformMetricsMap,
  MetricSnapshotRepository,
} from '../repositories/metric-snapshot.repository';
import type {
  PublicationSlotRepository,
  PublishedWeekCounts,
} from '../repositories/publication-slot.repository';
import type { SocialNetworkSettingsRepository } from '../repositories/social-network-settings.repository';
import { notFoundError } from '../utils/api-error';

export interface GoalsServiceDeps {
  goalRepository: GoalRepository;
  metricSnapshotRepository: MetricSnapshotRepository;
  publicationSlotRepository: PublicationSlotRepository;
  socialNetworkSettingsRepository: Pick<
    SocialNetworkSettingsRepository,
    'listEnabledPlatforms'
  >;
  now?: () => Date;
}

export interface ListGoalsResult {
  items: Goal[];
  meta: PaginationMeta;
}

export interface UtcWeekBounds {
  weekStartIso: string;
  weekEndIso: string;
}

/**
 * Returns the ISO/UTC Monday 00:00:00.000Z -> Sunday 23:59:59.999Z bounds
 * for the UTC week containing `now`.
 */
export function getUtcCurrentWeekBounds(now: Date): UtcWeekBounds {
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const weekStart = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - daysSinceMonday,
      0,
      0,
      0,
      0,
    ),
  );
  const weekEnd = new Date(
    Date.UTC(
      weekStart.getUTCFullYear(),
      weekStart.getUTCMonth(),
      weekStart.getUTCDate() + 6,
      23,
      59,
      59,
      999,
    ),
  );
  return {
    weekStartIso: weekStart.toISOString(),
    weekEndIso: weekEnd.toISOString(),
  };
}

function enrichGoalRow(
  row: GoalRecord,
  weeklyPublications: PublishedWeekCounts | null,
  latestMetrics: LatestPlatformMetricsMap | null,
  enabledPlatforms: ReadonlyArray<MetricPlatform>,
): Goal {
  let effectiveCurrentValue = row.currentValue;
  let valueSource: GoalValueSource = 'MANUAL';

  if (row.metricType === 'POSTS_PER_WEEK') {
    valueSource = 'PUBLICATIONS';
    if (weeklyPublications) {
      if (row.platform === 'GLOBAL') {
        let total = 0;
        for (const platform of enabledPlatforms) {
          total += weeklyPublications.byGroup[platform];
        }
        effectiveCurrentValue = total;
      } else {
        effectiveCurrentValue = weeklyPublications.byGroup[row.platform];
      }
    } else {
      effectiveCurrentValue = 0;
    }
  } else if (row.metricType === 'FOLLOWERS' && latestMetrics) {
    if (row.platform === 'GLOBAL') {
      const hasEnabledSnapshot = enabledPlatforms.some((platform) =>
        latestMetrics.latestFollowersByPlatform.has(platform),
      );
      if (hasEnabledSnapshot) {
        let totalFollowers = 0;
        for (const platform of enabledPlatforms) {
          totalFollowers += latestMetrics.latestFollowersByPlatform.get(platform) ?? 0;
        }
        effectiveCurrentValue = totalFollowers;
        valueSource = 'SNAPSHOTS';
      }
    } else {
      const platformFollowers = latestMetrics.latestFollowersByPlatform.get(row.platform);
      if (platformFollowers !== undefined) {
        effectiveCurrentValue = platformFollowers;
        valueSource = 'SNAPSHOTS';
      }
    }
  } else if (row.metricType === 'VIEWS' && latestMetrics && row.platform !== 'GLOBAL') {
    const platformMonthlyViews = latestMetrics.latestMonthlyViewsByPlatform.get(row.platform);
    if (platformMonthlyViews !== undefined) {
      effectiveCurrentValue = platformMonthlyViews;
      valueSource = 'SNAPSHOTS';
    }
  }

  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round((effectiveCurrentValue / row.targetValue) * 100)),
  );

  return {
    id: row.id,
    title: row.title,
    platform: row.platform,
    metricType: row.metricType,
    targetValue: row.targetValue,
    currentValue: row.currentValue,
    effectiveCurrentValue,
    progressPercent,
    valueSource,
    deadline: row.deadline,
    completedAt: row.completedAt,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createGoalsService(deps: GoalsServiceDeps) {
  const goalRepo = deps.goalRepository;
  const snapshotRepo = deps.metricSnapshotRepository;
  const slotRepo = deps.publicationSlotRepository;
  const settingsRepo = deps.socialNetworkSettingsRepository;
  const getNow = deps.now ?? (() => new Date());

  async function enrichGoals(rows: GoalRecord[], nowOverride?: Date): Promise<Goal[]> {
    if (rows.length === 0) {
      return [];
    }

    const needsPublications = rows.some((row) => row.metricType === 'POSTS_PER_WEEK');
    const needsSnapshots = rows.some(
      (row) => row.metricType === 'FOLLOWERS' || row.metricType === 'VIEWS',
    );
    const needsEnabledPlatforms = rows.some(
      (row) =>
        row.platform === 'GLOBAL' &&
        (row.metricType === 'FOLLOWERS' || row.metricType === 'POSTS_PER_WEEK'),
    );

    const { weekStartIso, weekEndIso } = getUtcCurrentWeekBounds(nowOverride ?? getNow());

    const [weeklyPublications, latestMetrics, enabledPlatforms] = await Promise.all([
      needsPublications
        ? slotRepo.countPublishedInRangeByPlatformGroup(weekStartIso, weekEndIso)
        : Promise.resolve(null),
      needsSnapshots ? snapshotRepo.findLatestMetricsByPlatform() : Promise.resolve(null),
      needsEnabledPlatforms
        ? settingsRepo.listEnabledPlatforms()
        : Promise.resolve<ReadonlyArray<MetricPlatform>>(METRIC_PLATFORMS),
    ]);

    return rows.map((row) =>
      enrichGoalRow(row, weeklyPublications, latestMetrics, enabledPlatforms),
    );
  }

  return {
    async listGoals(query: GoalListQuery): Promise<ListGoalsResult> {
      const { items: rows, total } = await goalRepo.list(query);
      const items = await enrichGoals(rows);
      return {
        items,
        meta: {
          total,
          page: query.page,
          limit: query.limit,
        },
      };
    },

    async getActiveGoalsByMetricType(
      metricType: GoalMetricType,
      nowOverride?: Date,
      allowedPlatforms?: ReadonlyArray<GoalPlatform>,
    ): Promise<Goal[]> {
      const rows = await goalRepo.listActiveByMetricType(metricType, allowedPlatforms);
      return enrichGoals(rows, nowOverride);
    },

    async getTopActiveGoals(
      limit: number,
      nowOverride?: Date,
      allowedPlatforms?: ReadonlyArray<GoalPlatform>,
    ): Promise<Goal[]> {
      const rows = await goalRepo.listTopActive(limit, allowedPlatforms);
      return enrichGoals(rows, nowOverride);
    },

    async createGoal(input: CreateGoalInput): Promise<Goal> {
      const nowIso = getNow().toISOString();
      const completedAt =
        input.completedAt !== undefined
          ? input.completedAt
          : input.status === 'COMPLETED'
            ? nowIso
            : null;
      const created = await goalRepo.create({
        id: randomUUID(),
        title: input.title,
        platform: input.platform,
        metricType: input.metricType,
        targetValue: input.targetValue,
        currentValue: input.currentValue,
        deadline: input.deadline ?? null,
        completedAt,
        status: input.status,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const [enriched] = await enrichGoals([created]);
      if (!enriched) {
        throw new Error('Failed to enrich created goal.');
      }
      return enriched;
    },

    async updateGoal(id: string, input: UpdateGoalInput): Promise<Goal> {
      const existing = await goalRepo.findById(id);
      if (!existing) {
        throw notFoundError('Objectif introuvable.');
      }

      const nowIso = getNow().toISOString();
      const patch: GoalUpdatePatch = {
        updatedAt: nowIso,
      };

      if (input.title !== undefined) {
        patch.title = input.title;
      }
      if (input.platform !== undefined) {
        patch.platform = input.platform;
      }
      if (input.metricType !== undefined) {
        patch.metricType = input.metricType;
      }
      if (input.targetValue !== undefined) {
        patch.targetValue = input.targetValue;
      }
      if (input.currentValue !== undefined) {
        patch.currentValue = input.currentValue;
      }
      if (input.deadline !== undefined) {
        patch.deadline = input.deadline;
      }
      if (input.status !== undefined) {
        patch.status = input.status;
      }

      if (input.completedAt !== undefined) {
        patch.completedAt = input.completedAt;
      } else if (
        input.status === 'COMPLETED' &&
        existing.status !== 'COMPLETED' &&
        !existing.completedAt
      ) {
        patch.completedAt = nowIso;
      } else if (input.status !== undefined && input.status !== 'COMPLETED') {
        patch.completedAt = null;
      }

      const updated = await goalRepo.update(id, patch);
      if (!updated) {
        throw notFoundError('Objectif introuvable.');
      }

      const [enriched] = await enrichGoals([updated]);
      if (!enriched) {
        throw new Error('Failed to enrich updated goal.');
      }
      return enriched;
    },

    async deleteGoal(id: string): Promise<void> {
      const deleted = await goalRepo.deleteById(id);
      if (!deleted) {
        throw notFoundError('Objectif introuvable.');
      }
    },
  };
}

export type GoalsService = ReturnType<typeof createGoalsService>;
