import { defineEventHandler } from 'h3';
import { sendEmptyNoContent } from '../../../utils/api-response';
import { useServerServices } from '../../../utils/services';
import { rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  const { authService } = useServerServices(event);

  try {
    await authService.logout();
    sendEmptyNoContent(event);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
