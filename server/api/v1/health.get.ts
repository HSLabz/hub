import { defineEventHandler } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import { sendOk } from '../../utils/api-response';
import { useServerServices } from '../../utils/services';
import { rethrowH3Error } from '../../utils/validation';

export default defineEventHandler(async (event) => {
  const config = useRuntimeConfig(event);
  const { healthService } = useServerServices(event);

  try {
    const status = await healthService.getHealthStatus(config.appVersion);
    return sendOk(event, status);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
