import type { MetricPlatform } from '#shared/types/goals';
import type {
  SocialNetworkSetting,
  UpdateSocialNetworkSettingInput,
} from '#shared/types/settings';
import type {
  SocialNetworkSettingsRepository,
  SocialNetworkSettingUpdatePatch,
} from '../repositories/social-network-settings.repository';
import { notFoundError } from '../utils/api-error';

export interface SocialNetworkSettingsServiceDeps {
  socialNetworkSettingsRepository: SocialNetworkSettingsRepository;
  now?: () => Date;
}

export function createSocialNetworkSettingsService(deps: SocialNetworkSettingsServiceDeps) {
  const settingsRepo = deps.socialNetworkSettingsRepository;
  const getNow = deps.now ?? (() => new Date());

  return {
    async listSettings(): Promise<SocialNetworkSetting[]> {
      return settingsRepo.listAll();
    },

    async listEnabledPlatforms(): Promise<MetricPlatform[]> {
      return settingsRepo.listEnabledPlatforms();
    },

    async updateSetting(
      platform: MetricPlatform,
      input: UpdateSocialNetworkSettingInput,
    ): Promise<SocialNetworkSetting> {
      const patch: SocialNetworkSettingUpdatePatch = {
        updatedAt: getNow().toISOString(),
      };

      if (input.enabled !== undefined) {
        patch.enabled = input.enabled;
      }
      if (input.colorHex !== undefined) {
        patch.colorHex = input.colorHex;
      }

      const updated = await settingsRepo.updateByPlatform(platform, patch);
      if (!updated) {
        throw notFoundError('Paramètre réseau social introuvable.');
      }

      return updated;
    },
  };
}

export type SocialNetworkSettingsService = ReturnType<
  typeof createSocialNetworkSettingsService
>;
