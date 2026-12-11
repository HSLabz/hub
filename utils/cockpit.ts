import type { CockpitSummary } from '#shared/types/cockpit';
import type { GoalPlatform, MetricPlatform } from '#shared/types/goals';
import { SOCIAL_NETWORK_DEFAULT_COLOR_MAP } from '#shared/types/settings';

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

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatCockpitWeekRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return '—';
  }

  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  const startMonth = MONTH_SHORT_FR[start.getUTCMonth()] ?? '';
  const endMonth = MONTH_SHORT_FR[end.getUTCMonth()] ?? '';

  if (
    start.getUTCMonth() === end.getUTCMonth() &&
    start.getUTCFullYear() === end.getUTCFullYear()
  ) {
    return `${startDay}–${endDay} ${endMonth}`;
  }

  return `${startDay} ${startMonth} – ${endDay} ${endMonth}`;
}

export function isSnapshotStale(
  recordedAt: string | null | undefined,
  nowMs: number,
  maxAgeMs = SEVEN_DAYS_MS,
): boolean {
  if (!recordedAt) {
    return true;
  }
  const recordedMs = Date.parse(recordedAt);
  if (!Number.isFinite(recordedMs)) {
    return true;
  }
  return nowMs - recordedMs > maxAgeMs;
}

export function getUtcDayBadgeParts(iso: string): { day: string; monthShort: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { day: '--', monthShort: '---' };
  }
  return {
    day: pad2(parsed.getUTCDate()),
    monthShort: MONTH_SHORT_FR[parsed.getUTCMonth()] ?? '',
  };
}

export function getLocalDayBadgeParts(iso: string): { day: string; monthShort: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { day: '--', monthShort: '---' };
  }
  return {
    day: pad2(parsed.getDate()),
    monthShort: MONTH_SHORT_FR[parsed.getMonth()] ?? '',
  };
}

export function getGoalAccentBarClass(_platform: GoalPlatform, progressPercent: number): string {
  if (progressPercent >= 100) {
    return 'bg-success';
  }
  return 'bg-primary';
}

export function getGoalAccentStyle(
  platform: GoalPlatform,
  progressPercent: number,
  colorByPlatform?: Partial<Record<MetricPlatform, string>>,
): Record<string, string> {
  if (progressPercent >= 100 || platform === 'GLOBAL') {
    return {};
  }
  const color = colorByPlatform?.[platform] ?? SOCIAL_NETWORK_DEFAULT_COLOR_MAP[platform];
  return { backgroundColor: color };
}

export function getCockpitSyntheticLine(summary: CockpitSummary): string {
  const pubCount = summary.publicationStats.publishedThisWeekCount;
  const pubPart = `${pubCount} ${pubCount > 1 ? 'publications' : 'publication'} cette semaine`;
  const shootPart = summary.nextShootSession
    ? `Prochain tournage : ${summary.nextShootSession.title}`
    : 'Aucun tournage planifié';
  return `${pubPart} · ${shootPart}`;
}
