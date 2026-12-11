import { defineEventHandler } from 'h3';
import { sendEmptyNoContent } from '../../../../../utils/api-response';
import { requireAuth } from '../../../../../utils/auth';
import { useServerServices } from '../../../../../utils/services';
import {
  getValidatedSchemaParams,
  rethrowH3Error,
  sessionGearCheckParamsSchema,
} from '../../../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { id, checkId } = await getValidatedSchemaParams(event, sessionGearCheckParamsSchema);
  const { rushesService } = useServerServices(event);

  try {
    await rushesService.deleteGearCheckFromSession(id, checkId);
    sendEmptyNoContent(event);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
