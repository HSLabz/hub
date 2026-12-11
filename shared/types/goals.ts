import { z } from 'zod';
import type { UserSummary } from './auth';

export const GOAL_PLATFORMS = ['GLOBAL', 'INSTAGRAM', 'TIKTOK', 'YOUTUBE'] as const;
export type GoalPlatform = (typeof GOAL_PLATFORMS)[number];

export const GOAL_METRIC_TYPES = [
  'FOLLOWERS',
  'POSTS_PER_WEEK',
  'VIEWS',
  'MILESTONE',
] as const;
export type GoalMetricType = (typeof GOAL_METRIC_TYPES)[number];

export const GOAL_STATUSES = ['ACTIVE', 'COMPLETED', 'PAUSED'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const GOAL_VALUE_SOURCES = ['MANUAL', 'SNAPSHOTS', 'PUBLICATIONS'] as const;
export type GoalValueSource = (typeof GOAL_VALUE_SOURCES)[number];

export const METRIC_PLATFORMS = ['INSTAGRAM', 'TIKTOK', 'YOUTUBE'] as const;
export type MetricPlatform = (typeof METRIC_PLATFORMS)[number];

export interface Goal {
  id: string;
  title: string;
  platform: GoalPlatform;
  metricType: GoalMetricType;
  targetValue: number;
  currentValue: number;
  effectiveCurrentValue: number;
  progressPercent: number;
  valueSource: GoalValueSource;
  deadline: string | null;
  completedAt: string | null;
  status: GoalStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MetricSnapshot {
  id: string;
  platform: MetricPlatform;
  recordedAt: string;
  followersCount: number;
  monthlyViews: number | null;
  notes: string | null;
  createdById: string;
  createdBy: UserSummary | null;
  createdAt: string;
}

export interface PlatformStatSummary {
  platform: MetricPlatform;
  latest: MetricSnapshot | null;
  previous: MetricSnapshot | null;
  followersDelta: number | null;
  monthlyViewsDelta: number | null;
}

export interface PlatformMetricSummary extends PlatformStatSummary {
  history: MetricSnapshot[];
}

export interface MetricSnapshotsOverview {
  platforms: PlatformMetricSummary[];
  totalFollowers: number;
  totalMonthlyViews: number;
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

export const goalListQuerySchema = z.object({
  status: z.preprocess(emptyStringToUndefined, z.enum(GOAL_STATUSES).optional()),
  platform: z.preprocess(emptyStringToUndefined, z.enum(GOAL_PLATFORMS).optional()),
  metricType: z.preprocess(emptyStringToUndefined, z.enum(GOAL_METRIC_TYPES).optional()),
  page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).max(100).default(50)),
});

export type GoalListQuery = z.infer<typeof goalListQuerySchema>;

export const createGoalSchema = z.object({
  title: z
    .string({ required_error: "Le titre de l'objectif est requis" })
    .trim()
    .min(1, "Le titre de l'objectif est requis")
    .max(160, 'Le titre ne doit pas dépasser 160 caractères'),
  platform: z.enum(GOAL_PLATFORMS).default('GLOBAL'),
  metricType: z.enum(GOAL_METRIC_TYPES).default('FOLLOWERS'),
  targetValue: z
    .number({
      required_error: "L'objectif cible est requis",
      invalid_type_error: "L'objectif cible doit être un entier",
    })
    .int("L'objectif cible doit être un entier")
    .min(1, "L'objectif cible doit être supérieur ou égal à 1")
    .max(1_000_000_000, "L'objectif cible dépasse le plafond autorisé"),
  currentValue: z
    .number({ invalid_type_error: 'La valeur actuelle doit être un entier' })
    .int('La valeur actuelle doit être un entier')
    .min(0, 'La valeur actuelle doit être positive ou nulle')
    .max(1_000_000_000, 'La valeur actuelle dépasse le plafond autorisé')
    .default(0),
  deadline: z.preprocess(emptyStringToNull, isoUtcDatetimeSchema.nullable().optional()),
  completedAt: z.preprocess(emptyStringToNull, isoUtcDatetimeSchema.nullable().optional()),
  status: z.enum(GOAL_STATUSES).default('ACTIVE'),
});

export type CreateGoalInput = z.infer<typeof createGoalSchema>;

export const updateGoalSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Le titre de l'objectif est requis")
      .max(160, 'Le titre ne doit pas dépasser 160 caractères')
      .optional(),
    platform: z.enum(GOAL_PLATFORMS).optional(),
    metricType: z.enum(GOAL_METRIC_TYPES).optional(),
    targetValue: z
      .number({ invalid_type_error: "L'objectif cible doit être un entier" })
      .int("L'objectif cible doit être un entier")
      .min(1, "L'objectif cible doit être supérieur ou égal à 1")
      .max(1_000_000_000, "L'objectif cible dépasse le plafond autorisé")
      .optional(),
    currentValue: z
      .number({ invalid_type_error: 'La valeur actuelle doit être un entier' })
      .int('La valeur actuelle doit être un entier')
      .min(0, 'La valeur actuelle doit être positive ou nulle')
      .max(1_000_000_000, 'La valeur actuelle dépasse le plafond autorisé')
      .optional(),
    deadline: z.preprocess(emptyStringToNull, isoUtcDatetimeSchema.nullable().optional()),
    completedAt: z.preprocess(emptyStringToNull, isoUtcDatetimeSchema.nullable().optional()),
    status: z.enum(GOAL_STATUSES).optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Au moins un champ doit être fourni pour la mise à jour',
  });

export type UpdateGoalInput = z.infer<typeof updateGoalSchema>;

export const metricSnapshotListQuerySchema = z.object({
  platform: z.preprocess(emptyStringToUndefined, z.enum(METRIC_PLATFORMS).optional()),
  page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).max(200).default(50)),
});

export type MetricSnapshotListQuery = z.infer<typeof metricSnapshotListQuerySchema>;

export const createMetricSnapshotSchema = z.object({
  platform: z.enum(METRIC_PLATFORMS, { required_error: 'La plateforme est requise' }),
  recordedAt: z.preprocess(emptyStringToUndefined, isoUtcDatetimeSchema.optional()),
  followersCount: z
    .number({
      required_error: 'Le nombre d’abonnés est requis',
      invalid_type_error: 'Le nombre d’abonnés doit être un entier',
    })
    .int('Le nombre d’abonnés doit être un entier')
    .min(0, 'Le nombre d’abonnés doit être positif ou nul')
    .max(1_000_000_000, 'Le nombre d’abonnés dépasse le plafond autorisé'),
  monthlyViews: z.preprocess(
    emptyStringToNull,
    z
      .number({ invalid_type_error: 'Les vues mensuelles doivent être un entier' })
      .int('Les vues mensuelles doivent être un entier')
      .min(0, 'Les vues mensuelles doivent être positives ou nulles')
      .max(1_000_000_000, 'Les vues mensuelles dépassent le plafond autorisé')
      .nullable()
      .optional(),
  ),
  notes: z.preprocess(
    emptyStringToNull,
    z.string().max(500, 'Les notes ne doivent pas dépasser 500 caractères').nullable().optional(),
  ),
});

export type CreateMetricSnapshotInput = z.infer<typeof createMetricSnapshotSchema>;
