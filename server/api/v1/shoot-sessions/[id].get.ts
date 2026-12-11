import { defineEventHandler } from 'h3';
import { sendOk } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import {
  getValidatedSchemaParams,
  idParamSchema,
  rethrowH3Error,
} from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { id } = await getValidatedSchemaParams(event, idParamSchema);
  const { rushesService } = useServerServices(event);

  try {
    const session = await rushesService.getShootSessionById(id);
    return sendOk(event, session);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
