import { defineEventHandler } from 'h3';
import { publicationSlotListQuerySchema } from '#shared/types/calendar';
import { sendList } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { getValidatedSchemaQuery, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const query = await getValidatedSchemaQuery(event, publicationSlotListQuerySchema);
  const { calendarService } = useServerServices(event);

  try {
    const result = await calendarService.listPublicationSlots(query);
    return sendList(event, result.items, result.meta);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
