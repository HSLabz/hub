import { createApp, createError, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import type { ApiErrorResponse } from '#shared/types/api';
import errorHandler from '../../server/error';
import {
  AppError,
  conflictError,
  forbiddenError,
  internalServerError,
  normalizeErrorToApiResponse,
  notFoundError,
  unauthorizedError,
  validationError,
  zodErrorToDetails,
} from '../../server/utils/api-error';
import {
  sendCreated,
  sendEmptyNoContent,
  sendList,
  sendOk,
} from '../../server/utils/api-response';
import { readValidatedSchemaBody, toH3Error } from '../../server/utils/validation';

describe('server api-error, validation, api-response & Nitro errorHandler', () => {
  describe('AppError factories', () => {
    it('construit chaque type d’erreur métier avec le code HTTP et ApiErrorCode attendus', () => {
      // Act
      const valErr = validationError([{ field: 'email', message: 'Invalide', code: 'custom' }]);
      const authErr = unauthorizedError();
      const forbErr = forbiddenError();
      const notFoundErr = notFoundError();
      const confErr = conflictError();
      const intErr = internalServerError();

      // Assert
      expect(valErr).toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR' });
      expect(valErr.details).toEqual([{ field: 'email', message: 'Invalide', code: 'custom' }]);
      expect(authErr).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED', details: [] });
      expect(forbErr).toMatchObject({ statusCode: 403, code: 'FORBIDDEN', details: [] });
      expect(notFoundErr).toMatchObject({
        statusCode: 404,
        code: 'RESOURCE_NOT_FOUND',
        details: [],
      });
      expect(confErr).toMatchObject({ statusCode: 409, code: 'CONFLICT', details: [] });
      expect(intErr).toMatchObject({
        statusCode: 500,
        code: 'INTERNAL_SERVER_ERROR',
        details: [],
      });
    });

    it('transforme les issues Zod imbriquées et racines en ApiErrorDetail[]', () => {
      // Arrange
      const nestedSchema = z.object({
        user: z.object({
          email: z.string().email('Email invalide'),
        }),
      });
      const rootSchema = z.object({ name: z.string() });

      const nestedResult = nestedSchema.safeParse({ user: { email: 'bad' } });
      const rootResult = rootSchema.safeParse(['not-an-object']);

      if (nestedResult.success || rootResult.success) {
        throw new Error('Expected schemas to fail');
      }

      // Act
      const nestedDetails = zodErrorToDetails(nestedResult.error);
      const rootDetails = zodErrorToDetails(rootResult.error);

      // Assert
      expect(nestedDetails).toEqual([
        expect.objectContaining({
          field: 'user.email',
          message: 'Email invalide',
        }),
      ]);
      expect(rootDetails).toEqual([
        expect.objectContaining({
          field: 'body',
        }),
      ]);
    });
  });

  describe('normalizeErrorToApiResponse', () => {
    it('normalise directement une AppError sans altérer ses détails', () => {
      // Arrange
      const err = conflictError('Email déjà utilisé.');

      // Act
      const result = normalizeErrorToApiResponse(err);

      // Assert
      expect(result).toEqual({
        statusCode: 409,
        body: {
          error: {
            code: 'CONFLICT',
            message: 'Email déjà utilisé.',
            details: [],
          },
        },
      });
    });

    it('normalise une ZodError directe et une ZodError encapsulée dans H3Error.cause ou H3Error.data', () => {
      // Arrange
      const parsed = z.object({ email: z.string().email('Email invalide') }).safeParse({
        email: 'nope',
      });
      if (parsed.success) {
        throw new Error('Expected validation error');
      }

      const wrappedInCause = createError({ statusCode: 400, cause: parsed.error });
      const wrappedInData = createError({ statusCode: 400, data: parsed.error });

      // Act
      const directResult = normalizeErrorToApiResponse(parsed.error);
      const causeResult = normalizeErrorToApiResponse(wrappedInCause);
      const dataResult = normalizeErrorToApiResponse(wrappedInData);

      // Assert
      for (const res of [directResult, causeResult, dataResult]) {
        expect(res.statusCode).toBe(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
        expect(res.body.error.details).toEqual([
          expect.objectContaining({
            field: 'email',
            message: 'Email invalide',
          }),
        ]);
      }
    });

    it('normalise une H3Error avec cause AppError', () => {
      // Arrange
      const wrapped = createError({
        statusCode: 403,
        cause: forbiddenError('Action réservée au duo.'),
      });

      // Act
      const result = normalizeErrorToApiResponse(wrapped);

      // Assert
      expect(result).toEqual({
        statusCode: 403,
        body: {
          error: {
            code: 'FORBIDDEN',
            message: 'Action réservée au duo.',
            details: [],
          },
        },
      });
    });

    it('remplace le message H3 "Cannot find any path" en 404 RESOURCE_NOT_FOUND propre', () => {
      // Arrange
      const h3NotFound = createError({
        statusCode: 404,
        message: 'Cannot find any path matching /api/v1/route-inexistante.',
      });

      // Act
      const result = normalizeErrorToApiResponse(h3NotFound);

      // Assert
      expect(result).toEqual({
        statusCode: 404,
        body: {
          error: {
            code: 'RESOURCE_NOT_FOUND',
            message: 'Endpoint API introuvable.',
            details: [],
          },
        },
      });
    });

    it('masque tout détail sensible sur les erreurs 500 et les valeurs primitives inconnues', () => {
      // Arrange
      const dbLeakError = new Error('SQLITE_ERROR: table secret_tokens has no column x');
      const h3Crash = createError({ statusCode: 503, message: 'INTERNAL_SECRET_REASON' });

      // Act
      const fromError = normalizeErrorToApiResponse(dbLeakError);
      const fromH3 = normalizeErrorToApiResponse(h3Crash);
      const fromNull = normalizeErrorToApiResponse(null);
      const fromString = normalizeErrorToApiResponse('RAW_SECRET_CRASH');

      // Assert
      for (const res of [fromError, fromH3, fromNull, fromString]) {
        expect(res.statusCode).toBe(500);
        expect(res.body).toEqual({
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Une erreur interne est survenue.',
            details: [],
          },
        });
      }
    });
  });

  describe('HTTP integration: server/error.ts, api-response.ts & validation.ts', () => {
    it('formate les réponses succès (200/201/list/204), validation Zod et erreurs /api/** avec en-têtes sécurisés', async () => {
      // Arrange
      const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const defaultHandlerSpy = vi.fn(() => ({
        status: 404,
        statusText: 'Not Found',
        headers: { 'content-type': 'text/html; charset=utf-8' },
        body: '<html>404 Page</html>',
      }));

      const itemSchema = z.object({
        title: z.string().trim().min(2, 'Titre trop court'),
      });

      const app = createApp({
        onError: async (error, event) => {
          await errorHandler(error, event, { defaultHandler: defaultHandlerSpy });
        },
      });

      const router = createRouter();
      router.get(
        '/api/v1/test-ok',
        defineEventHandler((event) => sendOk(event, { ok: true })),
      );
      router.post(
        '/api/v1/test-created',
        defineEventHandler(async (event) => {
          const input = await readValidatedSchemaBody(event, itemSchema);
          return sendCreated(event, input);
        }),
      );
      router.get(
        '/api/v1/test-list',
        defineEventHandler((event) =>
          sendList(event, [{ id: '1' }], { total: 1, page: 1, limit: 20 }),
        ),
      );
      router.delete(
        '/api/v1/test-empty',
        defineEventHandler((event) => {
          sendEmptyNoContent(event);
        }),
      );
      router.get(
        '/api/v1/test-app-error',
        defineEventHandler(() => {
          throw toH3Error(conflictError('Ressource en conflit'));
        }),
      );
      app.use(router);

      const handle = toWebHandler(app);

      try {
        // Act & Assert: sendOk
        const okRes = await handle(new Request('http://localhost/api/v1/test-ok'));
        expect(okRes.status).toBe(200);
        expect(await okRes.json()).toEqual({ data: { ok: true } });

        // Act & Assert: sendCreated + Zod trim
        const createdRes = await handle(
          new Request('http://localhost/api/v1/test-created', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ title: '  Séance VMA  ' }),
          }),
        );
        expect(createdRes.status).toBe(201);
        expect(await createdRes.json()).toEqual({ data: { title: 'Séance VMA' } });

        // Act & Assert: empty body on readValidatedSchemaBody -> 400 VALIDATION_ERROR
        const invalidRes = await handle(
          new Request('http://localhost/api/v1/test-created', {
            method: 'POST',
          }),
        );
        const invalidBody = (await invalidRes.json()) as ApiErrorResponse;
        expect(invalidRes.status).toBe(400);
        expect(invalidRes.headers.get('content-type')).toContain('application/json');
        expect(invalidRes.headers.get('x-content-type-options')).toBe('nosniff');
        expect(invalidBody.error.code).toBe('VALIDATION_ERROR');
        expect(invalidBody.error.details[0]?.field).toBe('title');

        // Act & Assert: sendList
        const listRes = await handle(new Request('http://localhost/api/v1/test-list'));
        expect(listRes.status).toBe(200);
        expect(await listRes.json()).toEqual({
          data: [{ id: '1' }],
          meta: { total: 1, page: 1, limit: 20 },
        });

        // Act & Assert: sendEmptyNoContent
        const noContentRes = await handle(
          new Request('http://localhost/api/v1/test-empty', { method: 'DELETE' }),
        );
        expect(noContentRes.status).toBe(204);
        expect(await noContentRes.text()).toBe('');

        // Act & Assert: API route with query string returns JSON error
        const notFoundApiRes = await handle(
          new Request('http://localhost/api/v1/missing?foo=bar'),
        );
        const notFoundApiBody = (await notFoundApiRes.json()) as ApiErrorResponse;
        expect(notFoundApiRes.status).toBe(404);
        expect(notFoundApiBody.error.code).toBe('RESOURCE_NOT_FOUND');
        expect(defaultHandlerSpy).not.toHaveBeenCalled();

        // Act & Assert: Conflict AppError
        const conflictRes = await handle(new Request('http://localhost/api/v1/test-app-error'));
        expect(conflictRes.status).toBe(409);
        expect((await conflictRes.json()) as ApiErrorResponse).toEqual({
          error: {
            code: 'CONFLICT',
            message: 'Ressource en conflit',
            details: [],
          },
        });

        // Act & Assert: Non-API route (/apiary should NOT be treated as /api/) delegates to defaultHandler
        const nonApiRes = await handle(new Request('http://localhost/apiary'));
        expect(nonApiRes.status).toBe(404);
        expect(await nonApiRes.text()).toBe('<html>404 Page</html>');
        expect(defaultHandlerSpy).toHaveBeenCalledTimes(1);
      } finally {
        consoleErrorSpy.mockRestore();
      }
    });
  });
});
