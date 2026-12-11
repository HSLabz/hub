import { defineEventHandler } from 'h3';
import { sendOk } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { cockpitService } = useServerServices(event);

  try {
    const summary = await cockpitService.getCockpitSummary();
    return sendOk(event, summary);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
