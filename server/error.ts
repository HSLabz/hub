import { send, setResponseHeaders, setResponseStatus } from 'h3';
import { defineNitroErrorHandler } from 'nitropack/runtime';
import { normalizeErrorToApiResponse } from './utils/api-error';

export default defineNitroErrorHandler(async (error, event, { defaultHandler }) => {
  const path = (event.path || '').split('?')[0] ?? '';

  if (path === '/api' || path.startsWith('/api/')) {
    const { statusCode, body } = normalizeErrorToApiResponse(error);

    if (statusCode >= 500) {
      console.error('[API Error]', {
        method: event.method,
        path,
        error,
      });
    }

    setResponseHeaders(event, {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    });
    setResponseStatus(event, statusCode);
    await send(event, JSON.stringify(body));
    return;
  }

  const res = await defaultHandler(error, event);
  setResponseHeaders(event, res.headers);
  setResponseStatus(event, res.status, res.statusText);
  await send(event, typeof res.body === 'string' ? res.body : JSON.stringify(res.body));
});
