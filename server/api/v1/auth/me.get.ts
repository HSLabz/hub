import { defineEventHandler } from 'h3';
import type { LoginResponseData } from '#shared/types/auth';
import { sendOk } from '../../../utils/api-response';
import { requireAuth } from '../../../utils/auth';

export default defineEventHandler((event) => {
  const user = requireAuth(event);
  const payload: LoginResponseData = { user };
  return sendOk(event, payload);
});
