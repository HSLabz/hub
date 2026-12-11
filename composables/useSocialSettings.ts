import type { ApiResponse } from '#shared/types/api';
import type { GoalPlatform, MetricPlatform } from '#shared/types/goals';
import {
  SOCIAL_NETWORK_DEFAULT_COLOR_MAP,
  SOCIAL_NETWORK_DEFAULTS,
  type SocialNetworkSetting,
  type UpdateSocialNetworkSettingInput,
} from '#shared/types/settings';

function buildDefaultSocialSettings(): SocialNetworkSetting[] {
  return SOCIAL_NETWORK_DEFAULTS.map((item) => ({
    platform: item.platform,
    enabled: item.enabled,
    colorHex: item.colorHex,
    sortOrder: item.sortOrder,
    updatedAt: '',
  }));
}

function sortSocialSettings(items: readonly SocialNetworkSetting[]): SocialNetworkSetting[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function useSocialSettings() {
  const settings = useState<SocialNetworkSetting[]>('sm_social_settings', buildDefaultSocialSettings);
  const initialized = useState<boolean>('sm_social_settings_initialized', () => false);
  const api = useApi();

  async function fetchSocialSettings(force = false): Promise<SocialNetworkSetting[]> {
    if (initialized.value && !force && settings.value.length > 0) {
      return settings.value;
    }

    const response = await api.get<ApiResponse<SocialNetworkSetting[]>>('/settings/social-networks');
    settings.value = sortSocialSettings(response.data);
    initialized.value = true;
    return settings.value;
  }

  function hydrateFromCockpit(socialNetworks: readonly SocialNetworkSetting[]): void {
    if (socialNetworks.length === 0) {
      return;
    }
    settings.value = sortSocialSettings(socialNetworks);
    initialized.value = true;
  }

  async function updateSocialSetting(
    platform: MetricPlatform,
    input: UpdateSocialNetworkSettingInput,
  ): Promise<SocialNetworkSetting> {
    const response = await api.patch<
      ApiResponse<SocialNetworkSetting>,
      UpdateSocialNetworkSettingInput
    >(`/settings/social-networks/${platform}`, input);

    const updated = response.data;
    const exists = settings.value.some((item) => item.platform === updated.platform);
    const next = exists
      ? settings.value.map((item) => (item.platform === updated.platform ? updated : item))
      : [...settings.value, updated];

    settings.value = sortSocialSettings(next);
    initialized.value = true;
    return updated;
  }

  const enabledPlatforms = computed<MetricPlatform[]>(() =>
    settings.value.filter((item) => item.enabled).map((item) => item.platform),
  );

  function isPlatformEnabled(platform: GoalPlatform): boolean {
    if (platform === 'GLOBAL') {
      return true;
    }
    const found = settings.value.find((item) => item.platform === platform);
    return found ? found.enabled : true;
  }

  function getPlatformColor(platform: MetricPlatform): string {
    const found = settings.value.find((item) => item.platform === platform);
    return found?.colorHex ?? SOCIAL_NETWORK_DEFAULT_COLOR_MAP[platform];
  }

  const colorByPlatform = computed<Record<MetricPlatform, string>>(() => ({
    INSTAGRAM: getPlatformColor('INSTAGRAM'),
    TIKTOK: getPlatformColor('TIKTOK'),
    YOUTUBE: getPlatformColor('YOUTUBE'),
  }));

  return {
    settings: readonly(settings),
    initialized: readonly(initialized),
    enabledPlatforms,
    colorByPlatform,
    fetchSocialSettings,
    hydrateFromCockpit,
    updateSocialSetting,
    isPlatformEnabled,
    getPlatformColor,
  };
}
