import {
  PLATFORM_GROUPS,
  PUBLICATION_PLATFORMS,
  PUBLICATION_SLOT_STATUSES,
  type PlatformGroup,
  type PublicationPlatform,
  type PublicationSlot,
  type PublicationSlotStatus,
} from '#shared/types/calendar';
import type { BadgeVariant } from '~/components/ui/AppBadge.vue';

export interface PlatformMeta {
  value: PublicationPlatform;
  label: string;
  shortLabel: string;
  group: PlatformGroup;
  badgeVariant: BadgeVariant;
}

export interface PlatformGroupMeta {
  value: PlatformGroup;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface SlotStatusMeta {
  value: PublicationSlotStatus;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface CalendarDayCell {
  dateKey: string;
  dayNumber: string;
  weekdayShort: string;
  monthShort: string;
  fullLabel: string;
  isCurrentMonth: boolean;
  isToday: boolean;
}

export interface CalendarGridRange {
  anchorDateKey: string;
  startDateKey: string;
  endDateKey: string;
  fromIso: string;
  toIso: string;
  periodLabel: string;
  days: CalendarDayCell[];
}

export const PUBLICATION_PLATFORM_META: Record<PublicationPlatform, PlatformMeta> = {
  INSTAGRAM_REEL: {
    value: 'INSTAGRAM_REEL',
    label: 'Instagram Reel',
    shortLabel: 'IG Reel',
    group: 'INSTAGRAM',
    badgeVariant: 'instagram',
  },
  INSTAGRAM_POST: {
    value: 'INSTAGRAM_POST',
    label: 'Instagram Post',
    shortLabel: 'IG Post',
    group: 'INSTAGRAM',
    badgeVariant: 'instagram',
  },
  TIKTOK: {
    value: 'TIKTOK',
    label: 'TikTok',
    shortLabel: 'TikTok',
    group: 'TIKTOK',
    badgeVariant: 'tiktok',
  },
  YOUTUBE_SHORT: {
    value: 'YOUTUBE_SHORT',
    label: 'YouTube Short',
    shortLabel: 'YT Short',
    group: 'YOUTUBE',
    badgeVariant: 'youtube',
  },
  YOUTUBE_LONG: {
    value: 'YOUTUBE_LONG',
    label: 'YouTube Long',
    shortLabel: 'YT Long',
    group: 'YOUTUBE',
    badgeVariant: 'youtube',
  },
};

export const PUBLICATION_PLATFORM_OPTIONS: readonly PlatformMeta[] = PUBLICATION_PLATFORMS.map(
  (platform) => PUBLICATION_PLATFORM_META[platform],
);

export const PLATFORM_GROUP_META: Record<PlatformGroup, PlatformGroupMeta> = {
  INSTAGRAM: {
    value: 'INSTAGRAM',
    label: 'Instagram',
    badgeVariant: 'instagram',
  },
  TIKTOK: {
    value: 'TIKTOK',
    label: 'TikTok',
    badgeVariant: 'tiktok',
  },
  YOUTUBE: {
    value: 'YOUTUBE',
    label: 'YouTube',
    badgeVariant: 'youtube',
  },
};

export const PLATFORM_GROUP_OPTIONS: readonly PlatformGroupMeta[] = PLATFORM_GROUPS.map(
  (group) => PLATFORM_GROUP_META[group],
);

export const PUBLICATION_SLOT_STATUS_META: Record<PublicationSlotStatus, SlotStatusMeta> = {
  PLANNED: {
    value: 'PLANNED',
    label: 'Planifié',
    badgeVariant: 'primary',
  },
  PUBLISHED: {
    value: 'PUBLISHED',
    label: 'Publié',
    badgeVariant: 'success',
  },
  SKIPPED: {
    value: 'SKIPPED',
    label: 'Ignoré',
    badgeVariant: 'default',
  },
};

export const PUBLICATION_SLOT_STATUS_OPTIONS: readonly SlotStatusMeta[] =
  PUBLICATION_SLOT_STATUSES.map((status) => PUBLICATION_SLOT_STATUS_META[status]);

export const WEEKDAY_SHORT_LABELS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'] as const;

const MONTH_LONG_FR = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
] as const;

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

const WEEKDAY_LONG_FR = [
  'lundi',
  'mardi',
  'mercredi',
  'jeudi',
  'vendredi',
  'samedi',
  'dimanche',
] as const;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function getPlatformMeta(platform: PublicationPlatform): PlatformMeta {
  return PUBLICATION_PLATFORM_META[platform];
}

export function getSlotStatusMeta(status: PublicationSlotStatus): SlotStatusMeta {
  return PUBLICATION_SLOT_STATUS_META[status];
}

export function toUtcDateKey(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function toLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function parseDateKeyParts(dateKey: string): { year: number; month: number; day: number } | null {
  const parts = dateKey.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);

  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }

  return { year, month, day };
}

export function parseUtcDateKey(dateKey: string): Date {
  const parsed = parseDateKeyParts(dateKey);
  if (!parsed) {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }

  return new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day, 0, 0, 0, 0));
}

export function parseLocalDateKey(dateKey: string): Date {
  const parsed = parseDateKeyParts(dateKey);
  if (!parsed) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }

  return new Date(parsed.year, parsed.month - 1, parsed.day, 0, 0, 0, 0);
}

export function localDayStartToUtcIso(dateKey: string): string {
  return parseLocalDateKey(dateKey).toISOString();
}

export function localDayEndToUtcIso(dateKey: string): string {
  const parsed = parseDateKeyParts(dateKey);
  if (!parsed) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999).toISOString();
  }
  return new Date(parsed.year, parsed.month - 1, parsed.day, 23, 59, 59, 999).toISOString();
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const date = parseUtcDateKey(dateKey);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return toUtcDateKey(date);
}

export function addMonthsToDateKey(dateKey: string, deltaMonths: number): string {
  const date = parseUtcDateKey(dateKey);
  const targetMonthStart = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + deltaMonths, 1),
  );
  const daysInTargetMonth = new Date(
    Date.UTC(targetMonthStart.getUTCFullYear(), targetMonthStart.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const clampedDay = Math.min(date.getUTCDate(), daysInTargetMonth);
  targetMonthStart.setUTCDate(clampedDay);
  return toUtcDateKey(targetMonthStart);
}

/**
 * Returns 0 for Monday through 6 for Sunday.
 */
function getMondayIndex(utcDate: Date): number {
  const utcDay = utcDate.getUTCDay();
  return utcDay === 0 ? 6 : utcDay - 1;
}

function buildDayCell(
  dateKey: string,
  todayKey: string,
  activeMonth: number,
  activeYear: number,
): CalendarDayCell {
  const utcDate = parseUtcDateKey(dateKey);
  const mondayIdx = getMondayIndex(utcDate);
  const monthIdx = utcDate.getUTCMonth();
  const year = utcDate.getUTCFullYear();
  const dayNum = utcDate.getUTCDate();

  const weekdayShort = WEEKDAY_SHORT_LABELS[mondayIdx] ?? 'Lun';
  const weekdayLong = WEEKDAY_LONG_FR[mondayIdx] ?? 'lundi';
  const monthShort = MONTH_SHORT_FR[monthIdx] ?? '';
  const monthLong = MONTH_LONG_FR[monthIdx] ?? '';

  return {
    dateKey,
    dayNumber: pad2(dayNum),
    weekdayShort,
    monthShort,
    fullLabel: `${weekdayLong} ${dayNum} ${monthLong} ${year}`,
    isCurrentMonth: monthIdx === activeMonth && year === activeYear,
    isToday: dateKey === todayKey,
  };
}

function capitalize(text: string): string {
  return text.length > 0 ? `${text.charAt(0).toUpperCase()}${text.slice(1)}` : text;
}

export function getWeekGrid(anchorDateKey: string, todayDateKey: string): CalendarGridRange {
  const anchor = parseUtcDateKey(anchorDateKey);
  const offsetFromMonday = getMondayIndex(anchor);
  const mondayKey = addDaysToDateKey(anchorDateKey, -offsetFromMonday);
  const sundayKey = addDaysToDateKey(mondayKey, 6);

  const mondayDate = parseUtcDateKey(mondayKey);
  const sundayDate = parseUtcDateKey(sundayKey);

  const days: CalendarDayCell[] = [];
  for (let idx = 0; idx < 7; idx += 1) {
    const dayKey = addDaysToDateKey(mondayKey, idx);
    days.push(buildDayCell(dayKey, todayDateKey, anchor.getUTCMonth(), anchor.getUTCFullYear()));
  }

  const startDay = mondayDate.getUTCDate();
  const endDay = sundayDate.getUTCDate();
  const startMonth = MONTH_SHORT_FR[mondayDate.getUTCMonth()] ?? '';
  const endMonth = MONTH_LONG_FR[sundayDate.getUTCMonth()] ?? '';
  const endYear = sundayDate.getUTCFullYear();

  const periodLabel =
    mondayDate.getUTCMonth() === sundayDate.getUTCMonth()
      ? `${startDay} – ${endDay} ${endMonth} ${endYear}`
      : `${startDay} ${startMonth} – ${endDay} ${endMonth} ${endYear}`;

  return {
    anchorDateKey,
    startDateKey: mondayKey,
    endDateKey: sundayKey,
    fromIso: `${mondayKey}T00:00:00.000Z`,
    toIso: `${sundayKey}T23:59:59.999Z`,
    periodLabel,
    days,
  };
}

export function getMonthGrid(anchorDateKey: string, todayDateKey: string): CalendarGridRange {
  const anchor = parseUtcDateKey(anchorDateKey);
  const year = anchor.getUTCFullYear();
  const month = anchor.getUTCMonth();

  const firstOfMonth = new Date(Date.UTC(year, month, 1));
  const lastOfMonth = new Date(Date.UTC(year, month + 1, 0));

  const startOffset = getMondayIndex(firstOfMonth);
  const endOffset = 6 - getMondayIndex(lastOfMonth);

  const startDateKey = addDaysToDateKey(toUtcDateKey(firstOfMonth), -startOffset);
  const endDateKey = addDaysToDateKey(toUtcDateKey(lastOfMonth), endOffset);

  const days: CalendarDayCell[] = [];
  let cursor = startDateKey;
  while (cursor <= endDateKey && days.length < 42) {
    days.push(buildDayCell(cursor, todayDateKey, month, year));
    cursor = addDaysToDateKey(cursor, 1);
  }

  const monthLabel = MONTH_LONG_FR[month] ?? '';

  return {
    anchorDateKey,
    startDateKey,
    endDateKey,
    fromIso: `${startDateKey}T00:00:00.000Z`,
    toIso: `${endDateKey}T23:59:59.999Z`,
    periodLabel: `${capitalize(monthLabel)} ${year}`,
    days,
  };
}

export function getLocalWeekGrid(anchorDateKey: string, todayDateKey: string): CalendarGridRange {
  const utcGrid = getWeekGrid(anchorDateKey, todayDateKey);
  return {
    ...utcGrid,
    fromIso: localDayStartToUtcIso(utcGrid.startDateKey),
    toIso: localDayEndToUtcIso(utcGrid.endDateKey),
  };
}

export function getLocalMonthGrid(anchorDateKey: string, todayDateKey: string): CalendarGridRange {
  const utcGrid = getMonthGrid(anchorDateKey, todayDateKey);
  return {
    ...utcGrid,
    fromIso: localDayStartToUtcIso(utcGrid.startDateKey),
    toIso: localDayEndToUtcIso(utcGrid.endDateKey),
  };
}

export function groupSlotsByDateKey(
  slots: readonly PublicationSlot[],
): Record<string, PublicationSlot[]> {
  const grouped: Record<string, PublicationSlot[]> = {};
  for (const slot of slots) {
    const dateKey = slot.scheduledAt.slice(0, 10);
    const list = grouped[dateKey] ?? [];
    list.push(slot);
    grouped[dateKey] = list;
  }
  return grouped;
}

export function groupSlotsByLocalDateKey(
  slots: readonly PublicationSlot[],
): Record<string, PublicationSlot[]> {
  const grouped: Record<string, PublicationSlot[]> = {};
  for (const slot of slots) {
    const parsed = new Date(slot.scheduledAt);
    const dateKey = Number.isNaN(parsed.getTime())
      ? slot.scheduledAt.slice(0, 10)
      : toLocalDateKey(parsed);
    const list = grouped[dateKey] ?? [];
    list.push(slot);
    grouped[dateKey] = list;
  }
  return grouped;
}

export function formatUtcTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '--:--';
  }
  return `${pad2(parsed.getUTCHours())}:${pad2(parsed.getUTCMinutes())}`;
}

export function formatLocalTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '--:--';
  }
  return `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
}

export function formatUtcShortDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const day = pad2(parsed.getUTCDate());
  const month = MONTH_SHORT_FR[parsed.getUTCMonth()] ?? '';
  const time = `${pad2(parsed.getUTCHours())}:${pad2(parsed.getUTCMinutes())}`;
  return `${day} ${month} ${time}`;
}

export function formatLocalShortDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '—';
  }
  const day = pad2(parsed.getDate());
  const month = MONTH_SHORT_FR[parsed.getMonth()] ?? '';
  const time = `${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
  return `${day} ${month} ${time}`;
}

export function isoToDatetimeLocalInput(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}T${pad2(parsed.getHours())}:${pad2(parsed.getMinutes())}`;
}

export function dateKeyToDatetimeLocalInput(dateKey: string, hour = 18, minute = 0): string {
  return `${dateKey}T${pad2(hour)}:${pad2(minute)}`;
}

export function datetimeLocalInputToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}
