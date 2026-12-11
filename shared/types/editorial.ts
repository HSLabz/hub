import { z } from 'zod';
import type { UserSummary } from './auth';
import { METRIC_PLATFORMS, type MetricPlatform } from './goals';

export const CONTENT_PILLARS = [
  'ATHLETICS',
  'TRAINING',
  'CHALLENGE',
  'VLOG',
  'GEAR_REVIEW',
  'OTHER',
] as const;
export type ContentPillar = (typeof CONTENT_PILLARS)[number];

export const CONTENT_FORMATS = ['SHORT', 'LONG'] as const;
export type ContentFormat = (typeof CONTENT_FORMATS)[number];

export const CONTENT_STATUSES = [
  'IDEA',
  'SCRIPT',
  'TO_SHOOT',
  'EDITING',
  'READY',
  'PUBLISHED',
] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const CONTENT_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH'] as const;
export type ContentPriority = (typeof CONTENT_PRIORITIES)[number];

export interface ContentItemSummary {
  id: string;
  title: string;
  pillar: ContentPillar;
  format: ContentFormat;
  status: ContentStatus;
  assignee: UserSummary | null;
}

export interface ContentLinkedSlot {
  id: string;
  platform: 'INSTAGRAM_REEL' | 'INSTAGRAM_POST' | 'TIKTOK' | 'YOUTUBE_SHORT' | 'YOUTUBE_LONG';
  scheduledAt: string;
  status: 'PLANNED' | 'PUBLISHED' | 'SKIPPED';
  publishedUrl: string | null;
  publishedAt: string | null;
}

export interface ContentLinkedShot {
  id: string;
  shootSessionId: string;
  shootSessionTitle: string;
  shootSessionScheduledAt: string;
  shootSessionStatus: 'PLANNED' | 'DONE' | 'CANCELLED';
  description: string;
  shotType: 'A_ROLL' | 'B_ROLL' | 'SLOW_MO' | 'POV' | 'DRONE_WIDE' | 'AUDIO';
  status: 'TODO' | 'SHOT' | 'RETAKE';
}

export interface ContentItem {
  id: string;
  title: string;
  pillar: ContentPillar;
  format: ContentFormat;
  status: ContentStatus;
  priority: ContentPriority;
  targetPlatforms: MetricPlatform[];
  hook: string | null;
  scriptNotes: string | null;
  rushLink: string | null;
  assigneeId: string | null;
  assignee: UserSummary | null;
  createdById: string;
  createdBy: UserSummary | null;
  slotsCount: number;
  shotsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContentItemDetail extends ContentItem {
  publicationSlots: ContentLinkedSlot[];
  linkedShots: ContentLinkedShot[];
}

function emptyStringToUndefined(value: unknown): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length === 0 ? undefined : trimmed;
  }
  return value;
}

function emptyStringToNull(value: unknown): unknown {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  }
  return value;
}

const httpUrlSchema = z
  .string()
  .max(500, "L'URL ne doit pas dépasser 500 caractères")
  .url("Format d'URL invalide")
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: "L'URL doit commencer par http:// ou https://" },
  );

export const contentItemListQuerySchema = z.object({
  status: z.preprocess(emptyStringToUndefined, z.enum(CONTENT_STATUSES).optional()),
  pillar: z.preprocess(emptyStringToUndefined, z.enum(CONTENT_PILLARS).optional()),
  format: z.preprocess(emptyStringToUndefined, z.enum(CONTENT_FORMATS).optional()),
  assigneeId: z.preprocess(
    emptyStringToUndefined,
    z
      .union([z.string().uuid("Identifiant d'assigné invalide"), z.literal('unassigned')])
      .optional(),
  ),
  search: z.preprocess(
    emptyStringToUndefined,
    z.string().max(120, 'La recherche ne doit pas dépasser 120 caractères').optional(),
  ),
  page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).max(100).default(50)),
});

export type ContentItemListQuery = z.infer<typeof contentItemListQuerySchema>;

export const createContentItemSchema = z.object({
  title: z
    .string({ required_error: 'Le titre de la vidéo est requis' })
    .trim()
    .min(1, 'Le titre de la vidéo est requis')
    .max(160, 'Le titre ne doit pas dépasser 160 caractères'),
  pillar: z.enum(CONTENT_PILLARS).default('ATHLETICS'),
  format: z.enum(CONTENT_FORMATS).default('SHORT'),
  status: z.enum(CONTENT_STATUSES).default('IDEA'),
  priority: z.enum(CONTENT_PRIORITIES).default('MEDIUM'),
  targetPlatforms: z
    .array(z.enum(METRIC_PLATFORMS))
    .max(METRIC_PLATFORMS.length)
    .transform((items) => Array.from(new Set(items)))
    .default([]),
  hook: z.preprocess(
    emptyStringToNull,
    z.string().max(280, "L'accroche ne doit pas dépasser 280 caractères").nullable().optional(),
  ),
  scriptNotes: z.preprocess(
    emptyStringToNull,
    z
      .string()
      .max(10000, 'Les notes de script ne doivent pas dépasser 10000 caractères')
      .nullable()
      .optional(),
  ),
  rushLink: z.preprocess(emptyStringToNull, httpUrlSchema.nullable().optional()),
  assigneeId: z.preprocess(
    emptyStringToNull,
    z.string().uuid("Identifiant d'assigné invalide").nullable().optional(),
  ),
});

export type CreateContentItemInput = z.infer<typeof createContentItemSchema>;

export const updateContentItemSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Le titre de la vidéo est requis')
      .max(160, 'Le titre ne doit pas dépasser 160 caractères')
      .optional(),
    pillar: z.enum(CONTENT_PILLARS).optional(),
    format: z.enum(CONTENT_FORMATS).optional(),
    status: z.enum(CONTENT_STATUSES).optional(),
    priority: z.enum(CONTENT_PRIORITIES).optional(),
    targetPlatforms: z
      .array(z.enum(METRIC_PLATFORMS))
      .max(METRIC_PLATFORMS.length)
      .transform((items) => Array.from(new Set(items)))
      .optional(),
    hook: z.preprocess(
      emptyStringToNull,
      z.string().max(280, "L'accroche ne doit pas dépasser 280 caractères").nullable().optional(),
    ),
    scriptNotes: z.preprocess(
      emptyStringToNull,
      z
        .string()
        .max(10000, 'Les notes de script ne doivent pas dépasser 10000 caractères')
        .nullable()
        .optional(),
    ),
    rushLink: z.preprocess(emptyStringToNull, httpUrlSchema.nullable().optional()),
    assigneeId: z.preprocess(
      emptyStringToNull,
      z.string().uuid("Identifiant d'assigné invalide").nullable().optional(),
    ),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Au moins un champ doit être fourni pour la mise à jour',
  });

export type UpdateContentItemInput = z.infer<typeof updateContentItemSchema>;
