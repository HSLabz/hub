import { describe, expect, it } from 'vitest';
import {
  CONTENT_FORMATS,
  CONTENT_PILLARS,
  CONTENT_PRIORITIES,
  CONTENT_STATUSES,
  createContentItemSchema,
  type ContentItem,
} from '#shared/types/editorial';
import {
  PUBLICATION_PLATFORMS,
  PUBLICATION_SLOT_STATUSES,
  type PublicationSlot,
} from '#shared/types/calendar';
import {
  SHOOT_SESSION_STATUSES,
  SHOT_STATUSES,
  SHOT_TYPES,
  type ShootGearCheck,
  type ShotItem,
} from '#shared/types/rushes';
import {
  extractZodFieldErrors,
  getAdjacentContentStatuses,
  getContentFormatMeta,
  getContentPillarMeta,
  getContentPriorityMeta,
  getContentStatusMeta,
  groupContentItemsByStatus,
} from '../../utils/editorial';
import {
  addDaysToDateKey,
  addMonthsToDateKey,
  dateKeyToDatetimeLocalInput,
  datetimeLocalInputToIso,
  formatUtcShortDateTime,
  formatUtcTime,
  getLocalMonthGrid,
  getLocalWeekGrid,
  getMonthGrid,
  getPlatformMeta,
  getSlotStatusMeta,
  getWeekGrid,
  groupSlotsByDateKey,
  groupSlotsByLocalDateKey,
  isoToDatetimeLocalInput,
  localDayEndToUtcIso,
  localDayStartToUtcIso,
  parseLocalDateKey,
  toLocalDateKey,
  toUtcDateKey,
} from '../../utils/calendar';
import {
  computeGearCheckCounts,
  computePercentage,
  computeShotCounts,
  filterShotsForField,
  formatDurationSeconds,
  getShootSessionStatusMeta,
  getShotStatusMeta,
  getShotTypeMeta,
} from '../../utils/rushes';

function makeContentItem(overrides: Partial<ContentItem> = {}): ContentItem {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Bloc VMA 10x400m',
    pillar: 'ATHLETICS',
    format: 'SHORT',
    status: 'IDEA',
    priority: 'MEDIUM',
    targetPlatforms: [],
    hook: null,
    scriptNotes: null,
    rushLink: null,
    assigneeId: null,
    assignee: null,
    createdById: '22222222-2222-4222-8222-222222222222',
    createdBy: null,
    slotsCount: 0,
    shotsCount: 0,
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

function makePublicationSlot(overrides: Partial<PublicationSlot> = {}): PublicationSlot {
  return {
    id: '33333333-3333-4333-8333-333333333333',
    contentItemId: '11111111-1111-4111-8111-111111111111',
    contentItem: {
      id: '11111111-1111-4111-8111-111111111111',
      title: 'Bloc VMA 10x400m',
      pillar: 'ATHLETICS',
      format: 'SHORT',
      status: 'READY',
      assignee: null,
    },
    platform: 'INSTAGRAM_REEL',
    scheduledAt: '2026-06-15T18:00:00.000Z',
    status: 'PLANNED',
    caption: null,
    publishedUrl: null,
    publishedAt: null,
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeShotItem(overrides: Partial<ShotItem> = {}): ShotItem {
  return {
    id: '44444444-4444-4444-8444-444444444444',
    shootSessionId: '55555555-5555-4555-8555-555555555555',
    contentItemId: null,
    contentItem: null,
    description: 'Passage virage 120fps',
    shotType: 'SLOW_MO',
    durationSeconds: 15,
    status: 'TODO',
    storageRef: null,
    sortOrder: 0,
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeGearCheck(overrides: Partial<ShootGearCheck> = {}): ShootGearCheck {
  return {
    id: '66666666-6666-4666-8666-666666666666',
    shootSessionId: '55555555-5555-4555-8555-555555555555',
    label: 'Trépied carbone',
    gearItemId: null,
    isChecked: false,
    sortOrder: 0,
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('Front-End Lot 2 utils', () => {
  describe('utils/editorial', () => {
    it('groupe les vidéos dans toutes les 6 colonnes Kanban dans l’ordre canonique', () => {
      // Arrange
      const items = [
        makeContentItem({ id: 'a', status: 'IDEA' }),
        makeContentItem({ id: 'b', status: 'TO_SHOOT' }),
        makeContentItem({ id: 'c', status: 'IDEA' }),
        makeContentItem({ id: 'd', status: 'PUBLISHED' }),
      ];

      // Act
      const grouped = groupContentItemsByStatus(items);

      // Assert
      expect(Object.keys(grouped)).toEqual([...CONTENT_STATUSES]);
      expect(grouped.IDEA).toHaveLength(2);
      expect(grouped.SCRIPT).toHaveLength(0);
      expect(grouped.TO_SHOOT).toHaveLength(1);
      expect(grouped.EDITING).toHaveLength(0);
      expect(grouped.READY).toHaveLength(0);
      expect(grouped.PUBLISHED).toHaveLength(1);
    });

    it('calcule correctement les statuts précédent et suivant aux bornes et au milieu', () => {
      // Act & Assert
      expect(getAdjacentContentStatuses('IDEA')).toEqual({ prev: null, next: 'SCRIPT' });
      expect(getAdjacentContentStatuses('SCRIPT')).toEqual({ prev: 'IDEA', next: 'TO_SHOOT' });
      expect(getAdjacentContentStatuses('TO_SHOOT')).toEqual({
        prev: 'SCRIPT',
        next: 'EDITING',
      });
      expect(getAdjacentContentStatuses('EDITING')).toEqual({ prev: 'TO_SHOOT', next: 'READY' });
      expect(getAdjacentContentStatuses('READY')).toEqual({ prev: 'EDITING', next: 'PUBLISHED' });
      expect(getAdjacentContentStatuses('PUBLISHED')).toEqual({ prev: 'READY', next: null });
    });

    it('fournit des métadonnées complètes pour tous les statuts, piliers, formats et priorités', () => {
      for (const status of CONTENT_STATUSES) {
        expect(getContentStatusMeta(status).value).toBe(status);
        expect(getContentStatusMeta(status).label.length).toBeGreaterThan(0);
      }
      for (const pillar of CONTENT_PILLARS) {
        expect(getContentPillarMeta(pillar).value).toBe(pillar);
        expect(getContentPillarMeta(pillar).label.length).toBeGreaterThan(0);
      }
      for (const format of CONTENT_FORMATS) {
        expect(getContentFormatMeta(format).value).toBe(format);
        expect(getContentFormatMeta(format).label.length).toBeGreaterThan(0);
      }
      for (const priority of CONTENT_PRIORITIES) {
        expect(getContentPriorityMeta(priority).value).toBe(priority);
        expect(getContentPriorityMeta(priority).label.length).toBeGreaterThan(0);
      }
    });

    it('extrait le premier message d’erreur Zod par champ', () => {
      // Arrange
      const parsed = createContentItemSchema.safeParse({
        title: '   ',
        rushLink: 'ftp://invalid.example.com/file',
      });

      // Act & Assert
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        const map = extractZodFieldErrors(parsed.error);
        expect(map.title).toBe('Le titre de la vidéo est requis');
        expect(map.rushLink).toBe("L'URL doit commencer par http:// ou https://");
      }
    });
  });

  describe('utils/calendar', () => {
    it('construit une grille Semaine lundi -> dimanche avec bornes ISO UTC', () => {
      // Arrange (2026-06-17 is a Wednesday)
      const anchor = '2026-06-17';
      const today = '2026-06-17';

      // Act
      const week = getWeekGrid(anchor, today);

      // Assert
      expect(week.days).toHaveLength(7);
      expect(week.startDateKey).toBe('2026-06-15');
      expect(week.endDateKey).toBe('2026-06-21');
      expect(week.fromIso).toBe('2026-06-15T00:00:00.000Z');
      expect(week.toIso).toBe('2026-06-21T23:59:59.999Z');
      expect(week.days[0]?.weekdayShort).toBe('Lun');
      expect(week.days[6]?.weekdayShort).toBe('Dim');
      expect(week.days.find((d) => d.dateKey === '2026-06-17')?.isToday).toBe(true);
    });

    it('construit une grille Mois complète multiple de 7 jours avec bornes UTC', () => {
      // Arrange (June 2026 starts Monday June 1 and ends Tuesday June 30 -> 35 days)
      const month = getMonthGrid('2026-06-15', '2026-06-15');

      // Assert
      expect(month.days.length % 7).toBe(0);
      expect(month.startDateKey).toBe('2026-06-01');
      expect(month.endDateKey).toBe('2026-07-05');
      expect(month.fromIso).toBe('2026-06-01T00:00:00.000Z');
      expect(month.toIso).toBe('2026-07-05T23:59:59.999Z');
      expect(month.periodLabel).toBe('Juin 2026');
    });

    it('gère les décalages de jours/mois (y compris fin de mois 31 -> 28/30) et dates UTC', () => {
      // Act & Assert
      expect(addDaysToDateKey('2026-06-30', 1)).toBe('2026-07-01');
      expect(addMonthsToDateKey('2026-01-31', 1)).toBe('2026-02-28');
      expect(toUtcDateKey(new Date('2026-06-15T23:45:00.000Z'))).toBe('2026-06-15');
      expect(datetimeLocalInputToIso('')).toBeNull();
      expect(datetimeLocalInputToIso('2026-06-15T18:30')).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });

    it('groupe les créneaux de publication par dateKey UTC', () => {
      // Arrange
      const slots = [
        makePublicationSlot({ id: '1', scheduledAt: '2026-06-15T18:00:00.000Z' }),
        makePublicationSlot({ id: '2', scheduledAt: '2026-06-15T20:00:00.000Z' }),
        makePublicationSlot({ id: '3', scheduledAt: '2026-06-17T12:00:00.000Z' }),
      ];

      // Act
      const grouped = groupSlotsByDateKey(slots);

      // Assert
      expect(grouped['2026-06-15']).toHaveLength(2);
      expect(grouped['2026-06-17']).toHaveLength(1);
    });

    it('calcule les bornes locales converties en UTC et classe un créneau 00:30 local sur son jour local exact', () => {
      // Arrange : lundi 2026-12-07 00:30 local et jeudi 2026-12-10 00:30 local
      const mondayLocalIso = datetimeLocalInputToIso('2026-12-07T00:30');
      const thursdayLocalIso = datetimeLocalInputToIso('2026-12-10T00:30');

      expect(mondayLocalIso).not.toBeNull();
      expect(thursdayLocalIso).not.toBeNull();
      if (!mondayLocalIso || !thursdayLocalIso) {
        return;
      }

      const week = getLocalWeekGrid('2026-12-10', '2026-12-10');
      const month = getLocalMonthGrid('2026-12-10', '2026-12-10');
      const parsedLocal = parseLocalDateKey('2026-12-10');

      const slots = [
        makePublicationSlot({ id: 'monday-early', scheduledAt: mondayLocalIso }),
        makePublicationSlot({ id: 'thursday-early', scheduledAt: thursdayLocalIso }),
      ];

      // Act
      const groupedLocal = groupSlotsByLocalDateKey(slots);

      // Assert
      expect(toLocalDateKey(parsedLocal)).toBe('2026-12-10');
      expect(week.fromIso).toBe(localDayStartToUtcIso('2026-12-07'));
      expect(week.toIso).toBe(localDayEndToUtcIso('2026-12-13'));
      expect(month.fromIso).toBe(localDayStartToUtcIso(month.startDateKey));
      expect(month.toIso).toBe(localDayEndToUtcIso(month.endDateKey));
      expect(mondayLocalIso >= week.fromIso && mondayLocalIso <= week.toIso).toBe(true);
      expect(thursdayLocalIso >= week.fromIso && thursdayLocalIso <= week.toIso).toBe(true);
      expect(groupedLocal['2026-12-07']).toHaveLength(1);
      expect(groupedLocal['2026-12-07']?.[0]?.id).toBe('monday-early');
      expect(groupedLocal['2026-12-10']).toHaveLength(1);
      expect(groupedLocal['2026-12-10']?.[0]?.id).toBe('thursday-early');
    });

    it('gère les grilles Mois 28j et 42j, le passage d’année en Semaine, les années bissextiles et les dates invalides', () => {
      // Act & Assert
      const feb2021 = getMonthGrid('2021-02-15', '2021-02-15');
      expect(feb2021.days).toHaveLength(28);

      const mar2026 = getMonthGrid('2026-03-15', '2026-03-15');
      expect(mar2026.days).toHaveLength(42);
      expect(mar2026.startDateKey).toBe('2026-02-23');
      expect(mar2026.endDateKey).toBe('2026-04-05');

      const nyWeek = getWeekGrid('2026-12-30', '2026-12-30');
      expect(nyWeek.startDateKey).toBe('2026-12-28');
      expect(nyWeek.endDateKey).toBe('2027-01-03');
      expect(nyWeek.periodLabel).toBe('28 déc. – 3 janvier 2027');

      expect(addMonthsToDateKey('2024-01-31', 1)).toBe('2024-02-29');
      expect(addMonthsToDateKey('2026-03-31', -1)).toBe('2026-02-28');
      expect(formatUtcTime('2026-06-15T09:05:00.000Z')).toBe('09:05');
      expect(formatUtcTime('invalid-date')).toBe('--:--');
      expect(formatUtcShortDateTime('invalid-date')).toBe('—');
      expect(isoToDatetimeLocalInput('invalid-date')).toBe('');
      expect(dateKeyToDatetimeLocalInput('2026-06-15', 8, 5)).toBe('2026-06-15T08:05');

      for (const platform of PUBLICATION_PLATFORMS) {
        expect(getPlatformMeta(platform).value).toBe(platform);
      }
      for (const status of PUBLICATION_SLOT_STATUSES) {
        expect(getSlotStatusMeta(status).value).toBe(status);
      }
    });
  });

  describe('utils/rushes', () => {
    it('calcule les compteurs de plans et check-list matériel', () => {
      // Arrange
      const shots = [
        makeShotItem({ id: 's1', status: 'TODO' }),
        makeShotItem({ id: 's2', status: 'SHOT' }),
        makeShotItem({ id: 's3', status: 'RETAKE' }),
        makeShotItem({ id: 's4', status: 'SHOT' }),
      ];
      const checks = [
        makeGearCheck({ id: 'g1', isChecked: true }),
        makeGearCheck({ id: 'g2', isChecked: false }),
        makeGearCheck({ id: 'g3', isChecked: true }),
      ];

      // Act & Assert
      expect(computeShotCounts([])).toEqual({ total: 0, todo: 0, shot: 0, retake: 0 });
      expect(computeGearCheckCounts([])).toEqual({ total: 0, checked: 0 });
      expect(computeShotCounts(shots)).toEqual({
        total: 4,
        todo: 1,
        shot: 2,
        retake: 1,
      });
      expect(computeGearCheckCounts(checks)).toEqual({
        total: 3,
        checked: 2,
      });
      expect(computePercentage(0, 0)).toBe(0);
      expect(computePercentage(2, 4)).toBe(50);
      expect(computePercentage(5, 4)).toBe(100);
    });

    it('filtre uniquement les plans à tourner (TODO + RETAKE) en mode terrain', () => {
      // Arrange
      const shots = [
        makeShotItem({ id: 's1', status: 'TODO' }),
        makeShotItem({ id: 's2', status: 'SHOT' }),
        makeShotItem({ id: 's3', status: 'RETAKE' }),
      ];

      // Act & Assert
      expect(filterShotsForField(shots, false).map((s) => s.id)).toEqual(['s1', 's2', 's3']);
      expect(filterShotsForField(shots, true).map((s) => s.id)).toEqual(['s1', 's3']);
    });

    it('formate les durées de plans en secondes et minutes et expose toutes les métadonnées', () => {
      // Act & Assert
      expect(formatDurationSeconds(null)).toBe('—');
      expect(formatDurationSeconds(0)).toBe('—');
      expect(formatDurationSeconds(-10)).toBe('—');
      expect(formatDurationSeconds(35)).toBe('35s');
      expect(formatDurationSeconds(60)).toBe('1m');
      expect(formatDurationSeconds(65)).toBe('1m 05s');
      expect(formatDurationSeconds(75)).toBe('1m 15s');

      for (const status of SHOOT_SESSION_STATUSES) {
        expect(getShootSessionStatusMeta(status).value).toBe(status);
      }
      for (const shotType of SHOT_TYPES) {
        expect(getShotTypeMeta(shotType).value).toBe(shotType);
      }
      for (const shotStatus of SHOT_STATUSES) {
        expect(getShotStatusMeta(shotStatus).value).toBe(shotStatus);
      }
    });
  });
});
