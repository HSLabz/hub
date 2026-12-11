import { defineEventHandler } from 'h3';
import { metricSnapshotListQuerySchema } from '#shared/types/goals';
import { sendList } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { getValidatedSchemaQuery, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const query = await getValidatedSchemaQuery(event, metricSnapshotListQuerySchema);
  const { metricSnapshotService } = useServerServices(event);

  try {
    const result = await metricSnapshotService.listSnapshots(query);
    return sendList(event, result.items, result.meta);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
