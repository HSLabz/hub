import { defineEventHandler } from 'h3';
import { createShotItemSchema } from '#shared/types/rushes';
import { sendCreated } from '../../../../../utils/api-response';
import { requireAuth } from '../../../../../utils/auth';
import { useServerServices } from '../../../../../utils/services';
import {
  getValidatedSchemaParams,
  idParamSchema,
  readValidatedSchemaBody,
  rethrowH3Error,
} from '../../../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { id } = await getValidatedSchemaParams(event, idParamSchema);
  const input = await readValidatedSchemaBody(event, createShotItemSchema);
  const { rushesService } = useServerServices(event);

  try {
    const shot = await rushesService.addShotToSession(id, input);
    return sendCreated(event, shot);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
