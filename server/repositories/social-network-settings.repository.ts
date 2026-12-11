import type { Database } from '#shared/types/database';
import { METRIC_PLATFORMS, type MetricPlatform } from '#shared/types/goals';
import {
  SOCIAL_NETWORK_DEFAULTS,
  type SocialNetworkSetting,
} from '#shared/types/settings';
import type { AppSupabaseClient } from '../utils/supabase';
import { throwIfPostgrestError, toDomainEnum, toIsoUtc } from './shared';

type SocialNetworkSettingRow = Database['public']['Tables']['social_network_settings']['Row'];
type SocialNetworkSettingUpdateRow =
  Database['public']['Tables']['social_network_settings']['Update'];

export interface SocialNetworkSettingUpdatePatch {
  enabled?: boolean;
  colorHex?: string;
  updatedAt: string;
}

export interface SocialNetworkSettingsRepository {
  ensureSeeded(): Promise<void>;
  listAll(): Promise<SocialNetworkSetting[]>;
  listEnabledPlatforms(): Promise<MetricPlatform[]>;
  findByPlatform(platform: MetricPlatform): Promise<SocialNetworkSetting | null>;
  updateByPlatform(
    platform: MetricPlatform,
    patch: SocialNetworkSettingUpdatePatch,
  ): Promise<SocialNetworkSetting | null>;
}

function toDto(row: SocialNetworkSettingRow): SocialNetworkSetting {
  return {
    platform: toDomainEnum(
      row.platform,
      METRIC_PLATFORMS,
      'social_network_settings.platform',
    ),
    enabled: Boolean(row.enabled),
    colorHex: row.color_hex,
    sortOrder: row.sort_order,
    updatedAt: toIsoUtc(row.updated_at),
  };
}

export function createSocialNetworkSettingsRepository(
  supabase: AppSupabaseClient,
): SocialNetworkSettingsRepository {
  async function ensureSeededInternal(): Promise<void> {
    const { count, error: countError } = await supabase
      .from('social_network_settings')
      .select('platform', { count: 'exact', head: true });

    throwIfPostgrestError(countError);

    if ((count ?? 0) >= SOCIAL_NETWORK_DEFAULTS.length) {
      return;
    }

    const nowIso = new Date().toISOString();
    const { error: upsertError } = await supabase.from('social_network_settings').upsert(
      SOCIAL_NETWORK_DEFAULTS.map((item) => ({
        platform: item.platform,
        enabled: item.enabled,
        color_hex: item.colorHex,
        sort_order: item.sortOrder,
        updated_at: nowIso,
      })),
      {
        onConflict: 'platform',
        ignoreDuplicates: true,
      },
    );

    throwIfPostgrestError(upsertError);
  }

  return {
    async ensureSeeded(): Promise<void> {
      await ensureSeededInternal();
    },

    async listAll(): Promise<SocialNetworkSetting[]> {
      const { data, error } = await supabase
        .from('social_network_settings')
        .select('*')
        .order('sort_order', { ascending: true });

      throwIfPostgrestError(error);
      if ((data ?? []).length >= SOCIAL_NETWORK_DEFAULTS.length) {
        return (data ?? []).map(toDto);
      }

      await ensureSeededInternal();
      const { data: seededData, error: seededError } = await supabase
        .from('social_network_settings')
        .select('*')
        .order('sort_order', { ascending: true });

      throwIfPostgrestError(seededError);
      return (seededData ?? []).map(toDto);
    },

    async listEnabledPlatforms(): Promise<MetricPlatform[]> {
      const all = await this.listAll();
      return all.filter((item) => item.enabled).map((item) => item.platform);
    },

    async findByPlatform(platform: MetricPlatform): Promise<SocialNetworkSetting | null> {
      const { data, error } = await supabase
        .from('social_network_settings')
        .select('*')
        .eq('platform', platform)
        .maybeSingle();

      throwIfPostgrestError(error);
      if (data) {
        return toDto(data);
      }

      await ensureSeededInternal();
      const { data: seededData, error: seededError } = await supabase
        .from('social_network_settings')
        .select('*')
        .eq('platform', platform)
        .maybeSingle();

      throwIfPostgrestError(seededError);
      return seededData ? toDto(seededData) : null;
    },

    async updateByPlatform(
      platform: MetricPlatform,
      patch: SocialNetworkSettingUpdatePatch,
    ): Promise<SocialNetworkSetting | null> {
      const updatePayload: SocialNetworkSettingUpdateRow = {
        updated_at: patch.updatedAt,
      };
      if (patch.enabled !== undefined) updatePayload.enabled = patch.enabled;
      if (patch.colorHex !== undefined) updatePayload.color_hex = patch.colorHex;

      const { data: updated, error } = await supabase
        .from('social_network_settings')
        .update(updatePayload)
        .eq('platform', platform)
        .select('*')
        .maybeSingle();

      throwIfPostgrestError(error);
      if (updated) {
        return toDto(updated);
      }

      await ensureSeededInternal();
      const { data: retryUpdated, error: retryError } = await supabase
        .from('social_network_settings')
        .update(updatePayload)
        .eq('platform', platform)
        .select('*')
        .maybeSingle();

      throwIfPostgrestError(retryError);
      return retryUpdated ? toDto(retryUpdated) : null;
    },
  };
}
