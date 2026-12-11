import { z } from 'zod';
import type { ContentItemSummary } from './editorial';

export const PUBLICATION_PLATFORMS = [
  'INSTAGRAM_REEL',
  'INSTAGRAM_POST',
  'TIKTOK',
  'YOUTUBE_SHORT',
  'YOUTUBE_LONG',
] as const;
export type PublicationPlatform = (typeof PUBLICATION_PLATFORMS)[number];

export const PLATFORM_GROUPS = ['INSTAGRAM', 'TIKTOK', 'YOUTUBE'] as const;
export type PlatformGroup = (typeof PLATFORM_GROUPS)[number];

export const PUBLICATION_SLOT_STATUSES = ['PLANNED', 'PUBLISHED', 'SKIPPED'] as const;
export type PublicationSlotStatus = (typeof PUBLICATION_SLOT_STATUSES)[number];

export interface PublicationSlot {
  id: string;
  contentItemId: string;
  contentItem: ContentItemSummary;
  platform: PublicationPlatform;
  scheduledAt: string;
  status: PublicationSlotStatus;
  caption: string | null;
  publishedUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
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

const isoUtcDatetimeSchema = z
  .string({ required_error: 'La date ISO 8601 est requise' })
  .datetime({ offset: true, message: 'Format de date ISO 8601 invalide' })
  .transform((value) => new Date(value).toISOString());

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

export const publicationSlotListQuerySchema = z
  .object({
    from: z.preprocess(emptyStringToUndefined, isoUtcDatetimeSchema.optional()),
    to: z.preprocess(emptyStringToUndefined, isoUtcDatetimeSchema.optional()),
    platform: z.preprocess(emptyStringToUndefined, z.enum(PUBLICATION_PLATFORMS).optional()),
    platformGroup: z.preprocess(emptyStringToUndefined, z.enum(PLATFORM_GROUPS).optional()),
    status: z.preprocess(emptyStringToUndefined, z.enum(PUBLICATION_SLOT_STATUSES).optional()),
    contentItemId: z.preprocess(
      emptyStringToUndefined,
      z.string().uuid('Identifiant de vidéo invalide').optional(),
    ),
    page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
    limit: z.preprocess(
      emptyStringToUndefined,
      z.coerce.number().int().min(1).max(200).default(100),
    ),
  })
  .refine((data) => !(data.from && data.to && data.from > data.to), {
    message: 'La date de fin doit être postérieure à la date de début',
    path: ['to'],
  });

export type PublicationSlotListQuery = z.infer<typeof publicationSlotListQuerySchema>;

export const createPublicationSlotSchema = z.object({
  contentItemId: z
    .string({ required_error: 'La vidéo liée est requise' })
    .uuid('Identifiant de vidéo invalide'),
  platform: z.enum(PUBLICATION_PLATFORMS, { required_error: 'La plateforme est requise' }),
  scheduledAt: isoUtcDatetimeSchema,
  status: z.enum(PUBLICATION_SLOT_STATUSES).default('PLANNED'),
  caption: z.preprocess(
    emptyStringToNull,
    z.string().max(2200, 'La légende ne doit pas dépasser 2200 caractères').nullable().optional(),
  ),
  publishedUrl: z.preprocess(emptyStringToNull, httpUrlSchema.nullable().optional()),
  publishedAt: z.preprocess(emptyStringToNull, isoUtcDatetimeSchema.nullable().optional()),
});

export type CreatePublicationSlotInput = z.infer<typeof createPublicationSlotSchema>;

export const updatePublicationSlotSchema = z
  .object({
    contentItemId: z.string().uuid('Identifiant de vidéo invalide').optional(),
    platform: z.enum(PUBLICATION_PLATFORMS).optional(),
    scheduledAt: isoUtcDatetimeSchema.optional(),
    status: z.enum(PUBLICATION_SLOT_STATUSES).optional(),
    caption: z.preprocess(
      emptyStringToNull,
      z.string().max(2200, 'La légende ne doit pas dépasser 2200 caractères').nullable().optional(),
    ),
    publishedUrl: z.preprocess(emptyStringToNull, httpUrlSchema.nullable().optional()),
    publishedAt: z.preprocess(emptyStringToNull, isoUtcDatetimeSchema.nullable().optional()),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Au moins un champ doit être fourni pour la mise à jour',
  });

export type UpdatePublicationSlotInput = z.infer<typeof updatePublicationSlotSchema>;
