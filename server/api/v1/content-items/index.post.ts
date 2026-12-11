import { defineEventHandler } from 'h3';
import { createContentItemSchema } from '#shared/types/editorial';
import { sendCreated } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { readValidatedSchemaBody, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  const currentUser = requireAuth(event);
  const input = await readValidatedSchemaBody(event, createContentItemSchema);
  const { editorialService } = useServerServices(event);

  try {
    const item = await editorialService.createContentItem(input, currentUser.id);
    return sendCreated(event, item);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
