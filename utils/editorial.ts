import { z } from 'zod';
import {
  CONTENT_FORMATS,
  CONTENT_PILLARS,
  CONTENT_PRIORITIES,
  CONTENT_STATUSES,
  type ContentFormat,
  type ContentItem,
  type ContentPillar,
  type ContentPriority,
  type ContentStatus,
} from '#shared/types/editorial';
import type { BadgeVariant } from '~/components/ui/AppBadge.vue';

export interface ContentStatusMeta {
  value: ContentStatus;
  label: string;
  shortLabel: string;
  description: string;
  badgeVariant: BadgeVariant;
  dotClass: string;
}

export interface ContentPillarMeta {
  value: ContentPillar;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface ContentFormatMeta {
  value: ContentFormat;
  label: string;
  shortLabel: string;
  badgeVariant: BadgeVariant;
}

export interface ContentPriorityMeta {
  value: ContentPriority;
  label: string;
  badgeVariant: BadgeVariant;
}

export const CONTENT_STATUS_META: Record<ContentStatus, ContentStatusMeta> = {
  IDEA: {
    value: 'IDEA',
    label: 'Idée',
    shortLabel: 'Idée',
    description: 'Concepts bruts & inspirations',
    badgeVariant: 'default',
    dotClass: 'bg-text-muted',
  },
  SCRIPT: {
    value: 'SCRIPT',
    label: 'Script',
    shortLabel: 'Script',
    description: 'Hook, angles et déroulé',
    badgeVariant: 'default',
    dotClass: 'bg-text-muted',
  },
  TO_SHOOT: {
    value: 'TO_SHOOT',
    label: 'À tourner',
    shortLabel: 'À tourner',
    description: 'Prêt pour séance piste ou studio',
    badgeVariant: 'warning',
    dotClass: 'bg-warning',
  },
  EDITING: {
    value: 'EDITING',
    label: 'Montage',
    shortLabel: 'Montage',
    description: 'Rushs en cours de découpe',
    badgeVariant: 'default',
    dotClass: 'bg-text-muted',
  },
  READY: {
    value: 'READY',
    label: 'Prêt',
    shortLabel: 'Prêt',
    description: 'Export validé, prêt à poster',
    badgeVariant: 'primary',
    dotClass: 'bg-primary',
  },
  PUBLISHED: {
    value: 'PUBLISHED',
    label: 'Publié',
    shortLabel: 'Publié',
    description: 'En ligne sur les réseaux',
    badgeVariant: 'success',
    dotClass: 'bg-success',
  },
};

export const CONTENT_STATUS_OPTIONS: readonly ContentStatusMeta[] = CONTENT_STATUSES.map(
  (status) => CONTENT_STATUS_META[status],
);

export const CONTENT_PILLAR_META: Record<ContentPillar, ContentPillarMeta> = {
  ATHLETICS: {
    value: 'ATHLETICS',
    label: 'Athlé',
    badgeVariant: 'default',
  },
  TRAINING: {
    value: 'TRAINING',
    label: 'Entraînement',
    badgeVariant: 'default',
  },
  CHALLENGE: {
    value: 'CHALLENGE',
    label: 'Défi',
    badgeVariant: 'default',
  },
  VLOG: {
    value: 'VLOG',
    label: 'Vlog',
    badgeVariant: 'default',
  },
  GEAR_REVIEW: {
    value: 'GEAR_REVIEW',
    label: 'Matos',
    badgeVariant: 'default',
  },
  OTHER: {
    value: 'OTHER',
    label: 'Autre',
    badgeVariant: 'default',
  },
};

export const CONTENT_PILLAR_OPTIONS: readonly ContentPillarMeta[] = CONTENT_PILLARS.map(
  (pillar) => CONTENT_PILLAR_META[pillar],
);

export const CONTENT_FORMAT_META: Record<ContentFormat, ContentFormatMeta> = {
  SHORT: {
    value: 'SHORT',
    label: 'Short (9:16)',
    shortLabel: 'Short',
    badgeVariant: 'default',
  },
  LONG: {
    value: 'LONG',
    label: 'Long (16:9)',
    shortLabel: 'Long',
    badgeVariant: 'default',
  },
};

export const CONTENT_FORMAT_OPTIONS: readonly ContentFormatMeta[] = CONTENT_FORMATS.map(
  (format) => CONTENT_FORMAT_META[format],
);

export const CONTENT_PRIORITY_META: Record<ContentPriority, ContentPriorityMeta> = {
  LOW: {
    value: 'LOW',
    label: 'Basse',
    badgeVariant: 'default',
  },
  MEDIUM: {
    value: 'MEDIUM',
    label: 'Moyenne',
    badgeVariant: 'default',
  },
  HIGH: {
    value: 'HIGH',
    label: 'Haute',
    badgeVariant: 'primary',
  },
};

export const CONTENT_PRIORITY_OPTIONS: readonly ContentPriorityMeta[] = CONTENT_PRIORITIES.map(
  (priority) => CONTENT_PRIORITY_META[priority],
);

export function getContentStatusMeta(status: ContentStatus): ContentStatusMeta {
  return CONTENT_STATUS_META[status];
}

export function getContentPillarMeta(pillar: ContentPillar): ContentPillarMeta {
  return CONTENT_PILLAR_META[pillar];
}

export function getContentFormatMeta(format: ContentFormat): ContentFormatMeta {
  return CONTENT_FORMAT_META[format];
}

export function getContentPriorityMeta(priority: ContentPriority): ContentPriorityMeta {
  return CONTENT_PRIORITY_META[priority];
}

export function groupContentItemsByStatus(
  items: readonly ContentItem[],
): Record<ContentStatus, ContentItem[]> {
  const grouped: Record<ContentStatus, ContentItem[]> = {
    IDEA: [],
    SCRIPT: [],
    TO_SHOOT: [],
    EDITING: [],
    READY: [],
    PUBLISHED: [],
  };

  for (const item of items) {
    grouped[item.status].push(item);
  }

  return grouped;
}

export function getAdjacentContentStatuses(status: ContentStatus): {
  prev: ContentStatus | null;
  next: ContentStatus | null;
} {
  const index = CONTENT_STATUSES.indexOf(status);
  if (index === -1) {
    return { prev: null, next: null };
  }

  return {
    prev: index > 0 ? (CONTENT_STATUSES[index - 1] ?? null) : null,
    next: index < CONTENT_STATUSES.length - 1 ? (CONTENT_STATUSES[index + 1] ?? null) : null,
  };
}

export function extractZodFieldErrors(error: z.ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const firstSegment = issue.path[0];
    if (typeof firstSegment === 'string' && !(firstSegment in result)) {
      result[firstSegment] = issue.message;
    }
  }
  return result;
}
