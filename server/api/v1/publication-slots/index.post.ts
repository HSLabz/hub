import { defineEventHandler } from 'h3';
import { createPublicationSlotSchema } from '#shared/types/calendar';
import { sendCreated } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { readValidatedSchemaBody, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const input = await readValidatedSchemaBody(event, createPublicationSlotSchema);
  const { calendarService } = useServerServices(event);

  try {
    const slot = await calendarService.createPublicationSlot(input);
    return sendCreated(event, slot);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
