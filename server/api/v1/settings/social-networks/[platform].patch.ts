import { defineEventHandler } from 'h3';
import {
  socialNetworkPlatformParamSchema,
  updateSocialNetworkSettingSchema,
} from '#shared/types/settings';
import { sendOk } from '../../../../utils/api-response';
import { requireAuth } from '../../../../utils/auth';
import { useServerServices } from '../../../../utils/services';
import {
  getValidatedSchemaParams,
  readValidatedSchemaBody,
  rethrowH3Error,
} from '../../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { platform } = await getValidatedSchemaParams(event, socialNetworkPlatformParamSchema);
  const input = await readValidatedSchemaBody(event, updateSocialNetworkSettingSchema);
  const { socialNetworkSettingsService } = useServerServices(event);

  try {
    const updated = await socialNetworkSettingsService.updateSetting(platform, input);
    return sendOk(event, updated);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
