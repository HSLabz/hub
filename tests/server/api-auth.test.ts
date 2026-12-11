import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiListResponse, ApiResponse, HealthStatus } from '#shared/types/api';
import type { LoginResponseData, UserSummary } from '#shared/types/auth';
import apiCatchAllHandler from '../../server/api/[...]';
import apiIndexHandler from '../../server/api/index';
import loginHandler from '../../server/api/v1/auth/login.post';
import logoutHandler from '../../server/api/v1/auth/logout.post';
import meHandler from '../../server/api/v1/auth/me.get';
import healthHandler from '../../server/api/v1/health.get';
import usersHandler from '../../server/api/v1/users/index.get';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import {
  createInMemorySupabaseStore,
  extractTestAuthCookie,
  TEST_AUTH_COOKIE_NAME,
} from '../mocks/supabase-in-memory';

describe('API v1 HTTP integration (health, auth, users, errors)', () => {
  const store = createInMemorySupabaseStore();
  let requestHandler: (req: Request) => Promise<Response>;
  let alexId = '';

  async function apiRequest(path: string, init?: RequestInit): Promise<Response> {
    return requestHandler(new Request(`http://localhost${path}`, init));
  }

  beforeAll(() => {
    const { alex } = store.seedFounders();
    alexId = alex.id;

    const app = createApp({
      onError: async (error, event) => {
        await errorHandler(error, event, {
          defaultHandler: () => ({
            status: error.statusCode || 500,
            statusText: error.statusMessage || 'Error',
            headers: { 'content-type': 'application/json' },
            body: { error: true },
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

    const router = createRouter();
    router.use('/api', apiIndexHandler);
    router.use('/api/**', apiCatchAllHandler);
    router.get('/api/v1/health', healthHandler);
    router.post('/api/v1/auth/login', loginHandler);
    router.post('/api/v1/auth/logout', logoutHandler);
    router.get('/api/v1/auth/me', meHandler);
    router.get('/api/v1/users', usersHandler);
    router.get(
      '/api/v1/test-crash',
      defineEventHandler(() => {
        throw new Error('SECRET_DB_STACK_DETAIL');
      }),
    );

    app.use(router);
    requestHandler = toWebHandler(app);
  });

  beforeEach(() => {
    store.clearAuthSessions();
  });

  it('GET /api/v1/health retourne 200 OK avec état database connected via ping()', async () => {
    // Act
    const response = await apiRequest('/api/v1/health');
    const body = (await response.json()) as ApiResponse<HealthStatus>;

    // Assert
    expect(response.status).toBe(200);
    expect(body.data.status).toBe('ok');
    expect(body.data.database).toBe('connected');
    expect(body.data.version).toBe('0.1.0');
    expect(() => new Date(body.data.timestamp).toISOString()).not.toThrow();
  });

  it('retourne 404 RESOURCE_NOT_FOUND au format unifié sur une route API inconnue, racine /api ou mauvaise méthode', async () => {
    // Act
    const unknownRes = await apiRequest('/api/v1/route-inexistante');
    const wrongMethodRes = await apiRequest('/api/v1/auth/login');
    const apiRootRes = await apiRequest('/api');
    const unknownBody = (await unknownRes.json()) as ApiErrorResponse;
    const wrongMethodBody = (await wrongMethodRes.json()) as ApiErrorResponse;
    const apiRootBody = (await apiRootRes.json()) as ApiErrorResponse;

    // Assert
    expect(unknownRes.status).toBe(404);
    expect(unknownBody.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(unknownBody.error.message).toBe('Route API introuvable.');
    expect(Array.isArray(unknownBody.error.details)).toBe(true);

    expect(wrongMethodRes.status).toBe(404);
    expect(wrongMethodBody.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(wrongMethodBody.error.message).toBe('Route API introuvable.');

    expect(apiRootRes.status).toBe(404);
    expect(apiRootBody.error.code).toBe('RESOURCE_NOT_FOUND');
    expect(apiRootBody.error.message).toBe('Route API introuvable.');
  });

  it('POST /api/v1/auth/login valide les champs via Zod et retourne 400 VALIDATION_ERROR', async () => {
    // Act
    const response = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'pas-un-email', password: '' }),
    });
    const body = (await response.json()) as ApiErrorResponse;

    // Assert
    expect(response.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.details.map((d) => d.field)).toEqual(
      expect.arrayContaining(['email', 'password']),
    );
  });

  it('POST /api/v1/auth/login rejette des identifiants invalides avec 401 sans cookie valide', async () => {
    // Act
    const response = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'alex@socialmanager.local',
        password: 'wrong-password',
      }),
    });
    const body = (await response.json()) as ApiErrorResponse;

    // Assert
    expect(response.status).toBe(401);
    expect(body.error.code).toBe('UNAUTHORIZED');
    expect(extractTestAuthCookie(response.headers.get('set-cookie'))).toBeNull();
  });

  it('protège GET /api/v1/auth/me et GET /api/v1/users sans session (401 UNAUTHORIZED)', async () => {
    // Act
    const meRes = await apiRequest('/api/v1/auth/me');
    const usersRes = await apiRequest('/api/v1/users');
    const meBody = (await meRes.json()) as ApiErrorResponse;
    const usersBody = (await usersRes.json()) as ApiErrorResponse;

    // Assert
    expect(meRes.status).toBe(401);
    expect(meBody.error.code).toBe('UNAUTHORIZED');
    expect(usersRes.status).toBe(401);
    expect(usersBody.error.code).toBe('UNAUTHORIZED');
  });

  it('exécute le cycle complet login -> auth/me -> users -> logout -> 401', async () => {
    // Arrange & Act 1: Login
    const loginRes = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'alex@socialmanager.local',
        password: 'TrackStudio2026!',
      }),
    });
    const loginBody = (await loginRes.json()) as ApiResponse<LoginResponseData>;
    const setCookie = loginRes.headers.get('set-cookie');
    const cookieHeader = extractTestAuthCookie(setCookie);

    // Assert 1: Cookie HttpOnly + SameSite=Lax + no passwordHash
    expect(loginRes.status).toBe(200);
    expect(loginBody.data.user.email).toBe('alex@socialmanager.local');
    expect('passwordHash' in loginBody.data.user).toBe(false);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Path=/');
    expect(cookieHeader).toBeTruthy();

    if (!cookieHeader) {
      throw new Error('Expected session cookie to be present');
    }

    // Act 2: GET /api/v1/auth/me
    const meRes = await apiRequest('/api/v1/auth/me', {
      headers: { cookie: cookieHeader },
    });
    const meBody = (await meRes.json()) as ApiResponse<LoginResponseData>;

    expect(meRes.status).toBe(200);
    expect(meBody.data.user.email).toBe('alex@socialmanager.local');
    expect('passwordHash' in meBody.data.user).toBe(false);

    // Act 3: GET /api/v1/users
    const usersRes = await apiRequest('/api/v1/users', {
      headers: { cookie: cookieHeader },
    });
    const usersBody = (await usersRes.json()) as ApiListResponse<UserSummary>;

    expect(usersRes.status).toBe(200);
    expect(usersBody.data).toHaveLength(2);
    expect(usersBody.meta.total).toBe(2);
    for (const user of usersBody.data) {
      expect('passwordHash' in user).toBe(false);
    }

    // Act 4: POST /api/v1/auth/logout
    const logoutRes = await apiRequest('/api/v1/auth/logout', {
      method: 'POST',
      headers: { cookie: cookieHeader },
    });
    const logoutSetCookie = logoutRes.headers.get('set-cookie');

    expect(logoutRes.status).toBe(204);
    expect(await logoutRes.text()).toBe('');
    expect(logoutSetCookie).toContain(`${TEST_AUTH_COOKIE_NAME}=;`);
    expect(logoutSetCookie).toContain('Max-Age=0');

    // Act 5: Subsequent GET /api/v1/auth/me with revoked cookie -> 401
    const meAfterLogoutRes = await apiRequest('/api/v1/auth/me', {
      headers: { cookie: cookieHeader },
    });
    const meAfterLogoutBody = (await meAfterLogoutRes.json()) as ApiErrorResponse;

    expect(meAfterLogoutRes.status).toBe(401);
    expect(meAfterLogoutBody.error.code).toBe('UNAUTHORIZED');
  });

  it('rejette une session expirée via cookie avec 401 UNAUTHORIZED', async () => {
    // Arrange
    const expiredToken = store.createAuthSession(alexId, {
      expiresAtMs: Date.now() - 60_000,
    });

    // Act
    const meRes = await apiRequest('/api/v1/auth/me', {
      headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=${expiredToken}` },
    });
    const meBody = (await meRes.json()) as ApiErrorResponse;

    // Assert
    expect(meRes.status).toBe(401);
    expect(meBody.error.code).toBe('UNAUTHORIZED');
  });

  it('retourne 500 INTERNAL_SERVER_ERROR sans fuite de stacktrace sur erreur serveur inattendue', async () => {
    // Act
    const response = await apiRequest('/api/v1/test-crash');
    const bodyText = await response.text();
    const parsed = JSON.parse(bodyText) as ApiErrorResponse;

    // Assert
    expect(response.status).toBe(500);
    expect(parsed.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(parsed.error.details).toEqual([]);
    expect(bodyText).not.toContain('SECRET_DB_STACK_DETAIL');
  });
});
