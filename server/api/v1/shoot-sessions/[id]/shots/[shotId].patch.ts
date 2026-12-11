import { defineEventHandler } from 'h3';
import { updateShotItemSchema } from '#shared/types/rushes';
import { sendOk } from '../../../../../utils/api-response';
import { requireAuth } from '../../../../../utils/auth';
import { useServerServices } from '../../../../../utils/services';
import {
  getValidatedSchemaParams,
  readValidatedSchemaBody,
  rethrowH3Error,
  sessionShotParamsSchema,
} from '../../../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { id, shotId } = await getValidatedSchemaParams(event, sessionShotParamsSchema);
  const input = await readValidatedSchemaBody(event, updateShotItemSchema);
  const { rushesService } = useServerServices(event);

  try {
    const updated = await rushesService.updateShotInSession(id, shotId, input);
    return sendOk(event, updated);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
