import {
  GEAR_CATEGORIES,
  GEAR_SHARE_MODES,
  GEAR_STATUSES,
  type GearCategory,
  type GearShareMode,
  type GearStatus,
} from '#shared/types/gear';
import type { BadgeVariant } from '~/components/ui/AppBadge.vue';

export interface GearCategoryMeta {
  value: GearCategory;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface GearStatusMeta {
  value: GearStatus;
  label: string;
  badgeVariant: BadgeVariant;
}

export interface GearShareModeMeta {
  value: GearShareMode;
  label: string;
  shortLabel: string;
  description: string;
  badgeVariant: BadgeVariant;
}

export interface PayerSharePreview {
  effectivePercent: number;
  payerShareCents: number;
  otherShareCents: number;
}

export const GEAR_CATEGORY_META: Record<GearCategory, GearCategoryMeta> = {
  CAMERA: {
    value: 'CAMERA',
    label: 'Caméra / Boîtier',
    badgeVariant: 'default',
  },
  AUDIO: {
    value: 'AUDIO',
    label: 'Audio / Micro',
    badgeVariant: 'default',
  },
  TRIPOD: {
    value: 'TRIPOD',
    label: 'Trépied / Stabilité',
    badgeVariant: 'default',
  },
  LIGHTING: {
    value: 'LIGHTING',
    label: 'Éclairage',
    badgeVariant: 'default',
  },
  ACCESSORY: {
    value: 'ACCESSORY',
    label: 'Accessoire',
    badgeVariant: 'default',
  },
  OTHER: {
    value: 'OTHER',
    label: 'Autre',
    badgeVariant: 'default',
  },
};

export const GEAR_CATEGORY_OPTIONS: readonly GearCategoryMeta[] = GEAR_CATEGORIES.map(
  (category) => GEAR_CATEGORY_META[category],
);

export const GEAR_STATUS_META: Record<GearStatus, GearStatusMeta> = {
  OWNED: {
    value: 'OWNED',
    label: 'Possédé',
    badgeVariant: 'success',
  },
  WISHLIST: {
    value: 'WISHLIST',
    label: 'Wishlist',
    badgeVariant: 'warning',
  },
  SOLD: {
    value: 'SOLD',
    label: 'Vendu',
    badgeVariant: 'default',
  },
};

export const GEAR_STATUS_OPTIONS: readonly GearStatusMeta[] = GEAR_STATUSES.map(
  (status) => GEAR_STATUS_META[status],
);

export const GEAR_SHARE_MODE_META: Record<GearShareMode, GearShareModeMeta> = {
  SPLIT_50_50: {
    value: 'SPLIT_50_50',
    label: 'Partagé 50 / 50',
    shortLabel: '50/50',
    description: 'Coût divisé équitablement entre les 2 co-fondateurs',
    badgeVariant: 'default',
  },
  PERSONAL: {
    value: 'PERSONAL',
    label: 'Achat personnel (100 %)',
    shortLabel: 'Perso',
    description: 'Pris en charge à 100 % par le payeur',
    badgeVariant: 'default',
  },
  CUSTOM: {
    value: 'CUSTOM',
    label: 'Répartition personnalisée',
    shortLabel: 'Custom',
    description: 'Définir le pourcentage exact assumé par le payeur',
    badgeVariant: 'default',
  },
};

export const GEAR_SHARE_MODE_OPTIONS: readonly GearShareModeMeta[] = GEAR_SHARE_MODES.map(
  (mode) => GEAR_SHARE_MODE_META[mode],
);

export function getGearCategoryMeta(category: GearCategory): GearCategoryMeta {
  return GEAR_CATEGORY_META[category];
}

export function getGearStatusMeta(status: GearStatus): GearStatusMeta {
  return GEAR_STATUS_META[status];
}

export function getGearShareModeMeta(mode: GearShareMode): GearShareModeMeta {
  return GEAR_SHARE_MODE_META[mode];
}

/**
 * Formats integer euro cents into a deterministic French currency string (e.g. "1 099,00 €").
 * Uses pure integer division/modulo so SSR and client output are identical with zero float drift.
 */
export function formatCentsToEur(
  cents: number,
  options: { signed?: boolean } = {},
): string {
  if (!Number.isFinite(cents)) {
    return '0,00 €';
  }

  const normalized = Math.trunc(cents);
  const isNegative = normalized < 0;
  const absCents = Math.abs(normalized);
  const remCents = absCents % 100;
  const euros = (absCents - remCents) / 100;
  const eurosStr = String(euros).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const centsStr = String(remCents).padStart(2, '0');
  const sign = isNegative ? '-' : options.signed && absCents > 0 ? '+' : '';

  return `${sign}${eurosStr},${centsStr} €`;
}

/**
 * Converts integer euro cents into an editable French decimal string without grouping spaces.
 */
export function centsToEuroInputString(cents: number): string {
  if (!Number.isFinite(cents) || cents < 0) {
    return '0,00';
  }
  const absCents = Math.trunc(cents);
  const remCents = absCents % 100;
  const euros = (absCents - remCents) / 100;
  return `${euros},${String(remCents).padStart(2, '0')}`;
}

/**
 * Parses a human euro input string ("1099", "1 099,50", "19.99") into exact integer cents
 * via string/regex splitting, avoiding floating-point multiplication errors.
 */
export function parseEuroInputToCents(raw: string): number | null {
  const withoutSpacesAndCurrency = raw
    .trim()
    .replace(/^€\s*/u, '')
    .replace(/\s*€$/u, '')
    .replace(/[\s\u00a0\u202f]+/g, '');

  if (!withoutSpacesAndCurrency) {
    return null;
  }

  const fullMatch = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(withoutSpacesAndCurrency);
  const leadingDecimalMatch = /^[.,](\d{1,2})$/.exec(withoutSpacesAndCurrency);

  let intPart = '0';
  let decPart = '';

  if (fullMatch) {
    intPart = fullMatch[1] ?? '0';
    decPart = fullMatch[2] ?? '';
  } else if (leadingDecimalMatch) {
    decPart = leadingDecimalMatch[1] ?? '';
  } else {
    return null;
  }

  const euros = Number.parseInt(intPart, 10);
  const cents = Number.parseInt(decPart.padEnd(2, '0'), 10);

  if (!Number.isSafeInteger(euros) || !Number.isSafeInteger(cents)) {
    return null;
  }

  const totalCents = euros * 100 + cents;
  return Number.isSafeInteger(totalCents) ? totalCents : null;
}

export function resolveEffectiveSharePercent(
  shareMode: GearShareMode,
  payerSharePercent: number,
): number {
  if (shareMode === 'SPLIT_50_50') {
    return 50;
  }
  if (shareMode === 'PERSONAL') {
    return 100;
  }
  if (!Number.isFinite(payerSharePercent)) {
    return 50;
  }
  return Math.min(100, Math.max(0, Math.round(payerSharePercent)));
}

/**
 * Computes exact integer payer & co-founder shares in cents, matching server-side rounding.
 */
export function computePayerSharePreview(
  priceCents: number,
  shareMode: GearShareMode,
  payerSharePercent: number,
): PayerSharePreview {
  const P = Number.isFinite(priceCents) ? Math.max(0, Math.trunc(priceCents)) : 0;
  const effectivePercent = resolveEffectiveSharePercent(shareMode, payerSharePercent);
  const payerShareCents = Math.round((P * effectivePercent) / 100);
  const otherShareCents = P - payerShareCents;

  return {
    effectivePercent,
    payerShareCents,
    otherShareCents,
  };
}
