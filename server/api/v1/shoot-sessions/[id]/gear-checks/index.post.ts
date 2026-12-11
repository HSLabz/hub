import { defineEventHandler } from 'h3';
import { createShootGearCheckSchema } from '#shared/types/rushes';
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
  const input = await readValidatedSchemaBody(event, createShootGearCheckSchema);
  const { rushesService } = useServerServices(event);

  try {
    const check = await rushesService.addGearCheckToSession(id, input);
    return sendCreated(event, check);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
