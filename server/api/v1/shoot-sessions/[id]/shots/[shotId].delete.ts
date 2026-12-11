import { defineEventHandler } from 'h3';
import { sendEmptyNoContent } from '../../../../../utils/api-response';
import { requireAuth } from '../../../../../utils/auth';
import { useServerServices } from '../../../../../utils/services';
import {
  getValidatedSchemaParams,
  rethrowH3Error,
  sessionShotParamsSchema,
} from '../../../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { id, shotId } = await getValidatedSchemaParams(event, sessionShotParamsSchema);
  const { rushesService } = useServerServices(event);

  try {
    await rushesService.deleteShotFromSession(id, shotId);
    sendEmptyNoContent(event);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
