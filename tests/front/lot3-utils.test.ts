import { describe, expect, it } from 'vitest';
import {
  GEAR_CATEGORIES,
  GEAR_SHARE_MODES,
  GEAR_STATUSES,
} from '#shared/types/gear';
import {
  GOAL_METRIC_TYPES,
  GOAL_PLATFORMS,
  GOAL_STATUSES,
  GOAL_VALUE_SOURCES,
  METRIC_PLATFORMS,
  type MetricPlatform,
  type MetricSnapshot,
  type PlatformMetricSummary,
} from '#shared/types/goals';
import {
  centsToEuroInputString,
  computePayerSharePreview,
  formatCentsToEur,
  getGearCategoryMeta,
  getGearShareModeMeta,
  getGearStatusMeta,
  parseEuroInputToCents,
} from '../../utils/gear';
import {
  buildGrowthChartModel,
  dateInputToUtcIso,
  formatCompactNumber,
  formatIntegerWithSpaces,
  parseStrictNonNegativeInt,
  formatSignedDelta,
  formatUtcShortDate,
  getGoalMetricTypeMeta,
  getGoalPlatformMeta,
  getGoalStatusMeta,
  getGoalValueSourceMeta,
  getMetricPlatformMeta,
} from '../../utils/goals';

function makeSnapshot(overrides: Partial<MetricSnapshot> = {}): MetricSnapshot {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    platform: 'INSTAGRAM',
    recordedAt: '2026-11-20T12:00:00.000Z',
    followersCount: 3000,
    monthlyViews: 40000,
    notes: null,
    createdById: '22222222-2222-4222-8222-222222222222',
    createdBy: null,
    createdAt: '2026-11-20T12:00:00.000Z',
    ...overrides,
  };
}

function makePlatformSummary(
  platform: MetricPlatform,
  history: MetricSnapshot[],
): PlatformMetricSummary {
  const latest = history.length > 0 ? (history[history.length - 1] ?? null) : null;
  const previous = history.length > 1 ? (history[history.length - 2] ?? null) : null;
  return {
    platform,
    latest,
    previous,
    followersDelta: latest && previous ? latest.followersCount - previous.followersCount : null,
    monthlyViewsDelta:
      latest &&
      previous &&
      latest.monthlyViews !== null &&
      previous.monthlyViews !== null
        ? latest.monthlyViews - previous.monthlyViews
        : null,
    history,
  };
}

describe('Front-End Lot 3 utils', () => {
  describe('utils/gear', () => {
    it('parseEuroInputToCents convertit exactement les montants sans erreur flottante', () => {
      // Act & Assert
      expect(parseEuroInputToCents('1099')).toBe(109900);
      expect(parseEuroInputToCents('1 099,50')).toBe(109950);
      expect(parseEuroInputToCents('19.99')).toBe(1999);
      expect(parseEuroInputToCents('0.29')).toBe(29);
      expect(parseEuroInputToCents('12,5')).toBe(1250);
      expect(parseEuroInputToCents('12,05')).toBe(1205);
      expect(parseEuroInputToCents(',50')).toBe(50);
      expect(parseEuroInputToCents('.05')).toBe(5);
      expect(parseEuroInputToCents('0')).toBe(0);
      expect(parseEuroInputToCents('0,00')).toBe(0);
      expect(parseEuroInputToCents('0,01')).toBe(1);
      expect(parseEuroInputToCents('1 099,50 €')).toBe(109950);
      expect(parseEuroInputToCents('€ 12,50')).toBe(1250);
      expect(parseEuroInputToCents('€12.50')).toBe(1250);
      expect(parseEuroInputToCents('1\u00a0099,50')).toBe(109950);
      expect(parseEuroInputToCents('1\u202f099,50')).toBe(109950);

      expect(parseEuroInputToCents('')).toBeNull();
      expect(parseEuroInputToCents('   ')).toBeNull();
      expect(parseEuroInputToCents('-10')).toBeNull();
      expect(parseEuroInputToCents('+10')).toBeNull();
      expect(parseEuroInputToCents('12,345')).toBeNull();
      expect(parseEuroInputToCents('1.234,56')).toBeNull();
      expect(parseEuroInputToCents('12.34.56')).toBeNull();
      expect(parseEuroInputToCents('abc')).toBeNull();
      expect(parseEuroInputToCents('1e5')).toBeNull();
      expect(parseEuroInputToCents('Infinity')).toBeNull();
      expect(parseEuroInputToCents('NaN')).toBeNull();
      expect(parseEuroInputToCents('€')).toBeNull();
      expect(parseEuroInputToCents('.')).toBeNull();
      expect(parseEuroInputToCents(',')).toBeNull();
      expect(parseEuroInputToCents('10€99')).toBeNull();
      expect(parseEuroInputToCents('1099,')).toBeNull();
    });

    it('formate les centimes en euros déterministes avec séparateur milliers et signe optionnel', () => {
      // Act & Assert
      expect(formatCentsToEur(0)).toBe('0,00 €');
      expect(formatCentsToEur(0, { signed: true })).toBe('0,00 €');
      expect(formatCentsToEur(101)).toBe('1,01 €');
      expect(formatCentsToEur(109900)).toBe('1 099,00 €');
      expect(formatCentsToEur(44260)).toBe('442,60 €');
      expect(formatCentsToEur(44260, { signed: true })).toBe('+442,60 €');
      expect(formatCentsToEur(-44260)).toBe('-442,60 €');
      expect(formatCentsToEur(-50, { signed: true })).toBe('-0,50 €');
      expect(formatCentsToEur(Number.NaN)).toBe('0,00 €');
      expect(formatCentsToEur(Number.POSITIVE_INFINITY)).toBe('0,00 €');
      expect(formatCentsToEur(5)).toBe('0,05 €');
      expect(centsToEuroInputString(109950)).toBe('1099,50');
      expect(centsToEuroInputString(0)).toBe('0,00');
      expect(centsToEuroInputString(-10)).toBe('0,00');
      expect(centsToEuroInputString(Number.NaN)).toBe('0,00');
    });

    it('computePayerSharePreview répartit exactement les centimes impairs sans perte ni flottants', () => {
      // Act & Assert : 101 centimes en 50/50 -> Math.round(50.5)=51 et 101-51=50
      const splitOdd = computePayerSharePreview(101, 'SPLIT_50_50', 99);
      expect(splitOdd).toEqual({
        effectivePercent: 50,
        payerShareCents: 51,
        otherShareCents: 50,
      });
      expect(splitOdd.payerShareCents + splitOdd.otherShareCents).toBe(101);

      // Act & Assert : 101 centimes en PERSONAL -> 100% forcé
      const personalOdd = computePayerSharePreview(101, 'PERSONAL', 10);
      expect(personalOdd).toEqual({
        effectivePercent: 100,
        payerShareCents: 101,
        otherShareCents: 0,
      });

      // Act & Assert : 169 € en CUSTOM 60% et 103 centimes en CUSTOM 33%
      expect(computePayerSharePreview(16900, 'CUSTOM', 60)).toEqual({
        effectivePercent: 60,
        payerShareCents: 10140,
        otherShareCents: 6760,
      });

      const customOdd = computePayerSharePreview(103, 'CUSTOM', 33);
      expect(customOdd).toEqual({
        effectivePercent: 33,
        payerShareCents: 34,
        otherShareCents: 69,
      });
      expect(customOdd.payerShareCents + customOdd.otherShareCents).toBe(103);

      // Act & Assert : bornes CUSTOM 0%, 100%, prix négatif et pourcentage NaN
      expect(computePayerSharePreview(101, 'CUSTOM', 0)).toEqual({
        effectivePercent: 0,
        payerShareCents: 0,
        otherShareCents: 101,
      });
      expect(computePayerSharePreview(101, 'CUSTOM', 100)).toEqual({
        effectivePercent: 100,
        payerShareCents: 101,
        otherShareCents: 0,
      });
      expect(computePayerSharePreview(-50, 'CUSTOM', Number.NaN)).toEqual({
        effectivePercent: 50,
        payerShareCents: 0,
        otherShareCents: 0,
      });
    });

    it('expose toutes les métadonnées matériel (catégories, statuts, modes de partage)', () => {
      for (const category of GEAR_CATEGORIES) {
        expect(getGearCategoryMeta(category).value).toBe(category);
      }
      for (const status of GEAR_STATUSES) {
        expect(getGearStatusMeta(status).value).toBe(status);
      }
      for (const mode of GEAR_SHARE_MODES) {
        expect(getGearShareModeMeta(mode).value).toBe(mode);
      }
    });
  });

  describe('utils/goals', () => {
    it('formate les nombres compacts, entiers et deltas signés', () => {
      // Act & Assert
      expect(formatCompactNumber(null)).toBe('—');
      expect(formatCompactNumber(undefined)).toBe('—');
      expect(formatCompactNumber(0)).toBe('0');
      expect(formatCompactNumber(740)).toBe('740');
      expect(formatCompactNumber(1200)).toBe('1,2k');
      expect(formatCompactNumber(3620)).toBe('3,6k');
      expect(formatCompactNumber(10000)).toBe('10k');
      expect(formatCompactNumber(149500)).toBe('149,5k');
      expect(formatCompactNumber(1000000)).toBe('1M');
      expect(formatCompactNumber(1250000)).toBe('1,3M');

      expect(formatIntegerWithSpaces(3620)).toBe('3 620');
      expect(formatIntegerWithSpaces(null)).toBe('—');

      expect(formatSignedDelta(null)).toBe('—');
      expect(formatSignedDelta(0)).toBe('0');
      expect(formatSignedDelta(430)).toBe('+430');
      expect(formatSignedDelta(1060)).toBe('+1 060');
      expect(formatSignedDelta(-120)).toBe('-120');
      expect(formatSignedDelta(14500, true)).toBe('+14,5k');

      expect(dateInputToUtcIso('2026-11-20')).toBe('2026-11-20T12:00:00.000Z');
      expect(dateInputToUtcIso('2026-02-30')).toBeNull();
      expect(formatUtcShortDate('2026-11-20T12:00:00.000Z')).toBe('20 nov. 2026');
    });

    it('buildGrowthChartModel gère proprement le cas 0 point', () => {
      // Arrange
      const emptyOverview: PlatformMetricSummary[] = [
        makePlatformSummary('INSTAGRAM', []),
        makePlatformSummary('TIKTOK', []),
        makePlatformSummary('YOUTUBE', []),
      ];

      // Act
      const model = buildGrowthChartModel(emptyOverview);

      // Assert
      expect(model.hasData).toBe(false);
      expect(model.totalPointsCount).toBe(0);
      expect(model.yTicks).toHaveLength(0);
      expect(model.xLabels).toHaveLength(0);
      expect(model.series).toHaveLength(3);
      for (const series of model.series) {
        expect(series.points).toHaveLength(0);
        expect(series.pathD).toBe('');
      }
    });

    it('buildGrowthChartModel gère proprement le cas 1 point unique centré sans division par zéro', () => {
      // Arrange
      const singleOverview: PlatformMetricSummary[] = [
        makePlatformSummary('INSTAGRAM', [
          makeSnapshot({
            id: 'ig-1',
            platform: 'INSTAGRAM',
            recordedAt: '2026-12-01T10:00:00.000Z',
            followersCount: 3620,
            monthlyViews: 61200,
          }),
        ]),
        makePlatformSummary('TIKTOK', []),
        makePlatformSummary('YOUTUBE', []),
      ];

      // Act
      const model = buildGrowthChartModel(singleOverview);

      // Assert
      expect(model.hasData).toBe(true);
      expect(model.totalPointsCount).toBe(1);
      expect(model.xLabels).toHaveLength(1);
      expect(model.xLabels[0]?.anchor).toBe('middle');

      const igSeries = model.series.find((s) => s.platform === 'INSTAGRAM');
      expect(igSeries?.points).toHaveLength(1);
      const pt = igSeries?.points[0];
      expect(pt).toBeDefined();
      if (pt) {
        const expectedCenterX =
          model.padding.left +
          (model.width - model.padding.left - model.padding.right) / 2;
        expect(pt.x).toBe(Number(expectedCenterX.toFixed(1)));
        expect(pt.y).toBeGreaterThanOrEqual(model.padding.top);
        expect(pt.y).toBeLessThanOrEqual(model.height - model.padding.bottom);
      }
      expect(igSeries?.pathD).toMatch(/^M \d/);
    });

    it('buildGrowthChartModel garantit des graduations Y uniques pour rawMax <= 4 et un label X unique sur une même journée', () => {
      // Arrange : 2 relevés le même jour avec valeurs 1 et 2
      const sameDaySmallValues: PlatformMetricSummary[] = [
        makePlatformSummary('YOUTUBE', [
          makeSnapshot({
            id: 'yt-a',
            platform: 'YOUTUBE',
            recordedAt: '2026-12-10T09:00:00.000Z',
            followersCount: 1,
            monthlyViews: null,
          }),
          makeSnapshot({
            id: 'yt-b',
            platform: 'YOUTUBE',
            recordedAt: '2026-12-10T18:00:00.000Z',
            followersCount: 2,
            monthlyViews: null,
          }),
        ]),
        makePlatformSummary('INSTAGRAM', []),
        makePlatformSummary('TIKTOK', []),
      ];

      // Act
      const model = buildGrowthChartModel(sameDaySmallValues);

      // Assert : graduations Y uniques [0, 1, 2, 3, 4] et un seul label X centré
      expect(model.maxY).toBe(4);
      expect(model.yTicks.map((tick) => tick.value)).toEqual([0, 1, 2, 3, 4]);
      expect(model.xLabels).toHaveLength(1);
      expect(model.xLabels[0]?.label).toBe('10 déc.');
      expect(model.xLabels[0]?.anchor).toBe('middle');
    });

    it('buildGrowthChartModel trace plusieurs séries chronologiques, filtre par plateforme et bascule sur les vues', () => {
      // Arrange
      const overview: PlatformMetricSummary[] = [
        makePlatformSummary('INSTAGRAM', [
          makeSnapshot({
            id: 'ig-3',
            platform: 'INSTAGRAM',
            recordedAt: '2026-12-08T10:00:00.000Z',
            followersCount: 3620,
            monthlyViews: 61200,
          }),
          makeSnapshot({
            id: 'ig-1',
            platform: 'INSTAGRAM',
            recordedAt: '2026-11-19T10:00:00.000Z',
            followersCount: 2840,
            monthlyViews: 38000,
          }),
          makeSnapshot({
            id: 'ig-2',
            platform: 'INSTAGRAM',
            recordedAt: '2026-11-26T10:00:00.000Z',
            followersCount: 3190,
            monthlyViews: null,
          }),
        ]),
        makePlatformSummary('TIKTOK', [
          makeSnapshot({
            id: 'tt-1',
            platform: 'TIKTOK',
            recordedAt: '2026-11-19T10:00:00.000Z',
            followersCount: 4950,
            monthlyViews: 92000,
          }),
          makeSnapshot({
            id: 'tt-2',
            platform: 'TIKTOK',
            recordedAt: '2026-12-08T10:00:00.000Z',
            followersCount: 6840,
            monthlyViews: 149500,
          }),
        ]),
        makePlatformSummary('YOUTUBE', [
          makeSnapshot({
            id: 'yt-1',
            platform: 'YOUTUBE',
            recordedAt: '2026-11-19T10:00:00.000Z',
            followersCount: 740,
            monthlyViews: 14200,
          }),
        ]),
      ];

      // Act
      const followersModel = buildGrowthChartModel(overview);
      const filteredViewsModel = buildGrowthChartModel(overview, {
        metric: 'views',
        visiblePlatforms: ['INSTAGRAM'],
      });

      // Assert : followers multi-séries
      expect(followersModel.hasData).toBe(true);
      expect(followersModel.totalPointsCount).toBe(6);
      expect(followersModel.series).toHaveLength(3);
      expect(followersModel.yTicks.length).toBeGreaterThanOrEqual(4);
      expect(followersModel.xLabels.length).toBeGreaterThanOrEqual(2);

      const igSeries = followersModel.series.find((s) => s.platform === 'INSTAGRAM');
      expect(igSeries?.strokeColor).toBe('#E1306C');
      expect(igSeries?.points.map((p) => p.id)).toEqual(['ig-1', 'ig-2', 'ig-3']);
      const igPoints = igSeries?.points ?? [];
      expect(igPoints[0]?.x).toBeLessThan(igPoints[1]?.x ?? 0);
      expect(igPoints[1]?.x).toBeLessThan(igPoints[2]?.x ?? 0);
      // Plus grand nombre d'abonnés -> coordonnée SVG y plus haute (valeur numérique plus faible)
      expect(igPoints[2]?.y).toBeLessThan(igPoints[0]?.y ?? 0);

      // Assert : filtre plateforme + métrique vues (ig-2 avec monthlyViews: null est ignoré)
      expect(filteredViewsModel.series).toHaveLength(1);
      expect(filteredViewsModel.totalPointsCount).toBe(2);
      expect(filteredViewsModel.series[0]?.points.map((p) => p.id)).toEqual(['ig-1', 'ig-3']);

      // Assert : surcharge dynamique colorByPlatform
      const customColoredModel = buildGrowthChartModel(overview, {
        colorByPlatform: { INSTAGRAM: '#112233', TIKTOK: '#445566' },
      });
      expect(customColoredModel.series.find((s) => s.platform === 'INSTAGRAM')?.strokeColor).toBe(
        '#112233',
      );
      expect(customColoredModel.series.find((s) => s.platform === 'TIKTOK')?.strokeColor).toBe(
        '#445566',
      );
      expect(customColoredModel.series.find((s) => s.platform === 'YOUTUBE')?.strokeColor).toBe(
        '#DC2626',
      );
    });

    it('buildGrowthChartModel gère le cas vues mensuelles toutes null et valeur maximale nulle sans division par zéro', () => {
      // Arrange
      const zeroAndNullViewsOverview: PlatformMetricSummary[] = [
        makePlatformSummary('INSTAGRAM', [
          makeSnapshot({
            id: 'ig-zero-1',
            platform: 'INSTAGRAM',
            recordedAt: '2026-11-10T10:00:00.000Z',
            followersCount: 0,
            monthlyViews: null,
          }),
          makeSnapshot({
            id: 'ig-zero-2',
            platform: 'INSTAGRAM',
            recordedAt: '2026-11-20T10:00:00.000Z',
            followersCount: 0,
            monthlyViews: null,
          }),
        ]),
        makePlatformSummary('TIKTOK', []),
        makePlatformSummary('YOUTUBE', []),
      ];

      // Act
      const viewsModel = buildGrowthChartModel(zeroAndNullViewsOverview, { metric: 'views' });
      const zeroFollowersModel = buildGrowthChartModel(zeroAndNullViewsOverview, {
        metric: 'followers',
      });

      // Assert : vues toutes nulles -> aucune donnée traçable
      expect(viewsModel.hasData).toBe(false);
      expect(viewsModel.totalPointsCount).toBe(0);
      expect(viewsModel.series.every((s) => s.pathD === '')).toBe(true);

      // Assert : rawMax === 0 -> échelle de secours 0..100, points en bas du tracé
      expect(zeroFollowersModel.hasData).toBe(true);
      expect(zeroFollowersModel.maxY).toBe(100);
      expect(zeroFollowersModel.yTicks.map((t) => t.value)).toEqual([0, 25, 50, 75, 100]);
      const igZeroPoints =
        zeroFollowersModel.series.find((s) => s.platform === 'INSTAGRAM')?.points ?? [];
      expect(igZeroPoints).toHaveLength(2);
      const bottomPlotY = zeroFollowersModel.height - zeroFollowersModel.padding.bottom;
      expect(igZeroPoints[0]?.y).toBe(bottomPlotY);
      expect(igZeroPoints[1]?.y).toBe(bottomPlotY);
      expect(zeroFollowersModel.xLabels).toHaveLength(2);
      expect(zeroFollowersModel.xLabels[0]?.anchor).toBe('start');
      expect(zeroFollowersModel.xLabels[1]?.anchor).toBe('end');
    });

    it('expose toutes les métadonnées objectifs et plateformes', () => {
      for (const platform of GOAL_PLATFORMS) {
        expect(getGoalPlatformMeta(platform).value).toBe(platform);
      }
      for (const platform of METRIC_PLATFORMS) {
        expect(getMetricPlatformMeta(platform).value).toBe(platform);
      }
      for (const metricType of GOAL_METRIC_TYPES) {
        expect(getGoalMetricTypeMeta(metricType).value).toBe(metricType);
      }
      for (const status of GOAL_STATUSES) {
        expect(getGoalStatusMeta(status).value).toBe(status);
      }
      for (const source of GOAL_VALUE_SOURCES) {
        expect(getGoalValueSourceMeta(source).value).toBe(source);
      }
    });

    it('parseStrictNonNegativeInt accepte chaînes et nombres coercés par Vue v-model', () => {
      expect(parseStrictNonNegativeInt('5000')).toBe(5000);
      expect(parseStrictNonNegativeInt(5000)).toBe(5000);
      expect(parseStrictNonNegativeInt(' 0 ')).toBe(0);
      expect(parseStrictNonNegativeInt(0)).toBe(0);
      expect(parseStrictNonNegativeInt('')).toBeNull();
      expect(parseStrictNonNegativeInt('  ')).toBeNull();
      expect(parseStrictNonNegativeInt(null)).toBeNull();
      expect(parseStrictNonNegativeInt(undefined)).toBeNull();
      expect(parseStrictNonNegativeInt(-1)).toBeNull();
      expect(parseStrictNonNegativeInt(12.5)).toBeNull();
      expect(parseStrictNonNegativeInt(Number.NaN)).toBeNull();
    });
  });
});
