import { describe, expect, it, vi } from 'vitest';
import type { Goal } from '#shared/types/goals';
import type { ShootSession } from '#shared/types/rushes';
import type { SocialNetworkSetting } from '#shared/types/settings';
import {
  computeNextPublicationMissingItems,
  createCockpitService,
  getIsoWeekInfo,
  getUtcCurrentMonthBounds,
} from '../../server/services/cockpit.service';

const DEFAULT_SETTINGS: SocialNetworkSetting[] = [
  {
    platform: 'INSTAGRAM',
    enabled: true,
    colorHex: '#E1306C',
    sortOrder: 0,
    updatedAt: '2026-06-01T00:00:00.000Z',
  },
  {
    platform: 'TIKTOK',
    enabled: true,
    colorHex: '#0891B2',
    sortOrder: 1,
    updatedAt: '2026-06-01T00:00:00.000Z',
  },
  {
    platform: 'YOUTUBE',
    enabled: false,
    colorHex: '#DC2626',
    sortOrder: 2,
    updatedAt: '2026-06-01T00:00:00.000Z',
  },
];

function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal-1',
    title: 'Objectif test',
    platform: 'GLOBAL',
    metricType: 'POSTS_PER_WEEK',
    targetValue: 3,
    currentValue: 0,
    effectiveCurrentValue: 1,
    progressPercent: 33,
    valueSource: 'PUBLICATIONS',
    deadline: null,
    completedAt: null,
    status: 'ACTIVE',
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('cockpit.service unit helpers', () => {
  describe('getIsoWeekInfo', () => {
    it('calcule la semaine ISO et les bornes UTC lundi->dimanche pour une date standard', () => {
      // Mercredi 10 juin 2026 -> Semaine ISO 24 (lundi 8 juin -> dimanche 14 juin)
      const info = getIsoWeekInfo(new Date('2026-06-10T14:30:00.000Z'));

      expect(info).toEqual({
        weekNumber: 24,
        startIso: '2026-06-08T00:00:00.000Z',
        endIso: '2026-06-14T23:59:59.999Z',
      });
    });

    it('gère un dimanche tardif en UTC sans basculer sur la semaine suivante', () => {
      const info = getIsoWeekInfo(new Date('2026-06-14T23:59:59.999Z'));

      expect(info).toEqual({
        weekNumber: 24,
        startIso: '2026-06-08T00:00:00.000Z',
        endIso: '2026-06-14T23:59:59.999Z',
      });
    });

    it('gère les transitions de fin/début d’année ISO-8601 (semaine 1 et semaine 53)', () => {
      // Lundi 29 décembre 2025 appartient à la semaine ISO 1 de 2026
      expect(getIsoWeekInfo(new Date('2025-12-29T10:00:00.000Z'))).toEqual({
        weekNumber: 1,
        startIso: '2025-12-29T00:00:00.000Z',
        endIso: '2026-01-04T23:59:59.999Z',
      });

      // Vendredi 1er janvier 2021 appartient à la semaine ISO 53 de 2020
      expect(getIsoWeekInfo(new Date('2021-01-01T00:00:00.000Z'))).toEqual({
        weekNumber: 53,
        startIso: '2020-12-28T00:00:00.000Z',
        endIso: '2021-01-03T23:59:59.999Z',
      });

      // Jeudi 1er janvier 2026 appartient à la semaine ISO 1 de 2026
      expect(getIsoWeekInfo(new Date('2026-01-01T12:00:00.000Z')).weekNumber).toBe(1);

      // Lundi 00:00:00.000Z reste sur la semaine courante
      expect(getIsoWeekInfo(new Date('2026-06-08T00:00:00.000Z'))).toEqual({
        weekNumber: 24,
        startIso: '2026-06-08T00:00:00.000Z',
        endIso: '2026-06-14T23:59:59.999Z',
      });
    });
  });

  describe('getUtcCurrentMonthBounds', () => {
    it('retourne le 1er à 00:00:00.000Z et le dernier jour à 23:59:59.999Z', () => {
      expect(getUtcCurrentMonthBounds(new Date('2026-06-15T18:20:00.000Z'))).toEqual({
        monthStartIso: '2026-06-01T00:00:00.000Z',
        monthEndIso: '2026-06-30T23:59:59.999Z',
      });

      expect(getUtcCurrentMonthBounds(new Date('2026-12-01T00:00:00.000Z'))).toEqual({
        monthStartIso: '2026-12-01T00:00:00.000Z',
        monthEndIso: '2026-12-31T23:59:59.999Z',
      });
    });

    it('gère février en année bissextile et non-bissextile', () => {
      expect(getUtcCurrentMonthBounds(new Date('2024-02-10T12:00:00.000Z'))).toEqual({
        monthStartIso: '2024-02-01T00:00:00.000Z',
        monthEndIso: '2024-02-29T23:59:59.999Z',
      });

      expect(getUtcCurrentMonthBounds(new Date('2026-02-10T12:00:00.000Z'))).toEqual({
        monthStartIso: '2026-02-01T00:00:00.000Z',
        monthEndIso: '2026-02-28T23:59:59.999Z',
      });
    });
  });

  describe('computeNextPublicationMissingItems', () => {
    it('retourne tous les manquants dans l’ordre exact quand tout manque', () => {
      const items = computeNextPublicationMissingItems({
        hook: '   ',
        scriptNotes: null,
        contentStatus: 'EDITING',
        slotCaption: '',
        todoOrRetakeShotsCount: 3,
        shotDoneCount: 0,
      });

      expect(items).toEqual([
        'Script / hook à rédiger',
        '3 plan(s) à tourner',
        'Montage à finaliser',
        'Légende à rédiger',
      ]);
    });

    it('priorise les plans TODO/RETAKE sur "Tournage à réaliser" pour IDEA/SCRIPT/TO_SHOOT', () => {
      const items = computeNextPublicationMissingItems({
        hook: 'Accroche solide',
        scriptNotes: null,
        contentStatus: 'TO_SHOOT',
        slotCaption: 'Légende prête',
        todoOrRetakeShotsCount: 2,
        shotDoneCount: 0,
      });

      expect(items).toEqual(['2 plan(s) à tourner']);
    });

    it('signale "Tournage à réaliser" si IDEA/SCRIPT/TO_SHOOT sans plans TODO/RETAKE ni plan SHOT', () => {
      for (const status of ['IDEA', 'SCRIPT', 'TO_SHOOT'] as const) {
        const items = computeNextPublicationMissingItems({
          hook: null,
          scriptNotes: 'Notes de script',
          contentStatus: status,
          slotCaption: 'Caption ok',
          todoOrRetakeShotsCount: 0,
          shotDoneCount: 0,
        });

        expect(items).toEqual(['Tournage à réaliser']);
      }
    });

    it('ne signale pas "Tournage à réaliser" si au moins un plan est déjà SHOT', () => {
      const items = computeNextPublicationMissingItems({
        hook: 'Hook OK',
        scriptNotes: null,
        contentStatus: 'TO_SHOOT',
        slotCaption: 'Caption ok',
        todoOrRetakeShotsCount: 0,
        shotDoneCount: 1,
      });

      expect(items).toEqual([]);
    });

    it('retourne [] quand le contenu READY a script/hook, 0 plan à tourner et une légende', () => {
      const items = computeNextPublicationMissingItems({
        hook: 'Départ en starting-blocks',
        scriptNotes: 'Plan large + ralenti 120fps',
        contentStatus: 'READY',
        slotCaption: 'Nouvelle séance piste !',
        todoOrRetakeShotsCount: 0,
        shotDoneCount: 2,
      });

      expect(items).toEqual([]);
    });

    it('détecte un script constitué uniquement d’espaces et une légende null', () => {
      // Arrange & Act
      const items = computeNextPublicationMissingItems({
        hook: null,
        scriptNotes: '   \n\t ',
        contentStatus: 'PUBLISHED',
        slotCaption: null,
        todoOrRetakeShotsCount: 0,
        shotDoneCount: 0,
      });

      // Assert
      expect(items).toEqual(['Script / hook à rédiger', 'Légende à rédiger']);
    });

    it('n’exige pas de tournage pour un contenu READY ou PUBLISHED sans plans restants', () => {
      for (const status of ['READY', 'PUBLISHED'] as const) {
        const items = computeNextPublicationMissingItems({
          hook: 'Hook prêt',
          scriptNotes: null,
          contentStatus: status,
          slotCaption: 'Légende prête',
          todoOrRetakeShotsCount: 0,
          shotDoneCount: 0,
        });

        expect(items).toEqual([]);
      }
    });
  });

  describe('createCockpitService orchestration', () => {
    it('sélectionne weeklyTargetCount depuis GLOBAL en priorité, sinon le premier objectif', async () => {
      const now = new Date('2026-06-10T12:00:00.000Z');
      const getActiveGoalsByMetricType = vi.fn(async (metricType: string) => {
        if (metricType === 'POSTS_PER_WEEK') {
          return [
            makeGoal({ id: 'ig', platform: 'INSTAGRAM', targetValue: 2 }),
            makeGoal({ id: 'global', platform: 'GLOBAL', targetValue: 5 }),
          ];
        }
        return [];
      });

      const service = createCockpitService({
        now: () => now,
        socialNetworkSettingsService: {
          listSettings: vi.fn(async () => DEFAULT_SETTINGS),
        },
        goalsService: {
          getActiveGoalsByMetricType,
          getTopActiveGoals: vi.fn(async () => []),
        },
        metricSnapshotRepository: {
          findLatestTwoByPlatform: vi.fn(async () => ({
            INSTAGRAM: [
              { followersCount: 4200, recordedAt: '2026-06-09T10:00:00.000Z' },
              { followersCount: 4000, recordedAt: '2026-06-01T10:00:00.000Z' },
            ],
            TIKTOK: [{ followersCount: 8100, recordedAt: '2026-06-08T10:00:00.000Z' }],
            YOUTUBE: [],
          })),
        },
        publicationSlotRepository: {
          countPublishedInRange: vi.fn(async () => 2),
          findNextPlannedWithContent: vi.fn(async () => null),
        },
        shootSessionRepository: {
          findNextPlanned: vi.fn(
            async (): Promise<ShootSession | null> => ({
              id: 'shoot-1',
              title: 'Séance piste',
              scheduledAt: '2026-06-11T17:00:00.000Z',
              location: 'Stade Charléty',
              weatherNotes: 'Soleil',
              status: 'PLANNED',
              createdById: 'user-1',
              shotCounts: { total: 5, todo: 2, shot: 2, retake: 1 },
              gearCheckCounts: { total: 4, checked: 1 },
              createdAt: '2026-06-01T00:00:00.000Z',
              updatedAt: '2026-06-01T00:00:00.000Z',
            }),
          ),
        },
        contentItemRepository: {
          getShotStatusCounts: vi.fn(async () => ({ todo: 0, shot: 0, retake: 0 })),
        },
      });

      const summary = await service.getCockpitSummary();

      expect(summary.publicationStats.weeklyTargetCount).toBe(5);
      expect(summary.latestSnapshotsByPlatform).toEqual({
        INSTAGRAM: {
          followersCount: 4200,
          followersDelta: 200,
          recordedAt: '2026-06-09T10:00:00.000Z',
        },
        TIKTOK: {
          followersCount: 8100,
          followersDelta: null,
          recordedAt: '2026-06-08T10:00:00.000Z',
        },
        YOUTUBE: null,
      });
      expect(summary.nextShootSession).toEqual({
        id: 'shoot-1',
        title: 'Séance piste',
        scheduledAt: '2026-06-11T17:00:00.000Z',
        location: 'Stade Charléty',
        remainingShotsCount: 3,
        uncheckedGearCount: 3,
      });
    });

    it('se rabat sur le premier objectif POSTS_PER_WEEK si aucun objectif GLOBAL n’est actif', async () => {
      const now = new Date('2026-06-10T12:00:00.000Z');
      const service = createCockpitService({
        now: () => now,
        socialNetworkSettingsService: {
          listSettings: vi.fn(async () => DEFAULT_SETTINGS),
        },
        goalsService: {
          getActiveGoalsByMetricType: vi.fn(async (metricType: string) =>
            metricType === 'POSTS_PER_WEEK'
              ? [
                  makeGoal({ id: 'tt', platform: 'TIKTOK', targetValue: 4 }),
                  makeGoal({ id: 'ig', platform: 'INSTAGRAM', targetValue: 2 }),
                ]
              : [],
          ),
          getTopActiveGoals: vi.fn(async () => []),
        },
        metricSnapshotRepository: {
          findLatestTwoByPlatform: vi.fn(async () => ({
            INSTAGRAM: [],
            TIKTOK: [],
            YOUTUBE: [],
          })),
        },
        publicationSlotRepository: {
          countPublishedInRange: vi.fn(async () => 0),
          findNextPlannedWithContent: vi.fn(async () => null),
        },
        shootSessionRepository: {
          findNextPlanned: vi.fn(async () => null),
        },
        contentItemRepository: {
          getShotStatusCounts: vi.fn(async () => ({ todo: 0, shot: 0, retake: 0 })),
        },
      });

      const summary = await service.getCockpitSummary();
      expect(summary.publicationStats.weeklyTargetCount).toBe(4);
    });

    it('transmet les bornes UTC exactes, calcule un delta négatif et agrège nextPublication avec getShotStatusCounts', async () => {
      // Arrange
      const now = new Date('2026-06-10T12:00:00.000Z');
      const countPublishedInRange = vi.fn(async () => 3);
      const getTopActiveGoals = vi.fn(async () => []);
      const getShotStatusCounts = vi.fn(async () => ({ todo: 1, shot: 0, retake: 2 }));

      const service = createCockpitService({
        now: () => now,
        socialNetworkSettingsService: {
          listSettings: vi.fn(async () => DEFAULT_SETTINGS),
        },
        goalsService: {
          getActiveGoalsByMetricType: vi.fn(async () => []),
          getTopActiveGoals,
        },
        metricSnapshotRepository: {
          findLatestTwoByPlatform: vi.fn(async () => ({
            INSTAGRAM: [
              { followersCount: 3900, recordedAt: '2026-06-09T10:00:00.000Z' },
              { followersCount: 4000, recordedAt: '2026-06-01T10:00:00.000Z' },
            ],
            TIKTOK: [],
            YOUTUBE: [],
          })),
        },
        publicationSlotRepository: {
          countPublishedInRange,
          findNextPlannedWithContent: vi.fn(async () => ({
            id: 'slot-1',
            contentItemId: 'content-1',
            contentTitle: 'Test piste',
            contentStatus: 'TO_SHOOT' as const,
            hook: 'Accroche',
            scriptNotes: null,
            platform: 'INSTAGRAM_REEL' as const,
            scheduledAt: '2026-06-11T18:00:00.000Z',
            caption: 'Légende OK',
          })),
        },
        shootSessionRepository: {
          findNextPlanned: vi.fn(async () => null),
        },
        contentItemRepository: {
          getShotStatusCounts,
        },
      });

      // Act
      const summary = await service.getCockpitSummary();

      // Assert
      expect(countPublishedInRange).toHaveBeenCalledWith(
        '2026-06-01T00:00:00.000Z',
        '2026-06-30T23:59:59.999Z',
        ['INSTAGRAM', 'TIKTOK'],
      );
      expect(countPublishedInRange).toHaveBeenCalledWith(
        '2026-06-08T00:00:00.000Z',
        '2026-06-14T23:59:59.999Z',
        ['INSTAGRAM', 'TIKTOK'],
      );
      expect(getTopActiveGoals).toHaveBeenCalledWith(4, now, ['GLOBAL', 'INSTAGRAM', 'TIKTOK']);
      expect(getShotStatusCounts).toHaveBeenCalledWith('content-1');
      expect(summary.enabledPlatforms).toEqual(['INSTAGRAM', 'TIKTOK']);
      expect(summary.socialNetworks).toEqual(DEFAULT_SETTINGS);
      expect(summary.latestSnapshotsByPlatform.INSTAGRAM?.followersDelta).toBe(-100);
      expect(summary.nextPublication).toEqual({
        id: 'slot-1',
        contentItemId: 'content-1',
        contentTitle: 'Test piste',
        contentStatus: 'TO_SHOOT',
        platform: 'INSTAGRAM_REEL',
        scheduledAt: '2026-06-11T18:00:00.000Z',
        missingItems: ['3 plan(s) à tourner'],
        isReady: false,
      });
    });

    it('masque les snapshots des réseaux désactivés et gère 0 réseau actif sans erreur', async () => {
      const now = new Date('2026-06-10T12:00:00.000Z');
      const allDisabled: SocialNetworkSetting[] = DEFAULT_SETTINGS.map((item) => ({
        ...item,
        enabled: false,
      }));
      const getActiveGoalsByMetricType = vi.fn(async () => []);
      const getTopActiveGoals = vi.fn(async () => []);
      const countPublishedInRange = vi.fn(async () => 0);
      const findNextPlannedWithContent = vi.fn(async () => null);

      const service = createCockpitService({
        now: () => now,
        socialNetworkSettingsService: {
          listSettings: vi.fn(async () => allDisabled),
        },
        goalsService: {
          getActiveGoalsByMetricType,
          getTopActiveGoals,
        },
        metricSnapshotRepository: {
          findLatestTwoByPlatform: vi.fn(async () => ({
            INSTAGRAM: [{ followersCount: 4000, recordedAt: '2026-06-09T10:00:00.000Z' }],
            TIKTOK: [{ followersCount: 8000, recordedAt: '2026-06-09T10:00:00.000Z' }],
            YOUTUBE: [{ followersCount: 1200, recordedAt: '2026-06-09T10:00:00.000Z' }],
          })),
        },
        publicationSlotRepository: {
          countPublishedInRange,
          findNextPlannedWithContent,
        },
        shootSessionRepository: {
          findNextPlanned: vi.fn(async () => null),
        },
        contentItemRepository: {
          getShotStatusCounts: vi.fn(async () => ({ todo: 0, shot: 0, retake: 0 })),
        },
      });

      const summary = await service.getCockpitSummary();

      expect(summary.enabledPlatforms).toEqual([]);
      expect(summary.latestSnapshotsByPlatform).toEqual({
        INSTAGRAM: null,
        TIKTOK: null,
        YOUTUBE: null,
      });
      expect(summary.nextPublication).toBeNull();
      expect(summary.publicationStats.publishedThisMonthCount).toBe(0);
      expect(summary.publicationStats.publishedThisWeekCount).toBe(0);
      expect(getActiveGoalsByMetricType).toHaveBeenCalledWith('FOLLOWERS', now, ['GLOBAL']);
      expect(getActiveGoalsByMetricType).toHaveBeenCalledWith('POSTS_PER_WEEK', now, ['GLOBAL']);
      expect(getTopActiveGoals).toHaveBeenCalledWith(4, now, ['GLOBAL']);
      expect(findNextPlannedWithContent).toHaveBeenCalledWith(now.toISOString(), []);
      expect(countPublishedInRange).toHaveBeenCalledWith(
        '2026-06-01T00:00:00.000Z',
        '2026-06-30T23:59:59.999Z',
        [],
      );
    });
  });
});
