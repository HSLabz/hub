import {
  GOAL_METRIC_TYPES,
  GOAL_PLATFORMS,
  GOAL_STATUSES,
  GOAL_VALUE_SOURCES,
  METRIC_PLATFORMS,
  type GoalMetricType,
  type GoalPlatform,
  type GoalStatus,
  type GoalValueSource,
  type MetricPlatform,
  type PlatformMetricSummary,
} from '#shared/types/goals';
import type { BadgeVariant } from '~/components/ui/AppBadge.vue';

export interface GoalPlatformMeta {
  value: GoalPlatform;
  label: string;
  shortLabel: string;
  badgeVariant: BadgeVariant;
}

export interface MetricPlatformMeta {
  value: MetricPlatform;
  label: string;
  shortLabel: string;
  badgeVariant: BadgeVariant;
  strokeColor: string;
  dotClass: string;
  textClass: string;
}

export interface GoalMetricTypeMeta {
  value: GoalMetricType;
  label: string;
  shortLabel: string;
  unitLabel: string;
  badgeVariant: BadgeVariant;
}

export interface GoalStatusMeta {
  value: GoalStatus;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface GoalValueSourceMeta {
  value: GoalValueSource;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface GrowthChartPoint {
  id: string;
  platform: MetricPlatform;
  recordedAt: string;
  timestampMs: number;
  value: number;
  followersCount: number;
  monthlyViews: number | null;
  notes: string | null;
  x: number;
  y: number;
  dateLabel: string;
}

export interface GrowthChartSeries {
  platform: MetricPlatform;
  label: string;
  strokeColor: string;
  points: GrowthChartPoint[];
  polylinePoints: string;
  pathD: string;
}

export interface GrowthChartTick {
  value: number;
  label: string;
  y: number;
}

export interface GrowthChartXLabel {
  label: string;
  x: number;
  anchor: 'start' | 'middle' | 'end';
}

export interface GrowthChartModel {
  width: number;
  height: number;
  padding: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  minY: number;
  maxY: number;
  yTicks: GrowthChartTick[];
  xLabels: GrowthChartXLabel[];
  series: GrowthChartSeries[];
  totalPointsCount: number;
  hasData: boolean;
}

export type GrowthChartMetric = 'followers' | 'views';

export interface BuildGrowthChartOptions {
  metric?: GrowthChartMetric;
  visiblePlatforms?: readonly MetricPlatform[];
  colorByPlatform?: Partial<Record<MetricPlatform, string>>;
  width?: number;
  height?: number;
}

const MONTH_SHORT_FR = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
] as const;

export const GOAL_PLATFORM_META: Record<GoalPlatform, GoalPlatformMeta> = {
  GLOBAL: {
    value: 'GLOBAL',
    label: 'Global (Duo)',
    shortLabel: 'Global',
    badgeVariant: 'primary',
  },
  INSTAGRAM: {
    value: 'INSTAGRAM',
    label: 'Instagram',
    shortLabel: 'IG',
    badgeVariant: 'instagram',
  },
  TIKTOK: {
    value: 'TIKTOK',
    label: 'TikTok',
    shortLabel: 'TikTok',
    badgeVariant: 'tiktok',
  },
  YOUTUBE: {
    value: 'YOUTUBE',
    label: 'YouTube',
    shortLabel: 'YT',
    badgeVariant: 'youtube',
  },
};

export const GOAL_PLATFORM_OPTIONS: readonly GoalPlatformMeta[] = GOAL_PLATFORMS.map(
  (platform) => GOAL_PLATFORM_META[platform],
);

export const METRIC_PLATFORM_META: Record<MetricPlatform, MetricPlatformMeta> = {
  INSTAGRAM: {
    value: 'INSTAGRAM',
    label: 'Instagram',
    shortLabel: 'IG',
    badgeVariant: 'instagram',
    strokeColor: '#E1306C',
    dotClass: 'bg-[#E1306C]',
    textClass: 'text-text-primary',
  },
  TIKTOK: {
    value: 'TIKTOK',
    label: 'TikTok',
    shortLabel: 'TikTok',
    badgeVariant: 'tiktok',
    strokeColor: '#0891B2',
    dotClass: 'bg-[#0891B2]',
    textClass: 'text-text-primary',
  },
  YOUTUBE: {
    value: 'YOUTUBE',
    label: 'YouTube',
    shortLabel: 'YT',
    badgeVariant: 'youtube',
    strokeColor: '#DC2626',
    dotClass: 'bg-[#DC2626]',
    textClass: 'text-text-primary',
  },
};

export const METRIC_PLATFORM_OPTIONS: readonly MetricPlatformMeta[] = METRIC_PLATFORMS.map(
  (platform) => METRIC_PLATFORM_META[platform],
);

export const GOAL_METRIC_TYPE_META: Record<GoalMetricType, GoalMetricTypeMeta> = {
  FOLLOWERS: {
    value: 'FOLLOWERS',
    label: 'Abonnés',
    shortLabel: 'Abonnés',
    unitLabel: 'abonnés',
    badgeVariant: 'default',
  },
  POSTS_PER_WEEK: {
    value: 'POSTS_PER_WEEK',
    label: 'Cadence / semaine',
    shortLabel: 'Cadence',
    unitLabel: 'posts/sem',
    badgeVariant: 'default',
  },
  VIEWS: {
    value: 'VIEWS',
    label: 'Vues mensuelles',
    shortLabel: 'Vues',
    unitLabel: 'vues/mois',
    badgeVariant: 'default',
  },
  MILESTONE: {
    value: 'MILESTONE',
    label: 'Jalon libre',
    shortLabel: 'Jalon',
    unitLabel: 'unités',
    badgeVariant: 'default',
  },
};

export const GOAL_METRIC_TYPE_OPTIONS: readonly GoalMetricTypeMeta[] = GOAL_METRIC_TYPES.map(
  (metricType) => GOAL_METRIC_TYPE_META[metricType],
);

export const GOAL_STATUS_META: Record<GoalStatus, GoalStatusMeta> = {
  ACTIVE: {
    value: 'ACTIVE',
    label: 'Actif',
    badgeVariant: 'primary',
  },
  COMPLETED: {
    value: 'COMPLETED',
    label: 'Atteint',
    badgeVariant: 'success',
  },
  PAUSED: {
    value: 'PAUSED',
    label: 'En pause',
    badgeVariant: 'default',
  },
};

export const GOAL_STATUS_OPTIONS: readonly GoalStatusMeta[] = GOAL_STATUSES.map(
  (status) => GOAL_STATUS_META[status],
);

export const GOAL_VALUE_SOURCE_META: Record<GoalValueSource, GoalValueSourceMeta> = {
  MANUAL: {
    value: 'MANUAL',
    label: 'Saisie manuelle',
    badgeVariant: 'default',
  },
  SNAPSHOTS: {
    value: 'SNAPSHOTS',
    label: 'Auto · Relevés',
    badgeVariant: 'default',
  },
  PUBLICATIONS: {
    value: 'PUBLICATIONS',
    label: 'Auto · Planning',
    badgeVariant: 'default',
  },
};

export const GOAL_VALUE_SOURCE_OPTIONS: readonly GoalValueSourceMeta[] = GOAL_VALUE_SOURCES.map(
  (source) => GOAL_VALUE_SOURCE_META[source],
);

export function getGoalPlatformMeta(platform: GoalPlatform): GoalPlatformMeta {
  return GOAL_PLATFORM_META[platform];
}

export function getMetricPlatformMeta(platform: MetricPlatform): MetricPlatformMeta {
  return METRIC_PLATFORM_META[platform];
}

export function getGoalMetricTypeMeta(metricType: GoalMetricType): GoalMetricTypeMeta {
  return GOAL_METRIC_TYPE_META[metricType];
}

export function getGoalStatusMeta(status: GoalStatus): GoalStatusMeta {
  return GOAL_STATUS_META[status];
}

export function getGoalValueSourceMeta(source: GoalValueSource): GoalValueSourceMeta {
  return GOAL_VALUE_SOURCE_META[source];
}

export function formatIntegerWithSpaces(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }
  const rounded = Math.round(value);
  const sign = rounded < 0 ? '-' : '';
  const absStr = String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${absStr}`;
}

export function formatCompactNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }

  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(Math.round(value));

  if (abs < 1000) {
    return `${sign}${abs}`;
  }

  if (abs < 1_000_000) {
    const tenths = Math.round(abs / 100);
    if (tenths >= 10_000) {
      return `${sign}1M`;
    }
    const whole = Math.floor(tenths / 10);
    const dec = tenths % 10;
    return dec === 0 ? `${sign}${whole}k` : `${sign}${whole},${dec}k`;
  }

  const tenthsM = Math.round(abs / 100_000);
  const wholeM = Math.floor(tenthsM / 10);
  const decM = tenthsM % 10;
  return decM === 0 ? `${sign}${wholeM}M` : `${sign}${wholeM},${decM}M`;
}

export function formatSignedDelta(
  delta: number | null | undefined,
  compact = false,
): string {
  if (delta === null || delta === undefined || !Number.isFinite(delta)) {
    return '—';
  }

  const rounded = Math.round(delta);
  if (rounded === 0) {
    return '0';
  }

  const absFormatted = compact
    ? formatCompactNumber(Math.abs(rounded))
    : formatIntegerWithSpaces(Math.abs(rounded));

  return rounded > 0 ? `+${absFormatted}` : `-${absFormatted}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatUtcShortDate(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const day = pad2(parsed.getUTCDate());
  const month = MONTH_SHORT_FR[parsed.getUTCMonth()] ?? '';
  const year = parsed.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

export function formatLocalShortDate(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const day = pad2(parsed.getDate());
  const month = MONTH_SHORT_FR[parsed.getMonth()] ?? '';
  const year = parsed.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatUtcDayMonth(timestampMs: number): string {
  const parsed = new Date(timestampMs);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const day = parsed.getUTCDate();
  const month = MONTH_SHORT_FR[parsed.getUTCMonth()] ?? '';
  return `${day} ${month}`;
}

export function isoToDateInput(iso: string | null | undefined): string {
  if (!iso) {
    return '';
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
}

export function dateInputToUtcIso(dateValue: string): string | null {
  const trimmed = dateValue.trim();
  if (!trimmed) {
    return null;
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return parsed.toISOString();
}

function computeNiceScale(rawMax: number): { maxY: number; step: number } {
  if (!Number.isFinite(rawMax) || rawMax <= 0) {
    return { maxY: 100, step: 25 };
  }
  if (rawMax <= 4) {
    return { maxY: 4, step: 1 };
  }

  const rawStep = rawMax / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;

  let niceNormalized = 10;
  if (normalized <= 1) {
    niceNormalized = 1;
  } else if (normalized <= 2) {
    niceNormalized = 2;
  } else if (normalized <= 2.5) {
    niceNormalized = 2.5;
  } else if (normalized <= 5) {
    niceNormalized = 5;
  }

  const step = niceNormalized * magnitude;
  const maxY = Math.max(step * 4, Math.ceil(rawMax / step) * step);
  return { maxY, step };
}

/**
 * Pure geometry builder for the responsive, zero-dependency SVG growth chart.
 * Safely handles 0 point, 1 point (or same-timestamp points), and N chronological points.
 */
export function buildGrowthChartModel(
  platforms: readonly PlatformMetricSummary[],
  options: BuildGrowthChartOptions = {},
): GrowthChartModel {
  const width = options.width ?? 720;
  const height = options.height ?? 280;
  const padding = { top: 20, right: 24, bottom: 36, left: 56 };
  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, height - padding.top - padding.bottom);
  const metric: GrowthChartMetric = options.metric ?? 'followers';

  const visibleSet = new Set<MetricPlatform>(
    options.visiblePlatforms && options.visiblePlatforms.length > 0
      ? options.visiblePlatforms
      : METRIC_PLATFORMS,
  );

  interface RawPoint {
    id: string;
    platform: MetricPlatform;
    recordedAt: string;
    createdAt: string;
    timestampMs: number;
    value: number;
    followersCount: number;
    monthlyViews: number | null;
    notes: string | null;
  }

  const rawByPlatform = new Map<MetricPlatform, RawPoint[]>();
  const allRawPoints: RawPoint[] = [];

  for (const summary of platforms) {
    if (!visibleSet.has(summary.platform)) {
      continue;
    }
    const list: RawPoint[] = [];
    for (const snapshot of summary.history) {
      const value =
        metric === 'views' ? snapshot.monthlyViews : snapshot.followersCount;
      if (value === null || !Number.isFinite(value)) {
        continue;
      }
      const timestampMs = Date.parse(snapshot.recordedAt);
      if (!Number.isFinite(timestampMs)) {
        continue;
      }
      const rawPoint: RawPoint = {
        id: snapshot.id,
        platform: snapshot.platform,
        recordedAt: snapshot.recordedAt,
        createdAt: snapshot.createdAt,
        timestampMs,
        value,
        followersCount: snapshot.followersCount,
        monthlyViews: snapshot.monthlyViews,
        notes: snapshot.notes,
      };
      list.push(rawPoint);
      allRawPoints.push(rawPoint);
    }

    list.sort((a, b) => {
      if (a.timestampMs !== b.timestampMs) {
        return a.timestampMs - b.timestampMs;
      }
      return a.createdAt.localeCompare(b.createdAt);
    });

    rawByPlatform.set(summary.platform, list);
  }

  const firstPoint = allRawPoints[0];
  if (!firstPoint) {
    const emptySeries: GrowthChartSeries[] = platforms
      .filter((summary) => visibleSet.has(summary.platform))
      .map((summary) => {
        const meta = getMetricPlatformMeta(summary.platform);
        const strokeColor = options.colorByPlatform?.[summary.platform] ?? meta.strokeColor;
        return {
          platform: summary.platform,
          label: meta.label,
          strokeColor,
          points: [],
          polylinePoints: '',
          pathD: '',
        };
      });

    return {
      width,
      height,
      padding,
      minY: 0,
      maxY: 0,
      yTicks: [],
      xLabels: [],
      series: emptySeries,
      totalPointsCount: 0,
      hasData: false,
    };
  }

  let minTime = firstPoint.timestampMs;
  let maxTime = firstPoint.timestampMs;
  let rawMaxValue = firstPoint.value;

  for (const pt of allRawPoints) {
    if (pt.timestampMs < minTime) {
      minTime = pt.timestampMs;
    }
    if (pt.timestampMs > maxTime) {
      maxTime = pt.timestampMs;
    }
    if (pt.value > rawMaxValue) {
      rawMaxValue = pt.value;
    }
  }

  const minY = 0;
  const { maxY } = computeNiceScale(rawMaxValue);
  const timeSpan = maxTime - minTime;
  const valueSpan = Math.max(1, maxY - minY);

  const projectX = (timestampMs: number): number => {
    if (timeSpan <= 0) {
      return Number((padding.left + plotWidth / 2).toFixed(1));
    }
    const ratio = (timestampMs - minTime) / timeSpan;
    return Number((padding.left + ratio * plotWidth).toFixed(1));
  };

  const projectY = (val: number): number => {
    const ratio = (val - minY) / valueSpan;
    return Number((padding.top + plotHeight - ratio * plotHeight).toFixed(1));
  };

  const series: GrowthChartSeries[] = [];
  for (const summary of platforms) {
    if (!visibleSet.has(summary.platform)) {
      continue;
    }
    const meta = getMetricPlatformMeta(summary.platform);
    const rawList = rawByPlatform.get(summary.platform) ?? [];

    const points: GrowthChartPoint[] = rawList.map((raw) => ({
      id: raw.id,
      platform: raw.platform,
      recordedAt: raw.recordedAt,
      timestampMs: raw.timestampMs,
      value: raw.value,
      followersCount: raw.followersCount,
      monthlyViews: raw.monthlyViews,
      notes: raw.notes,
      x: projectX(raw.timestampMs),
      y: projectY(raw.value),
      dateLabel: formatUtcDayMonth(raw.timestampMs),
    }));

    const polylinePoints = points.map((pt) => `${pt.x},${pt.y}`).join(' ');
    const firstProjected = points[0];
    const pathD = !firstProjected
      ? ''
      : points.length === 1
        ? `M ${firstProjected.x} ${firstProjected.y}`
        : points
            .map((pt, index) => `${index === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`)
            .join(' ');

    series.push({
      platform: summary.platform,
      label: meta.label,
      strokeColor: options.colorByPlatform?.[summary.platform] ?? meta.strokeColor,
      points,
      polylinePoints,
      pathD,
    });
  }

  const yTicks: GrowthChartTick[] = [];
  const tickCount = 4;
  for (let i = 0; i <= tickCount; i += 1) {
    const value = Math.round((maxY * i) / tickCount);
    yTicks.push({
      value,
      label: formatCompactNumber(value),
      y: projectY(value),
    });
  }

  const minDayLabel = formatUtcDayMonth(minTime);
  const maxDayLabel = formatUtcDayMonth(maxTime);
  const xLabels: GrowthChartXLabel[] = [];
  if (timeSpan <= 0 || minDayLabel === maxDayLabel) {
    xLabels.push({
      label: minDayLabel,
      x: Number((padding.left + plotWidth / 2).toFixed(1)),
      anchor: 'middle',
    });
  } else {
    xLabels.push({
      label: minDayLabel,
      x: padding.left,
      anchor: 'start',
    });
    const uniqueTimestamps = new Set(allRawPoints.map((pt) => formatUtcDayMonth(pt.timestampMs)));
    if (uniqueTimestamps.size >= 3) {
      const midTime = Math.round((minTime + maxTime) / 2);
      const midDayLabel = formatUtcDayMonth(midTime);
      if (midDayLabel !== minDayLabel && midDayLabel !== maxDayLabel) {
        xLabels.push({
          label: midDayLabel,
          x: Number((padding.left + plotWidth / 2).toFixed(1)),
          anchor: 'middle',
        });
      }
    }
    xLabels.push({
      label: maxDayLabel,
      x: padding.left + plotWidth,
      anchor: 'end',
    });
  }

  return {
    width,
    height,
    padding,
    minY,
    maxY,
    yTicks,
    xLabels,
    series,
    totalPointsCount: allRawPoints.length,
    hasData: true,
  };
}

/**
 * Parses a strict non-negative integer from either a string or a Vue-coerced `number` input value.
 */
export function parseStrictNonNegativeInt(
  raw: string | number | null | undefined,
): number | null {
  if (typeof raw === 'number') {
    return Number.isSafeInteger(raw) && raw >= 0 ? raw : null;
  }
  const trimmed = String(raw ?? '').trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : null;
}
