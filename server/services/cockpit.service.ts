import type {
  CockpitNextPublication,
  CockpitNextShootSession,
  CockpitPlatformSnapshot,
  CockpitSummary,
  CockpitWeekInfo,
} from '#shared/types/cockpit';
import type { ContentStatus } from '#shared/types/editorial';
import type { GoalPlatform, MetricPlatform } from '#shared/types/goals';
import type { ContentItemRepository } from '../repositories/content-item.repository';
import type {
  LightMetricSnapshot,
  MetricSnapshotRepository,
} from '../repositories/metric-snapshot.repository';
import type { PublicationSlotRepository } from '../repositories/publication-slot.repository';
import type { ShootSessionRepository } from '../repositories/shoot-session.repository';
import { getUtcCurrentWeekBounds, type GoalsService } from './goals.service';
import type { SocialNetworkSettingsService } from './social-network-settings.service';

export interface UtcMonthBounds {
  monthStartIso: string;
  monthEndIso: string;
}

export interface NextPublicationReadinessInput {
  hook: string | null;
  scriptNotes: string | null;
  contentStatus: ContentStatus;
  slotCaption: string | null;
  todoOrRetakeShotsCount: number;
  shotDoneCount: number;
}

export interface CockpitServiceDeps {
  contentItemRepository: Pick<ContentItemRepository, 'getShotStatusCounts'>;
  publicationSlotRepository: Pick<
    PublicationSlotRepository,
    'countPublishedInRange' | 'findNextPlannedWithContent'
  >;
  shootSessionRepository: Pick<ShootSessionRepository, 'findNextPlanned'>;
  metricSnapshotRepository: Pick<MetricSnapshotRepository, 'findLatestTwoByPlatform'>;
  goalsService: Pick<GoalsService, 'getActiveGoalsByMetricType' | 'getTopActiveGoals'>;
  socialNetworkSettingsService: Pick<SocialNetworkSettingsService, 'listSettings'>;
  now?: () => Date;
}

const MS_PER_DAY = 86_400_000;

/**
 * Returns the ISO-8601 UTC week number (`1..53`) and Monday->Sunday UTC bounds for `now`.
 */
export function getIsoWeekInfo(now: Date): CockpitWeekInfo {
  const { weekStartIso, weekEndIso } = getUtcCurrentWeekBounds(now);
  const utcDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const isoDay = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - isoDay);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);

  return {
    weekNumber,
    startIso: weekStartIso,
    endIso: weekEndIso,
  };
}

/**
 * Returns the UTC start (1st 00:00:00.000Z) and end (last day 23:59:59.999Z)
 * of the calendar month containing `now`.
 */
export function getUtcCurrentMonthBounds(now: Date): UtcMonthBounds {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const monthStart = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(year, month + 1, 0, 23, 59, 59, 999));

  return {
    monthStartIso: monthStart.toISOString(),
    monthEndIso: monthEnd.toISOString(),
  };
}

/**
 * Computes the ordered list of missing readiness items for the next planned publication.
 */
export function computeNextPublicationMissingItems(
  input: NextPublicationReadinessInput,
): string[] {
  const missingItems: string[] = [];

  if (!input.hook?.trim() && !input.scriptNotes?.trim()) {
    missingItems.push('Script / hook à rédiger');
  }

  if (input.todoOrRetakeShotsCount > 0) {
    missingItems.push(`${input.todoOrRetakeShotsCount} plan(s) à tourner`);
  } else if (
    (input.contentStatus === 'IDEA' ||
      input.contentStatus === 'SCRIPT' ||
      input.contentStatus === 'TO_SHOOT') &&
    input.shotDoneCount === 0
  ) {
    missingItems.push('Tournage à réaliser');
  }

  if (input.contentStatus === 'EDITING') {
    missingItems.push('Montage à finaliser');
  }

  if (!input.slotCaption?.trim()) {
    missingItems.push('Légende à rédiger');
  }

  return missingItems;
}

function buildPlatformSnapshot(
  rows: ReadonlyArray<LightMetricSnapshot>,
): CockpitPlatformSnapshot | null {
  const latest = rows[0];
  if (!latest) {
    return null;
  }
  const previous = rows[1];
  return {
    followersCount: latest.followersCount,
    followersDelta: previous ? latest.followersCount - previous.followersCount : null,
    recordedAt: latest.recordedAt,
  };
}

export function createCockpitService(deps: CockpitServiceDeps) {
  const contentRepo = deps.contentItemRepository;
  const slotRepo = deps.publicationSlotRepository;
  const shootRepo = deps.shootSessionRepository;
  const snapshotRepo = deps.metricSnapshotRepository;
  const goalsSvc = deps.goalsService;
  const settingsSvc = deps.socialNetworkSettingsService;
  const getNow = deps.now ?? (() => new Date());

  return {
    async getCockpitSummary(): Promise<CockpitSummary> {
      const now = getNow();
      const nowIso = now.toISOString();
      const weekInfo = getIsoWeekInfo(now);
      const { monthStartIso, monthEndIso } = getUtcCurrentMonthBounds(now);

      const socialNetworks = await settingsSvc.listSettings();
      const enabledPlatforms = socialNetworks
        .filter((setting) => setting.enabled)
        .map((setting) => setting.platform);
      const enabledSet = new Set<MetricPlatform>(enabledPlatforms);
      const allowedGoalPlatforms: GoalPlatform[] = ['GLOBAL', ...enabledPlatforms];

      const [
        followerGoals,
        latestTwoByPlatform,
        publishedThisMonthCount,
        publishedThisWeekCount,
        activePublicationGoals,
        nextSlot,
        nextShootSessionRow,
        upcomingMajorGoals,
      ] = await Promise.all([
        goalsSvc.getActiveGoalsByMetricType('FOLLOWERS', now, allowedGoalPlatforms),
        snapshotRepo.findLatestTwoByPlatform(),
        slotRepo.countPublishedInRange(monthStartIso, monthEndIso, enabledPlatforms),
        slotRepo.countPublishedInRange(weekInfo.startIso, weekInfo.endIso, enabledPlatforms),
        goalsSvc.getActiveGoalsByMetricType('POSTS_PER_WEEK', now, allowedGoalPlatforms),
        slotRepo.findNextPlannedWithContent(nowIso, enabledPlatforms),
        shootRepo.findNextPlanned(nowIso),
        goalsSvc.getTopActiveGoals(4, now, allowedGoalPlatforms),
      ]);

      const latestSnapshotsByPlatform: Record<MetricPlatform, CockpitPlatformSnapshot | null> = {
        INSTAGRAM: enabledSet.has('INSTAGRAM')
          ? buildPlatformSnapshot(latestTwoByPlatform.INSTAGRAM)
          : null,
        TIKTOK: enabledSet.has('TIKTOK')
          ? buildPlatformSnapshot(latestTwoByPlatform.TIKTOK)
          : null,
        YOUTUBE: enabledSet.has('YOUTUBE')
          ? buildPlatformSnapshot(latestTwoByPlatform.YOUTUBE)
          : null,
      };

      const globalPublicationGoal = activePublicationGoals.find(
        (goal) => goal.platform === 'GLOBAL',
      );
      const primaryPublicationGoal = globalPublicationGoal ?? activePublicationGoals[0] ?? null;
      const weeklyTargetCount = primaryPublicationGoal ? primaryPublicationGoal.targetValue : null;

      let nextPublication: CockpitNextPublication | null = null;
      if (nextSlot) {
        const shotCounts = await contentRepo.getShotStatusCounts(nextSlot.contentItemId);
        const missingItems = computeNextPublicationMissingItems({
          hook: nextSlot.hook,
          scriptNotes: nextSlot.scriptNotes,
          contentStatus: nextSlot.contentStatus,
          slotCaption: nextSlot.caption,
          todoOrRetakeShotsCount: shotCounts.todo + shotCounts.retake,
          shotDoneCount: shotCounts.shot,
        });

        nextPublication = {
          id: nextSlot.id,
          contentItemId: nextSlot.contentItemId,
          contentTitle: nextSlot.contentTitle,
          contentStatus: nextSlot.contentStatus,
          platform: nextSlot.platform,
          scheduledAt: nextSlot.scheduledAt,
          missingItems,
          isReady: missingItems.length === 0,
        };
      }

      const nextShootSession: CockpitNextShootSession | null = nextShootSessionRow
        ? {
            id: nextShootSessionRow.id,
            title: nextShootSessionRow.title,
            scheduledAt: nextShootSessionRow.scheduledAt,
            location: nextShootSessionRow.location,
            remainingShotsCount:
              nextShootSessionRow.shotCounts.todo + nextShootSessionRow.shotCounts.retake,
            uncheckedGearCount:
              nextShootSessionRow.gearCheckCounts.total -
              nextShootSessionRow.gearCheckCounts.checked,
          }
        : null;

      return {
        weekInfo,
        enabledPlatforms,
        socialNetworks,
        followerGoals,
        latestSnapshotsByPlatform,
        publicationStats: {
          publishedThisMonthCount,
          publishedThisWeekCount,
          weeklyTargetCount,
          activePublicationGoals,
        },
        nextPublication,
        nextShootSession,
        upcomingMajorGoals,
      };
    },
  };
}

export type CockpitService = ReturnType<typeof createCockpitService>;
