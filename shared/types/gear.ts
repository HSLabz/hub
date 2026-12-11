import { z } from 'zod';
import type { UserSummary } from './auth';

export const GEAR_CATEGORIES = [
  'CAMERA',
  'AUDIO',
  'TRIPOD',
  'LIGHTING',
  'ACCESSORY',
  'OTHER',
] as const;
export type GearCategory = (typeof GEAR_CATEGORIES)[number];

export const GEAR_STATUSES = ['WISHLIST', 'OWNED', 'SOLD'] as const;
export type GearStatus = (typeof GEAR_STATUSES)[number];

export const GEAR_SHARE_MODES = ['SPLIT_50_50', 'PERSONAL', 'CUSTOM'] as const;
export type GearShareMode = (typeof GEAR_SHARE_MODES)[number];

export interface GearItem {
  id: string;
  name: string;
  category: GearCategory;
  status: GearStatus;
  priceCents: number;
  purchaseUrl: string | null;
  purchasedAt: string | null;
  paidByUserId: string | null;
  paidByUser: UserSummary | null;
  shareMode: GearShareMode;
  payerSharePercent: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GearMemberBalance {
  user: UserSummary;
  paidCents: number;
  shareCents: number;
  netBalanceCents: number;
}

export interface GearSettlement {
  fromUser: UserSummary;
  toUser: UserSummary;
  amountCents: number;
}

export interface GearBudgetSummary {
  ownedTotalCents: number;
  wishlistTotalCents: number;
  soldTotalCents: number;
  ownedCount: number;
  wishlistCount: number;
  soldCount: number;
  memberBalances: GearMemberBalance[];
  settlement: GearSettlement | null;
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

export const gearItemListQuerySchema = z.object({
  status: z.preprocess(emptyStringToUndefined, z.enum(GEAR_STATUSES).optional()),
  category: z.preprocess(emptyStringToUndefined, z.enum(GEAR_CATEGORIES).optional()),
  paidByUserId: z.preprocess(
    emptyStringToUndefined,
    z
      .union([z.string().uuid('Identifiant de payeur invalide'), z.literal('unassigned')])
      .optional(),
  ),
  search: z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(120, 'La recherche ne doit pas dépasser 120 caractères').optional(),
  ),
  page: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyStringToUndefined, z.coerce.number().int().min(1).max(100).default(50)),
});

export type GearItemListQuery = z.infer<typeof gearItemListQuerySchema>;

export const createGearItemSchema = z.object({
  name: z
    .string({ required_error: "Le nom de l'équipement est requis" })
    .trim()
    .min(1, "Le nom de l'équipement est requis")
    .max(160, 'Le nom ne doit pas dépasser 160 caractères'),
  category: z.enum(GEAR_CATEGORIES).default('OTHER'),
  status: z.enum(GEAR_STATUSES).default('WISHLIST'),
  priceCents: z
    .number({ invalid_type_error: 'Le prix doit être un entier en centimes' })
    .int('Le prix doit être un entier en centimes')
    .min(0, 'Le prix doit être positif ou nul')
    .max(100_000_000, 'Le prix dépasse le plafond autorisé')
    .default(0),
  purchaseUrl: z.preprocess(emptyStringToNull, httpUrlSchema.nullable().optional()),
  purchasedAt: z.preprocess(emptyStringToNull, isoUtcDatetimeSchema.nullable().optional()),
  paidByUserId: z.preprocess(
    emptyStringToNull,
    z.string().uuid('Identifiant de payeur invalide').nullable().optional(),
  ),
  shareMode: z.enum(GEAR_SHARE_MODES).default('SPLIT_50_50'),
  payerSharePercent: z
    .number({ invalid_type_error: 'Le pourcentage doit être un entier' })
    .int('Le pourcentage doit être un entier')
    .min(0, 'Minimum 0 %')
    .max(100, 'Maximum 100 %')
    .default(50),
  notes: z.preprocess(
    emptyStringToNull,
    z.string().max(2000, 'Les notes ne doivent pas dépasser 2000 caractères').nullable().optional(),
  ),
});

export type CreateGearItemInput = z.infer<typeof createGearItemSchema>;

export const updateGearItemSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Le nom de l'équipement est requis")
      .max(160, 'Le nom ne doit pas dépasser 160 caractères')
      .optional(),
    category: z.enum(GEAR_CATEGORIES).optional(),
    status: z.enum(GEAR_STATUSES).optional(),
    priceCents: z
      .number({ invalid_type_error: 'Le prix doit être un entier en centimes' })
      .int('Le prix doit être un entier en centimes')
      .min(0, 'Le prix doit être positif ou nul')
      .max(100_000_000, 'Le prix dépasse le plafond autorisé')
      .optional(),
    purchaseUrl: z.preprocess(emptyStringToNull, httpUrlSchema.nullable().optional()),
    purchasedAt: z.preprocess(emptyStringToNull, isoUtcDatetimeSchema.nullable().optional()),
    paidByUserId: z.preprocess(
      emptyStringToNull,
      z.string().uuid('Identifiant de payeur invalide').nullable().optional(),
    ),
    shareMode: z.enum(GEAR_SHARE_MODES).optional(),
    payerSharePercent: z
      .number({ invalid_type_error: 'Le pourcentage doit être un entier' })
      .int('Le pourcentage doit être un entier')
      .min(0, 'Minimum 0 %')
      .max(100, 'Maximum 100 %')
      .optional(),
    notes: z.preprocess(
      emptyStringToNull,
      z
        .string()
        .max(2000, 'Les notes ne doivent pas dépasser 2000 caractères')
        .nullable()
        .optional(),
    ),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Au moins un champ doit être fourni pour la mise à jour',
  });

export type UpdateGearItemInput = z.infer<typeof updateGearItemSchema>;
