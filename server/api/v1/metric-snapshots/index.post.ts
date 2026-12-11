import { defineEventHandler } from 'h3';
import { createMetricSnapshotSchema } from '#shared/types/goals';
import { sendCreated } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { readValidatedSchemaBody, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  const currentUser = requireAuth(event);
  const input = await readValidatedSchemaBody(event, createMetricSnapshotSchema);
  const { metricSnapshotService } = useServerServices(event);

  try {
    const snapshot = await metricSnapshotService.createSnapshot(input, currentUser.id);
    return sendCreated(event, snapshot);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
