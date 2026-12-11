import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiErrorResponse, ApiListResponse, ApiResponse } from '#shared/types/api';
import type { LoginResponseData, UserSummary } from '#shared/types/auth';
import loginHandler from '../../server/api/v1/auth/login.post';
import logoutHandler from '../../server/api/v1/auth/logout.post';
import meHandler from '../../server/api/v1/auth/me.get';
import healthHandler from '../../server/api/v1/health.get';
import usersHandler from '../../server/api/v1/users/index.get';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import { createHealthService } from '../../server/services/health.service';
import { AppError } from '../../server/utils/api-error';
import { sendOk } from '../../server/utils/api-response';
import { toH3Error } from '../../server/utils/validation';
import {
  createInMemorySupabaseStore,
  extractTestAuthToken,
  TEST_AUTH_COOKIE_NAME,
} from '../mocks/supabase-in-memory';

const UUID_V4_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_UTC_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('API v1 Auth, Health & Edge Cases HTTP Integration', () => {
  const store = createInMemorySupabaseStore();
  let requestHandler: (req: Request) => Promise<Response>;
  let alexId = '';

  async function apiRequest(path: string, init?: RequestInit): Promise<Response> {
    return requestHandler(new Request(`http://localhost${path}`, init));
  }

  beforeAll(() => {
    const { alex } = store.seedFounders();
    alexId = alex.id;

    const brokenHealthService = createHealthService({
      checkDatabase: async () => {
        throw new Error('FATAL: password authentication failed for /secret/postgres');
      },
    });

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
    router.get('/api/v1/health', healthHandler);
    router.get(
      '/api/v1/health-unavailable',
      defineEventHandler(async (event) => {
        try {
          const status = await brokenHealthService.getHealthStatus('0.1.0');
          return sendOk(event, status);
        } catch (error: unknown) {
          if (error instanceof AppError) {
            throw toH3Error(error);
          }
          throw error;
        }
      }),
    );
    router.post('/api/v1/auth/login', loginHandler);
    router.post('/api/v1/auth/logout', logoutHandler);
    router.get('/api/v1/auth/me', meHandler);
    router.get('/api/v1/users', usersHandler);

    app.use(router);
    requestHandler = toWebHandler(app);
  });

  beforeEach(() => {
    store.clearAuthSessions();
    store.setPingError(null);
  });

  describe('Health, RLS anonyme & Routes inconnues', () => {
    it('GET /api/v1/health retourne un timestamp ISO UTC et les métadonnées exactes', async () => {
      // Act
      const res = await apiRequest('/api/v1/health');
      const json = (await res.json()) as ApiResponse<{
        status: string;
        database: string;
        timestamp: string;
        version: string;
      }>;

      // Assert
      expect(res.status).toBe(200);
      expect(json.data.status).toBe('ok');
      expect(json.data.database).toBe('connected');
      expect(json.data.version).toBe('0.1.0');
      expect(json.data.timestamp).toMatch(ISO_UTC_REGEX);
    });

    it('retourne 500 INTERNAL_SERVER_ERROR sans fuite technique quand la base est inaccessible', async () => {
      // Arrange
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      try {
        // Act
        const res = await apiRequest('/api/v1/health-unavailable');
        const rawText = await res.text();
        const body = JSON.parse(rawText) as ApiErrorResponse;

        // Assert
        expect(res.status).toBe(500);
        expect(body.error.code).toBe('INTERNAL_SERVER_ERROR');
        expect(body.error.details).toEqual([]);
        expect(rawText).not.toContain('FATAL');
        expect(rawText).not.toContain('/secret/postgres');
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });

    it('autorise rpc("ping") en anonyme mais bloque les tables avec 42501 RLS', async () => {
      // Arrange
      const anonClient = store.createAnonClient();

      // Act
      const pingRes = await anonClient.rpc('ping');
      const profilesRes = await anonClient.from('profiles').select('id');
      const contentRes = await anonClient.from('content_items').select('id');

      // Assert
      expect(pingRes.error).toBeNull();
      expect(pingRes.data).toBe(true);
      expect(profilesRes.error?.code).toBe('42501');
      expect(contentRes.error?.code).toBe('42501');
    });

    it('retourne 404 RESOURCE_NOT_FOUND quelle que soit la méthode ou query string sur une route inconnue', async () => {
      // Act
      const getUnknown = await apiRequest('/api/v1/route-inexistante?page=2');
      const postUnknown = await apiRequest('/api/v1/users/unknown', { method: 'POST' });

      const getBody = (await getUnknown.json()) as ApiErrorResponse;
      const postBody = (await postUnknown.json()) as ApiErrorResponse;

      // Assert
      expect(getUnknown.status).toBe(404);
      expect(getBody.error.code).toBe('RESOURCE_NOT_FOUND');
      expect(getBody.error.details).toEqual([]);

      expect(postUnknown.status).toBe(404);
      expect(postBody.error.code).toBe('RESOURCE_NOT_FOUND');
      expect(postBody.error.details).toEqual([]);
    });
  });

  describe('POST /api/v1/auth/login — Validation Zod & Sécurité', () => {
    it('rejette un JSON malformé avec 400 VALIDATION_ERROR au format API unifié sans fuite de stack', async () => {
      // Act
      const res = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{ "email": "alex@socialmanager.local", ',
      });
      const rawText = await res.text();
      const body = JSON.parse(rawText) as ApiErrorResponse;

      // Assert
      expect(res.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(typeof body.error.message).toBe('string');
      expect(Array.isArray(body.error.details)).toBe(true);
      expect(rawText).not.toContain('SyntaxError');
      expect(rawText).not.toContain('at ');
    });

    it('rejette un corps vide ou JSON null avec 400 VALIDATION_ERROR et details sur email et password', async () => {
      // Act
      const emptyRes = await apiRequest('/api/v1/auth/login', { method: 'POST' });
      const nullRes = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: 'null',
      });

      const emptyBody = (await emptyRes.json()) as ApiErrorResponse;
      const nullBody = (await nullRes.json()) as ApiErrorResponse;

      // Assert
      for (const [res, body] of [
        [emptyRes, emptyBody],
        [nullRes, nullBody],
      ] as const) {
        expect(res.status).toBe(400);
        expect(body.error.code).toBe('VALIDATION_ERROR');
        expect(body.error.details.map((d) => d.field)).toEqual(
          expect.arrayContaining(['email', 'password']),
        );
      }
    });

    it('rejette un tableau JSON avec 400 VALIDATION_ERROR sur le champ body', async () => {
      // Act
      const res = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(['alex@socialmanager.local', 'TrackStudio2026!']),
      });
      const body = (await res.json()) as ApiErrorResponse;

      // Assert
      expect(res.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details[0]?.field).toBe('body');
    });

    it('rejette un mot de passe dépassant 128 caractères ou un email composé d’espaces avec details par champ', async () => {
      // Act
      const res = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: '    ',
          password: 'a'.repeat(129),
        }),
      });
      const body = (await res.json()) as ApiErrorResponse;

      // Assert
      expect(res.status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.details.map((d) => d.field)).toEqual(
        expect.arrayContaining(['email', 'password']),
      );
    });

    it('accepte un mot de passe de 128 caractères pour la validation et retourne 401 (pas 400) si erroné', async () => {
      // Act
      const res = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'alex@socialmanager.local',
          password: 'p'.repeat(128),
        }),
      });
      const body = (await res.json()) as ApiErrorResponse;

      // Assert
      expect(res.status).toBe(401);
      expect(body.error.code).toBe('UNAUTHORIZED');
    });

    it('retourne le même message 401 UNAUTHORIZED pour email inconnu et mot de passe erroné (anti-énumération)', async () => {
      // Act
      const unknownEmailRes = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'intrus@socialmanager.local',
          password: 'TrackStudio2026!',
        }),
      });
      const wrongPasswordRes = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'hugo@socialmanager.local',
          password: 'WrongPassword!',
        }),
      });

      const unknownBody = (await unknownEmailRes.json()) as ApiErrorResponse;
      const wrongPassBody = (await wrongPasswordRes.json()) as ApiErrorResponse;

      // Assert
      expect(unknownEmailRes.status).toBe(401);
      expect(wrongPasswordRes.status).toBe(401);
      expect(unknownBody).toEqual(wrongPassBody);
      expect(extractTestAuthToken(unknownEmailRes.headers.get('set-cookie'))).toBeNull();
      expect(extractTestAuthToken(wrongPasswordRes.headers.get('set-cookie'))).toBeNull();
    });

    it('retourne 403 FORBIDDEN et nettoie la session si un utilisateur auth.users n’a pas de profil public.profiles', async () => {
      // Arrange
      store.createAuthUserWithoutProfile({
        email: 'outsider@socialmanager.local',
        password: 'TrackStudio2026!',
      });

      // Act
      const loginRes = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'outsider@socialmanager.local',
          password: 'TrackStudio2026!',
        }),
      });
      const body = (await loginRes.json()) as ApiErrorResponse;

      // Assert
      expect(loginRes.status).toBe(403);
      expect(body.error.code).toBe('FORBIDDEN');
      expect(store.listAuthSessions()).toHaveLength(0);
    });

    it('normalise l’email (trim + lowercase), connecte Hugo, émet un cookie SSR HttpOnly et ne fuit jamais passwordHash', async () => {
      // Act
      const loginRes = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: '  HUGO@SocialManager.LOCAL  ',
          password: 'TrackStudio2026!',
        }),
      });
      const rawJson = await loginRes.text();
      const body = JSON.parse(rawJson) as ApiResponse<LoginResponseData>;
      const setCookie = loginRes.headers.get('set-cookie');
      const rawToken = extractTestAuthToken(setCookie);

      // Assert HTTP & Cookie
      expect(loginRes.status).toBe(200);
      expect(rawJson).not.toContain('passwordHash');
      expect(body.data.user.email).toBe('hugo@socialmanager.local');
      expect(body.data.user.name).toBe('Hugo');
      expect(body.data.user.role).toBe('FOUNDER');
      expect(body.data.user.id).toMatch(UUID_V4_REGEX);
      expect(body.data.user.createdAt).toMatch(ISO_UTC_REGEX);
      expect(body.data.user.updatedAt).toMatch(ISO_UTC_REGEX);

      expect(setCookie).toContain('HttpOnly');
      expect(setCookie).toContain('SameSite=Lax');
      expect(setCookie).toContain('Path=/');
      expect(rawToken).toBeTruthy();

      // Assert session persisted in store
      const sessions = store.listAuthSessions();
      expect(sessions).toHaveLength(1);
      expect(sessions[0]?.token).toBe(rawToken);
      expect(sessions[0]?.userId).toBe(body.data.user.id);
    });

    it('ajoute l’attribut Secure sur le cookie si SESSION_COOKIE_SECURE=true', async () => {
      // Arrange
      const previous = process.env.SESSION_COOKIE_SECURE;
      process.env.SESSION_COOKIE_SECURE = 'true';

      try {
        // Act
        const loginRes = await apiRequest('/api/v1/auth/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            email: 'alex@socialmanager.local',
            password: 'TrackStudio2026!',
          }),
        });
        const setCookie = loginRes.headers.get('set-cookie');

        // Assert
        expect(loginRes.status).toBe(200);
        expect(setCookie).toContain('Secure');
        expect(setCookie).toContain('HttpOnly');
        expect(setCookie).toContain('SameSite=Lax');
      } finally {
        if (previous === undefined) {
          delete process.env.SESSION_COOKIE_SECURE;
        } else {
          process.env.SESSION_COOKIE_SECURE = previous;
        }
      }
    });
  });

  describe('Endpoints protégés & Révocation sélective au Logout', () => {
    it('rejette un cookie vide, blanc ou falsifié avec 401 sur auth/me et users', async () => {
      // Arrange
      const badCookies = [
        `${TEST_AUTH_COOKIE_NAME}=`,
        `${TEST_AUTH_COOKIE_NAME}=%20%20%20`,
        `${TEST_AUTH_COOKIE_NAME}=forged-invalid-token`,
      ];

      // Act & Assert
      for (const cookie of badCookies) {
        const meRes = await apiRequest('/api/v1/auth/me', { headers: { cookie } });
        const usersRes = await apiRequest('/api/v1/users', { headers: { cookie } });

        expect(meRes.status).toBe(401);
        expect(((await meRes.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');
        expect(usersRes.status).toBe(401);
        expect(((await usersRes.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');
      }
    });

    it('rejette une session expirée avec 401 sur GET /api/v1/users et GET /api/v1/auth/me', async () => {
      // Arrange
      const expiredToken = store.createAuthSession(alexId, {
        expiresAtMs: Date.now() - 1000,
      });

      // Act
      const meRes = await apiRequest('/api/v1/auth/me', {
        headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=${expiredToken}` },
      });
      const usersRes = await apiRequest('/api/v1/users', {
        headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=${expiredToken}` },
      });

      // Assert
      expect(meRes.status).toBe(401);
      expect(usersRes.status).toBe(401);
    });

    it('GET /api/v1/users retourne les UserSummary des 2 fondateurs sans passwordHash ni timestamps sensibles', async () => {
      // Arrange
      const loginRes = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'alex@socialmanager.local',
          password: 'TrackStudio2026!',
        }),
      });
      const token = extractTestAuthToken(loginRes.headers.get('set-cookie'));
      if (!token) {
        throw new Error('Expected session token');
      }

      // Act
      const usersRes = await apiRequest('/api/v1/users', {
        headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=${token}` },
      });
      const rawText = await usersRes.text();
      const body = JSON.parse(rawText) as ApiListResponse<UserSummary>;

      // Assert
      expect(usersRes.status).toBe(200);
      expect(rawText).not.toContain('passwordHash');
      expect(body.meta).toEqual({ total: 2, page: 1, limit: 20 });
      expect(body.data.map((u) => u.email).sort()).toEqual([
        'alex@socialmanager.local',
        'hugo@socialmanager.local',
      ]);
      for (const summary of body.data) {
        expect(Object.keys(summary).sort()).toEqual([
          'avatarColor',
          'email',
          'id',
          'name',
          'role',
        ]);
      }
    });

    it('POST /api/v1/auth/logout est idempotent sans cookie et ne révoque que la session courante', async () => {
      // Arrange: 2 active sessions
      const login1 = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'alex@socialmanager.local',
          password: 'TrackStudio2026!',
        }),
      });
      const login2 = await apiRequest('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: 'alex@socialmanager.local',
          password: 'TrackStudio2026!',
        }),
      });

      const token1 = extractTestAuthToken(login1.headers.get('set-cookie'));
      const token2 = extractTestAuthToken(login2.headers.get('set-cookie'));
      if (!token1 || !token2) {
        throw new Error('Expected both session tokens');
      }

      // Act 1: Idempotent logout without cookie
      const anonLogout = await apiRequest('/api/v1/auth/logout', { method: 'POST' });
      expect(anonLogout.status).toBe(204);
      expect(await anonLogout.text()).toBe('');
      expect(anonLogout.headers.get('set-cookie')).toContain('Max-Age=0');

      // Act 2: Logout session 1 only
      const logout1 = await apiRequest('/api/v1/auth/logout', {
        method: 'POST',
        headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=${token1}` },
      });

      // Assert: token1 revoked & HTTP 401, token2 still valid HTTP 200
      expect(logout1.status).toBe(204);
      expect(logout1.headers.get('set-cookie')).toContain(`${TEST_AUTH_COOKIE_NAME}=;`);
      expect(logout1.headers.get('set-cookie')).toContain('Max-Age=0');

      const meWithRevoked = await apiRequest('/api/v1/auth/me', {
        headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=${token1}` },
      });
      const meWithActive = await apiRequest('/api/v1/auth/me', {
        headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=${token2}` },
      });

      expect(meWithRevoked.status).toBe(401);
      expect(meWithActive.status).toBe(200);

      const remaining = store.listAuthSessions();
      expect(remaining).toHaveLength(1);
      expect(remaining[0]?.token).toBe(token2);
    });
  });
});
