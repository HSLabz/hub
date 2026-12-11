import {
  SHOOT_SESSION_STATUSES,
  SHOT_STATUSES,
  SHOT_TYPES,
  type GearCheckCounts,
  type ShootGearCheck,
  type ShootSessionStatus,
  type ShotCounts,
  type ShotItem,
  type ShotStatus,
  type ShotType,
} from '#shared/types/rushes';
import type { BadgeVariant } from '~/components/ui/AppBadge.vue';

export interface ShootSessionStatusMeta {
  value: ShootSessionStatus;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface ShotTypeMeta {
  value: ShotType;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface ShotStatusMeta {
  value: ShotStatus;
  label: string;
  badgeVariant: BadgeVariant;
  buttonClass: string;
  activeButtonClass: string;
}

export const SHOOT_SESSION_STATUS_META: Record<ShootSessionStatus, ShootSessionStatusMeta> = {
  PLANNED: {
    value: 'PLANNED',
    label: 'Planifiée',
    badgeVariant: 'primary',
  },
  DONE: {
    value: 'DONE',
    label: 'Terminée',
    badgeVariant: 'success',
  },
  CANCELLED: {
    value: 'CANCELLED',
    label: 'Annulée',
    badgeVariant: 'error',
  },
};

export const SHOOT_SESSION_STATUS_OPTIONS: readonly ShootSessionStatusMeta[] =
  SHOOT_SESSION_STATUSES.map((status) => SHOOT_SESSION_STATUS_META[status]);

export const SHOT_TYPE_META: Record<ShotType, ShotTypeMeta> = {
  A_ROLL: {
    value: 'A_ROLL',
    label: 'A-Roll',
    badgeVariant: 'default',
  },
  B_ROLL: {
    value: 'B_ROLL',
    label: 'B-Roll',
    badgeVariant: 'default',
  },
  SLOW_MO: {
    value: 'SLOW_MO',
    label: 'Slow-Mo',
    badgeVariant: 'default',
  },
  POV: {
    value: 'POV',
    label: 'POV',
    badgeVariant: 'default',
  },
  DRONE_WIDE: {
    value: 'DRONE_WIDE',
    label: 'Drone / Large',
    badgeVariant: 'default',
  },
  AUDIO: {
    value: 'AUDIO',
    label: 'Audio',
    badgeVariant: 'default',
  },
};

export const SHOT_TYPE_OPTIONS: readonly ShotTypeMeta[] = SHOT_TYPES.map(
  (shotType) => SHOT_TYPE_META[shotType],
);

export const SHOT_STATUS_META: Record<ShotStatus, ShotStatusMeta> = {
  TODO: {
    value: 'TODO',
    label: 'À faire',
    badgeVariant: 'default',
    buttonClass: 'border-border bg-surface-elevated text-text-muted hover:text-text-primary',
    activeButtonClass: 'border-text-primary/60 bg-surface-elevated text-text-primary ring-1 ring-text-primary/30',
  },
  SHOT: {
    value: 'SHOT',
    label: 'Tourné',
    badgeVariant: 'success',
    buttonClass: 'border-border bg-surface-elevated text-text-muted hover:border-success/50 hover:text-success',
    activeButtonClass: 'border-success bg-success/20 text-success ring-1 ring-success/40',
  },
  RETAKE: {
    value: 'RETAKE',
    label: 'À refaire',
    badgeVariant: 'warning',
    buttonClass: 'border-border bg-surface-elevated text-text-muted hover:border-warning/50 hover:text-warning',
    activeButtonClass: 'border-warning bg-warning/20 text-warning ring-1 ring-warning/40',
  },
};

export const SHOT_STATUS_OPTIONS: readonly ShotStatusMeta[] = SHOT_STATUSES.map(
  (status) => SHOT_STATUS_META[status],
);

export function getShootSessionStatusMeta(status: ShootSessionStatus): ShootSessionStatusMeta {
  return SHOOT_SESSION_STATUS_META[status];
}

export function getShotTypeMeta(shotType: ShotType): ShotTypeMeta {
  return SHOT_TYPE_META[shotType];
}

export function getShotStatusMeta(status: ShotStatus): ShotStatusMeta {
  return SHOT_STATUS_META[status];
}

export function computeShotCounts(shots: readonly ShotItem[]): ShotCounts {
  let todo = 0;
  let shot = 0;
  let retake = 0;

  for (const item of shots) {
    if (item.status === 'TODO') {
      todo += 1;
    } else if (item.status === 'SHOT') {
      shot += 1;
    } else if (item.status === 'RETAKE') {
      retake += 1;
    }
  }

  return {
    total: shots.length,
    todo,
    shot,
    retake,
  };
}

export function computeGearCheckCounts(checks: readonly ShootGearCheck[]): GearCheckCounts {
  let checked = 0;
  for (const check of checks) {
    if (check.isChecked) {
      checked += 1;
    }
  }

  return {
    total: checks.length,
    checked,
  };
}

export function computePercentage(completed: number, total: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((completed / total) * 100));
}

export function formatDurationSeconds(seconds: number | null): string {
  if (seconds === null || seconds <= 0) {
    return '—';
  }
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${String(rem).padStart(2, '0')}s`;
}

export function filterShotsForField(
  shots: readonly ShotItem[],
  onlyPending: boolean,
): ShotItem[] {
  if (!onlyPending) {
    return [...shots];
  }
  return shots.filter((shot) => shot.status !== 'SHOT');
}
