import { z } from 'zod';
import type { ContentItemSummary } from './editorial';

export const SHOOT_SESSION_STATUSES = ['PLANNED', 'DONE', 'CANCELLED'] as const;
export type ShootSessionStatus = (typeof SHOOT_SESSION_STATUSES)[number];

export const SHOT_TYPES = [
  'A_ROLL',
  'B_ROLL',
  'SLOW_MO',
  'POV',
  'DRONE_WIDE',
  'AUDIO',
] as const;
export type ShotType = (typeof SHOT_TYPES)[number];

export const SHOT_STATUSES = ['TODO', 'SHOT', 'RETAKE'] as const;
export type ShotStatus = (typeof SHOT_STATUSES)[number];

export interface ShotCounts {
  total: number;
  todo: number;
  shot: number;
  retake: number;
}

export interface GearCheckCounts {
  total: number;
  checked: number;
}

export interface ShootSession {
  id: string;
  title: string;
  scheduledAt: string;
  location: string | null;
  weatherNotes: string | null;
  status: ShootSessionStatus;
  createdById: string;
  shotCounts: ShotCounts;
  gearCheckCounts: GearCheckCounts;
  createdAt: string;
  updatedAt: string;
}

export interface ShotItem {
  id: string;
  shootSessionId: string;
  contentItemId: string | null;
  contentItem: ContentItemSummary | null;
  description: string;
  shotType: ShotType;
  durationSeconds: number | null;
  status: ShotStatus;
  storageRef: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShootGearCheck {
  id: string;
  shootSessionId: string;
  label: string;
  gearItemId: string | null;
  isChecked: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface ShootSessionDetail extends ShootSession {
  shots: ShotItem[];
  gearChecks: ShootGearCheck[];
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

function emptyOrNullDuration(value: unknown): unknown {
  if (value === '' || value === null) {
    return null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed.length === 0) {
      return null;
    }
    const parsed = Number(trimmed);
    return Number.isNaN(parsed) ? value : parsed;
  }
  return value;
}

const isoUtcDatetimeSchema = z
  .string({ required_error: 'La date ISO 8601 est requise' })
  .datetime({ offset: true, message: 'Format de date ISO 8601 invalide' })
  .transform((value) => new Date(value).toISOString());

export const shootSessionListQuerySchema = z.object({
  status: z.preprocess(emptyStringToUndefined, z.enum(SHOOT_SESSION_STATUSES).optional()),
  page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).max(100).default(50)),
});

export type ShootSessionListQuery = z.infer<typeof shootSessionListQuerySchema>;

export const createShotItemSchema = z.object({
  contentItemId: z.preprocess(
    emptyStringToNull,
    z.string().uuid('Identifiant de vidéo invalide').nullable().optional(),
  ),
  description: z
    .string({ required_error: 'La description du plan est requise' })
    .trim()
    .min(1, 'La description du plan est requise')
    .max(300, 'La description ne doit pas dépasser 300 caractères'),
  shotType: z.enum(SHOT_TYPES).default('B_ROLL'),
  durationSeconds: z.preprocess(
    emptyOrNullDuration,
    z
      .number()
      .int('La durée doit être un entier')
      .min(1, 'La durée minimale est de 1 seconde')
      .max(3600, 'La durée maximale est de 3600 secondes')
      .nullable()
      .optional(),
  ),
  status: z.enum(SHOT_STATUSES).default('TODO'),
  storageRef: z.preprocess(
    emptyStringToNull,
    z.string().max(200, 'La référence rush ne doit pas dépasser 200 caractères').nullable().optional(),
  ),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export type CreateShotItemInput = z.infer<typeof createShotItemSchema>;

export const updateShotItemSchema = z
  .object({
    contentItemId: z.preprocess(
      emptyStringToNull,
      z.string().uuid('Identifiant de vidéo invalide').nullable().optional(),
    ),
    description: z
      .string()
      .trim()
      .min(1, 'La description du plan est requise')
      .max(300, 'La description ne doit pas dépasser 300 caractères')
      .optional(),
    shotType: z.enum(SHOT_TYPES).optional(),
    durationSeconds: z.preprocess(
      emptyOrNullDuration,
      z
        .number()
        .int('La durée doit être un entier')
        .min(1, 'La durée minimale est de 1 seconde')
        .max(3600, 'La durée maximale est de 3600 secondes')
        .nullable()
        .optional(),
    ),
    status: z.enum(SHOT_STATUSES).optional(),
    storageRef: z.preprocess(
      emptyStringToNull,
      z
        .string()
        .max(200, 'La référence rush ne doit pas dépasser 200 caractères')
        .nullable()
        .optional(),
    ),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Au moins un champ doit être fourni pour la mise à jour',
  });

export type UpdateShotItemInput = z.infer<typeof updateShotItemSchema>;

export const createShootGearCheckSchema = z.object({
  label: z
    .string({ required_error: 'Le libellé matériel est requis' })
    .trim()
    .min(1, 'Le libellé matériel est requis')
    .max(120, 'Le libellé ne doit pas dépasser 120 caractères'),
  gearItemId: z.preprocess(
    emptyStringToNull,
    z.string().uuid('Identifiant matériel invalide').nullable().optional(),
  ),
  isChecked: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});

export type CreateShootGearCheckInput = z.infer<typeof createShootGearCheckSchema>;

export const updateShootGearCheckSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, 'Le libellé matériel est requis')
      .max(120, 'Le libellé ne doit pas dépasser 120 caractères')
      .optional(),
    gearItemId: z.preprocess(
      emptyStringToNull,
      z.string().uuid('Identifiant matériel invalide').nullable().optional(),
    ),
    isChecked: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Au moins un champ doit être fourni pour la mise à jour',
  });

export type UpdateShootGearCheckInput = z.infer<typeof updateShootGearCheckSchema>;

export const createShootSessionSchema = z.object({
  title: z
    .string({ required_error: 'Le titre de la séance est requis' })
    .trim()
    .min(1, 'Le titre de la séance est requis')
    .max(160, 'Le titre ne doit pas dépasser 160 caractères'),
  scheduledAt: isoUtcDatetimeSchema,
  location: z.preprocess(
    emptyStringToNull,
    z.string().max(160, 'Le lieu ne doit pas dépasser 160 caractères').nullable().optional(),
  ),
  weatherNotes: z.preprocess(
    emptyStringToNull,
    z.string().max(500, 'Les notes météo ne doivent pas dépasser 500 caractères').nullable().optional(),
  ),
  status: z.enum(SHOOT_SESSION_STATUSES).default('PLANNED'),
  shots: z.array(createShotItemSchema).max(50, 'Maximum 50 plans par séance').optional(),
  gearChecks: z
    .array(createShootGearCheckSchema)
    .max(50, 'Maximum 50 éléments matériel par séance')
    .optional(),
});

export type CreateShootSessionInput = z.infer<typeof createShootSessionSchema>;

export const updateShootSessionSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Le titre de la séance est requis')
      .max(160, 'Le titre ne doit pas dépasser 160 caractères')
      .optional(),
    scheduledAt: isoUtcDatetimeSchema.optional(),
    location: z.preprocess(
      emptyStringToNull,
      z.string().max(160, 'Le lieu ne doit pas dépasser 160 caractères').nullable().optional(),
    ),
    weatherNotes: z.preprocess(
      emptyStringToNull,
      z
        .string()
        .max(500, 'Les notes météo ne doivent pas dépasser 500 caractères')
        .nullable()
        .optional(),
    ),
    status: z.enum(SHOOT_SESSION_STATUSES).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Au moins un champ doit être fourni pour la mise à jour',
  });

export type UpdateShootSessionInput = z.infer<typeof updateShootSessionSchema>;
