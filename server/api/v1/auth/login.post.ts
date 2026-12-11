import { defineEventHandler } from 'h3';
import { loginInputSchema, type LoginResponseData } from '#shared/types/auth';
import { sendOk } from '../../../utils/api-response';
import { useServerServices } from '../../../utils/services';
import { readValidatedSchemaBody, rethrowH3Error } from '../../../utils/validation';

export default defineEventHandler(async (event) => {
  const input = await readValidatedSchemaBody(event, loginInputSchema);
  const { authService } = useServerServices(event);

  try {
    const result = await authService.login(input);
    const payload: LoginResponseData = { user: result.user };
    return sendOk(event, payload);
  } catch (error: unknown) {
    rethrowH3Error(error);
  }
});
