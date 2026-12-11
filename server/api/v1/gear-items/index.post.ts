import { defineEventHandler } from 'h3';
import { createGearItemSchema } from '#shared/types/gear';
import { sendCreated } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { readValidatedSchemaBody, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const input = await readValidatedSchemaBody(event, createGearItemSchema);
  const { gearService } = useServerServices(event);

  try {
    const item = await gearService.createGearItem(input);
    return sendCreated(event, item);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
