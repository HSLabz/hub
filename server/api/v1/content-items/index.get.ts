import { defineEventHandler } from 'h3';
import { contentItemListQuerySchema } from '#shared/types/editorial';
import { sendList } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { getValidatedSchemaQuery, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const query = await getValidatedSchemaQuery(event, contentItemListQuerySchema);
  const { editorialService } = useServerServices(event);

  try {
    const result = await editorialService.listContentItems(query);
    return sendList(event, result.items, result.meta);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
