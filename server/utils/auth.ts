import type { H3Event } from 'h3';
import type { AuthUser } from '#shared/types/auth';
import { unauthorizedError } from './api-error';
import { toH3Error } from './validation';

/**
 * Ensures the current request has an authenticated duo member in `event.context.user`.
 * Throws a standardized `401 UNAUTHORIZED` H3 error otherwise.
 */
export function requireAuth(event: H3Event): AuthUser {
  const user = event.context.user;
  if (!user) {
    throw toH3Error(unauthorizedError('Authentification requise.'));
  }
  return user;
}
