import { defineEventHandler } from 'h3';
import { createShootSessionSchema } from '#shared/types/rushes';
import { sendCreated } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { readValidatedSchemaBody, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  const currentUser = requireAuth(event);
  const input = await readValidatedSchemaBody(event, createShootSessionSchema);
  const { rushesService } = useServerServices(event);

  try {
    const session = await rushesService.createShootSession(input, currentUser.id);
    return sendCreated(event, session);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
