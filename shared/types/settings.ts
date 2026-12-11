import { z } from 'zod';
import { METRIC_PLATFORMS, type MetricPlatform } from './goals';

export interface SocialNetworkSetting {
  platform: MetricPlatform;
  enabled: boolean;
  colorHex: string;
  sortOrder: number;
  updatedAt: string;
}

export interface SocialNetworkDefaultConfig {
  platform: MetricPlatform;
  enabled: boolean;
  colorHex: string;
  sortOrder: number;
}

export const SOCIAL_NETWORK_DEFAULTS: readonly SocialNetworkDefaultConfig[] = [
  { platform: 'INSTAGRAM', enabled: true, colorHex: '#E1306C', sortOrder: 0 },
  { platform: 'TIKTOK', enabled: true, colorHex: '#0891B2', sortOrder: 1 },
  { platform: 'YOUTUBE', enabled: false, colorHex: '#DC2626', sortOrder: 2 },
] as const;

export const SOCIAL_NETWORK_DEFAULT_COLOR_MAP: Record<MetricPlatform, string> = {
  INSTAGRAM: '#E1306C',
  TIKTOK: '#0891B2',
  YOUTUBE: '#DC2626',
};

export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const socialNetworkPlatformParamSchema = z.object({
  platform: z.enum(METRIC_PLATFORMS, {
    message: 'Plateforme sociale invalide (INSTAGRAM, TIKTOK ou YOUTUBE attendu)',
  }),
});

export type SocialNetworkPlatformParam = z.infer<typeof socialNetworkPlatformParamSchema>;

export const updateSocialNetworkSettingSchema = z
  .object({
    enabled: z
      .boolean({ invalid_type_error: 'Le statut actif doit être un booléen' })
      .optional(),
    colorHex: z
      .string({ invalid_type_error: 'Le code couleur doit être une chaîne' })
      .trim()
      .regex(HEX_COLOR_REGEX, 'Format de couleur hexadécimal invalide (#RRGGBB attendu)')
      .transform((value) => value.toUpperCase())
      .optional(),
  })
  .refine((data) => data.enabled !== undefined || data.colorHex !== undefined, {
    message: 'Au moins un champ (enabled ou colorHex) doit être fourni',
  });

export type UpdateSocialNetworkSettingInput = z.infer<typeof updateSocialNetworkSettingSchema>;
