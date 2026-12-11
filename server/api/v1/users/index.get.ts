import { defineEventHandler } from 'h3';
import { sendList } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';
import { useServerServices } from '../../../utils/services';
import { rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  requireAuth(event);
  const { userService } = useServerServices(event);

  try {
    const result = await userService.listUsers();
    return sendList(event, result.items, result.meta);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
