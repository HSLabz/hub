import { defineEventHandler } from 'h3';
import { updateShootGearCheckSchema } from '#shared/types/rushes';
import { sendOk } from '../../../../../utils/api-response';
import { requireAuth } from '../../../../../utils/auth';
import { useServerServices } from '../../../../../utils/services';
import {
  getValidatedSchemaParams,
  readValidatedSchemaBody,
  rethrowH3Error,
  sessionGearCheckParamsSchema,
} from '../../../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { id, checkId } = await getValidatedSchemaParams(event, sessionGearCheckParamsSchema);
  const input = await readValidatedSchemaBody(event, updateShootGearCheckSchema);
  const { rushesService } = useServerServices(event);

  try {
    const updated = await rushesService.updateGearCheckInSession(id, checkId, input);
    return sendOk(event, updated);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
