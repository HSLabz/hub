import { createApp, createRouter, defineEventHandler, setResponseHeader, toWebHandler } from 'h3';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ApiErrorResponse } from '#shared/types/api';
import apiCatchAllHandler from '../../server/api/[...]';
import apiIndexHandler from '../../server/api/index';
import loginHandler from '../../server/api/v1/auth/login.post';
import logoutHandler from '../../server/api/v1/auth/logout.post';
import meHandler from '../../server/api/v1/auth/me.get';
import healthHandler from '../../server/api/v1/health.get';
import usersHandler from '../../server/api/v1/users/index.get';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import { throwApiNotFound } from '../../server/utils/validation';
import { createInMemorySupabaseStore, extractTestAuthCookie } from '../mocks/supabase-in-memory';

describe('API catch-all 404 (server/api/index.ts, server/api/[...].ts & throwApiNotFound)', () => {
  const store = createInMemorySupabaseStore();
  let requestHandler: (req: Request) => Promise<Response>;
  const ssrRendererSpy = vi.fn((event) => {
    setResponseHeader(event, 'content-type', 'text/html; charset=utf-8');
    return '<html><body>Nuxt SSR Renderer</body></html>';
  });

  async function appRequest(path: string, init?: RequestInit): Promise<Response> {
    return requestHandler(new Request(`http://localhost${path}`, init));
  }

  beforeAll(() => {
    store.seedFounders();

    const app = createApp({
      onError: async (error, event) => {
        await errorHandler(error, event, {
          defaultHandler: () => ({
            status: error.statusCode || 500,
            statusText: error.statusMessage || 'Error',
            headers: { 'content-type': 'text/html; charset=utf-8' },
            body: '<html>Default Error</html>',
          }),
        });
      },
    });

    app.use(
      defineEventHandler((event) => {
        event.context.supabase = store.createRequestClient(event);
      }),
    );
    app.use(authMiddleware);

    const router = createRouter({ preemptive: true });
    router.use('/api/**', apiCatchAllHandler);
    router.use('/api', apiIndexHandler);
    router.post('/api/v1/auth/login', loginHandler);
    router.post('/api/v1/auth/logout', logoutHandler);
    router.get('/api/v1/auth/me', meHandler);
    router.get('/api/v1/health', healthHandler);
    router.get('/api/v1/users', usersHandler);
    router.use('/**', defineEventHandler(ssrRendererSpy));

    app.use(router);
    requestHandler = toWebHandler(app);
  });

  it('throwApiNotFound lève une H3Error 404 RESOURCE_NOT_FOUND au format attendu', () => {
    // Act
    let caught: unknown;
    try {
      throwApiNotFound();
    } catch (error: unknown) {
      caught = error;
    }

    // Assert
    expect(caught).toMatchObject({
      statusCode: 404,
      statusMessage: 'Not Found',
      message: 'Route API introuvable.',
      data: {
        code: 'RESOURCE_NOT_FOUND',
        message: 'Route API introuvable.',
        details: [],
      },
    });
  });

  it('intercepte les routes API inexistantes, /api, /api/ et mauvaises méthodes en JSON 404 sans atteindre le renderer SSR (non authentifié)', async () => {
    // Arrange
    ssrRendererSpy.mockClear();
    const cases: Array<{ path: string; method?: string }> = [
      { path: '/api/v1/route-inexistante' },
      { path: '/api/v1/route-inexistante?page=2&filter=test' },
      { path: '/api/v1/route-inexistante', method: 'POST' },
      { path: '/api/v1/users/inexistant', method: 'DELETE' },
      { path: '/api' },
      { path: '/api/' },
      { path: '/api', method: 'POST' },
      { path: '/api/v1/auth/login', method: 'GET' },
      { path: '/api/v1/health', method: 'POST' },
    ];

    // Act & Assert
    for (const testCase of cases) {
      const response = await appRequest(testCase.path, {
        method: testCase.method ?? 'GET',
      });
      const body = (await response.json()) as ApiErrorResponse;

      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(response.headers.get('x-content-type-options')).toBe('nosniff');
      expect(body).toEqual({
        error: {
          code: 'RESOURCE_NOT_FOUND',
          message: 'Route API introuvable.',
          details: [],
        },
      });
    }

    expect(ssrRendererSpy).not.toHaveBeenCalled();
  });

  it('retourne également 404 JSON RESOURCE_NOT_FOUND sur /api, /api/, /api/v1/route-inexistante et GET /api/v1/auth/login quand la session est authentifiée', async () => {
    // Arrange
    ssrRendererSpy.mockClear();
    const loginRes = await appRequest('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'alex@socialmanager.local',
        password: 'TrackStudio2026!',
      }),
    });
    const cookieHeader = extractTestAuthCookie(loginRes.headers.get('set-cookie'));
    expect(loginRes.status).toBe(200);
    if (!cookieHeader) {
      throw new Error('Expected session cookie from login');
    }

    const authenticatedCases: Array<{ path: string; method?: string }> = [
      { path: '/api/v1/route-inexistante' },
      { path: '/api' },
      { path: '/api/' },
      { path: '/api/v1/auth/login', method: 'GET' },
    ];

    // Act & Assert
    for (const testCase of authenticatedCases) {
      const response = await appRequest(testCase.path, {
        method: testCase.method ?? 'GET',
        headers: { cookie: cookieHeader },
      });
      const body = (await response.json()) as ApiErrorResponse;

      expect(response.status).toBe(404);
      expect(response.headers.get('content-type')).toContain('application/json');
      expect(body).toEqual({
        error: {
          code: 'RESOURCE_NOT_FOUND',
          message: 'Route API introuvable.',
          details: [],
        },
      });
    }

    expect(ssrRendererSpy).not.toHaveBeenCalled();
  });

  it('laisse passer les routes non-API (ex: /apiary, /editorial) vers le renderer SSR sans faux positif sur le préfixe /api', async () => {
    // Arrange
    ssrRendererSpy.mockClear();

    // Act
    const apiaryRes = await appRequest('/apiary');
    const editorialRes = await appRequest('/editorial');

    // Assert
    expect(apiaryRes.status).toBe(200);
    expect(apiaryRes.headers.get('content-type')).toContain('text/html');
    expect(await apiaryRes.text()).toContain('Nuxt SSR Renderer');

    expect(editorialRes.status).toBe(200);
    expect(editorialRes.headers.get('content-type')).toContain('text/html');
    expect(ssrRendererSpy).toHaveBeenCalledTimes(2);
  });
});
