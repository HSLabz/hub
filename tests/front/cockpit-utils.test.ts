import { describe, expect, it } from 'vitest';
import type { CockpitSummary } from '#shared/types/cockpit';
import {
  formatCockpitWeekRange,
  getCockpitSyntheticLine,
  getGoalAccentBarClass,
  getGoalAccentStyle,
  getLocalDayBadgeParts,
  getUtcDayBadgeParts,
  isSnapshotStale,
} from '../../utils/cockpit';

describe('Front-End utils/cockpit', () => {
  describe('formatCockpitWeekRange', () => {
    it('formate une plage dans le même mois en UTC', () => {
      expect(
        formatCockpitWeekRange('2026-12-07T00:00:00.000Z', '2026-12-13T23:59:59.999Z'),
      ).toBe('7–13 déc.');
    });

    it('formate une plage à cheval sur deux mois et deux années en UTC', () => {
      expect(
        formatCockpitWeekRange('2026-11-30T00:00:00.000Z', '2026-12-06T23:59:59.999Z'),
      ).toBe('30 nov. – 6 déc.');
      expect(
        formatCockpitWeekRange('2025-12-29T00:00:00.000Z', '2026-01-04T23:59:59.999Z'),
      ).toBe('29 déc. – 4 janv.');
    });

    it('retourne "—" pour une date invalide', () => {
      expect(formatCockpitWeekRange('invalid', '2026-12-13T23:59:59.999Z')).toBe('—');
    });
  });

  describe('isSnapshotStale', () => {
    const nowMs = Date.parse('2026-12-15T12:00:00.000Z');

    it('retourne true si aucun relevé ou date invalide', () => {
      expect(isSnapshotStale(null, nowMs)).toBe(true);
      expect(isSnapshotStale(undefined, nowMs)).toBe(true);
      expect(isSnapshotStale('invalid-date', nowMs)).toBe(true);
    });

    it('retourne false si le relevé a 7 jours ou moins et true au-delà de 7 jours', () => {
      expect(isSnapshotStale('2026-12-08T12:00:00.000Z', nowMs)).toBe(false);
      expect(isSnapshotStale('2026-12-08T11:59:59.000Z', nowMs)).toBe(true);
    });
  });

  describe('getUtcDayBadgeParts & getLocalDayBadgeParts', () => {
    it('extrait le jour sur 2 chiffres et le mois court', () => {
      expect(getUtcDayBadgeParts('2026-12-09T18:30:00.000Z')).toEqual({
        day: '09',
        monthShort: 'déc.',
      });

      const localParts = getLocalDayBadgeParts('2026-06-05T12:00:00.000Z');
      expect(localParts.day).toBe('05');
      expect(localParts.monthShort).toBe('juin');
    });

    it('retourne un fallback "-- / ---" pour une date invalide', () => {
      expect(getUtcDayBadgeParts('not-a-date')).toEqual({ day: '--', monthShort: '---' });
      expect(getLocalDayBadgeParts('not-a-date')).toEqual({ day: '--', monthShort: '---' });
    });
  });

  describe('getGoalAccentBarClass & getGoalAccentStyle', () => {
    it('retourne bg-success à 100% ou plus et bg-primary sinon', () => {
      expect(getGoalAccentBarClass('INSTAGRAM', 100)).toBe('bg-success');
      expect(getGoalAccentBarClass('GLOBAL', 125)).toBe('bg-success');
      expect(getGoalAccentBarClass('INSTAGRAM', 45)).toBe('bg-primary');
      expect(getGoalAccentBarClass('TIKTOK', 20)).toBe('bg-primary');
      expect(getGoalAccentBarClass('YOUTUBE', 10)).toBe('bg-primary');
      expect(getGoalAccentBarClass('GLOBAL', 60)).toBe('bg-primary');
    });

    it('applique la couleur configurée du réseau pour les objectifs < 100% hors GLOBAL', () => {
      expect(getGoalAccentStyle('INSTAGRAM', 100)).toEqual({});
      expect(getGoalAccentStyle('INSTAGRAM', 120, { INSTAGRAM: '#FF00AA' })).toEqual({});
      expect(getGoalAccentStyle('GLOBAL', 50)).toEqual({});
      expect(getGoalAccentStyle('INSTAGRAM', 0)).toEqual({ backgroundColor: '#E1306C' });
      expect(getGoalAccentStyle('INSTAGRAM', 45)).toEqual({ backgroundColor: '#E1306C' });
      expect(getGoalAccentStyle('TIKTOK', 20)).toEqual({ backgroundColor: '#0891B2' });
      expect(getGoalAccentStyle('YOUTUBE', 10)).toEqual({ backgroundColor: '#DC2626' });
      expect(
        getGoalAccentStyle('INSTAGRAM', 45, { INSTAGRAM: '#FF00AA' }),
      ).toEqual({ backgroundColor: '#FF00AA' });
      expect(
        getGoalAccentStyle('YOUTUBE', 45, { TIKTOK: '#00FFAA' }),
      ).toEqual({ backgroundColor: '#DC2626' });
    });
  });

  describe('getCockpitSyntheticLine', () => {
    it('produit la ligne synthétique avec ou sans prochain tournage', () => {
      const baseSummary: CockpitSummary = {
        weekInfo: {
          weekNumber: 50,
          startIso: '2026-12-07T00:00:00.000Z',
          endIso: '2026-12-13T23:59:59.999Z',
        },
        enabledPlatforms: ['INSTAGRAM', 'TIKTOK'],
        socialNetworks: [
          {
            platform: 'INSTAGRAM',
            enabled: true,
            colorHex: '#E1306C',
            sortOrder: 0,
            updatedAt: '2026-12-07T00:00:00.000Z',
          },
          {
            platform: 'TIKTOK',
            enabled: true,
            colorHex: '#0891B2',
            sortOrder: 1,
            updatedAt: '2026-12-07T00:00:00.000Z',
          },
          {
            platform: 'YOUTUBE',
            enabled: false,
            colorHex: '#DC2626',
            sortOrder: 2,
            updatedAt: '2026-12-07T00:00:00.000Z',
          },
        ],
        followerGoals: [],
        latestSnapshotsByPlatform: {
          INSTAGRAM: null,
          TIKTOK: null,
          YOUTUBE: null,
        },
        publicationStats: {
          publishedThisMonthCount: 4,
          publishedThisWeekCount: 2,
          weeklyTargetCount: 3,
          activePublicationGoals: [],
        },
        nextPublication: null,
        nextShootSession: {
          id: 's1',
          title: 'Séance VMA Piste',
          scheduledAt: '2026-12-12T09:00:00.000Z',
          location: 'Stade Charléty',
          remainingShotsCount: 4,
          uncheckedGearCount: 1,
        },
        upcomingMajorGoals: [],
      };

      expect(getCockpitSyntheticLine(baseSummary)).toBe(
        '2 publications cette semaine · Prochain tournage : Séance VMA Piste',
      );
      expect(
        getCockpitSyntheticLine({
          ...baseSummary,
          publicationStats: { ...baseSummary.publicationStats, publishedThisWeekCount: 1 },
          nextShootSession: null,
        }),
      ).toBe('1 publication cette semaine · Aucun tournage planifié');
      expect(
        getCockpitSyntheticLine({
          ...baseSummary,
          publicationStats: { ...baseSummary.publicationStats, publishedThisWeekCount: 0 },
          nextShootSession: null,
        }),
      ).toBe('0 publication cette semaine · Aucun tournage planifié');
    });
  });
});
