import { describe, expect, it } from 'vitest';
import type { ApiErrorResponse } from '#shared/types/api';
import { loginInputSchema } from '#shared/types/auth';
import {
  ApiClientError,
  extractFieldErrors,
  normalizeApiError,
} from '../../utils/api-error';

describe('Front-End utils/api-error & loginInputSchema', () => {
  describe('extractFieldErrors', () => {
    it('mappe chaque champ sur son premier message et ignore les champs vides', () => {
      // Arrange
      const details = [
        { field: 'email', message: 'Email requis', code: 'too_small' },
        { field: 'email', message: 'Format invalide', code: 'invalid_string' },
        { field: 'password', message: 'Mot de passe requis', code: 'too_small' },
        { field: '', message: 'Erreur ignorée' },
      ];

      // Act
      const result = extractFieldErrors(details);

      // Assert
      expect(result).toEqual({
        email: 'Email requis',
        password: 'Mot de passe requis',
      });
    });

    it('retourne un objet vide pour une liste de détails vide', () => {
      // Act & Assert
      expect(extractFieldErrors([])).toEqual({});
    });
  });

  describe('ApiClientError & normalizeApiError', () => {
    it('retourne directement normalized lorsque l’erreur est déjà une ApiClientError ou encapsulée dans cause', () => {
      // Arrange
      const clientErr = new ApiClientError({
        statusCode: 401,
        code: 'UNAUTHORIZED',
        message: 'Authentification requise.',
        details: [],
        fieldErrors: {},
      });
      const asyncDataWrapped = { cause: clientErr };

      // Act
      const direct = normalizeApiError(clientErr);
      const unwrapped = normalizeApiError(asyncDataWrapped);

      // Assert
      expect(clientErr).toBeInstanceOf(Error);
      expect(clientErr).toBeInstanceOf(ApiClientError);
      expect(direct).toBe(clientErr.normalized);
      expect(unwrapped).toBe(clientErr.normalized);
    });

    it('normalise une réponse d’erreur API structurée via statusCode, status ou response.status', () => {
      // Arrange
      const apiPayload: ApiErrorResponse = {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Les données soumises sont invalides.',
          details: [
            { field: 'email', message: "Format d'email invalide", code: 'invalid_string' },
            { field: 'password', message: 'Le mot de passe est requis', code: 'too_small' },
          ],
        },
      };

      const errViaStatusCode = { statusCode: 400, data: apiPayload };
      const errViaStatus = { status: 400, data: apiPayload };
      const errViaResponse = { response: { status: 400 }, data: apiPayload };

      // Act & Assert
      for (const candidate of [errViaStatusCode, errViaStatus, errViaResponse]) {
        const normalized = normalizeApiError(candidate);
        expect(normalized).toEqual({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Les données soumises sont invalides.',
          details: apiPayload.error.details,
          fieldErrors: {
            email: "Format d'email invalide",
            password: 'Le mot de passe est requis',
          },
        });
      }
    });

    it('ignore les éléments malformés dans error.details tout en conservant les détails valides', () => {
      // Arrange
      const malformedPayload = {
        statusCode: 400,
        data: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Données invalides',
            details: [
              null,
              42,
              { field: 'email' },
              { field: 'password', message: 'Trop court', code: 123 },
            ],
          },
        },
      };

      // Act
      const normalized = normalizeApiError(malformedPayload);

      // Assert
      expect(normalized.details).toEqual([{ field: 'password', message: 'Trop court' }]);
      expect(normalized.fieldErrors).toEqual({ password: 'Trop court' });
    });

    it('retourne NETWORK_ERROR (status 0) pour une Error sans code HTTP', () => {
      // Arrange
      const networkError = new TypeError('Failed to fetch');

      // Act
      const normalized = normalizeApiError(networkError);

      // Assert
      expect(normalized).toEqual({
        statusCode: 0,
        code: 'NETWORK_ERROR',
        message: 'Impossible de contacter le serveur. Vérifiez votre connexion.',
        details: [],
        fieldErrors: {},
      });
    });

    it('retourne UNKNOWN_ERROR avec statusCode HTTP pour une Error HTTP sans payload API conforme', () => {
      // Arrange
      const gatewayError = Object.assign(new Error('Bad Gateway'), {
        statusCode: 502,
        data: '<html>502 Bad Gateway</html>',
      });

      // Act
      const normalized = normalizeApiError(gatewayError);

      // Assert
      expect(normalized).toEqual({
        statusCode: 502,
        code: 'UNKNOWN_ERROR',
        message: 'Bad Gateway',
        details: [],
        fieldErrors: {},
      });
    });

    it('retourne UNKNOWN_ERROR si error.code n’appartient pas au contrat ApiErrorCode', () => {
      // Arrange
      const unknownCodeErr = Object.assign(new Error('Upstream custom error'), {
        statusCode: 422,
        data: {
          error: {
            code: 'CUSTOM_UNKNOWN_CODE',
            message: 'Unprocessable',
            details: [],
          },
        },
      });

      // Act
      const normalized = normalizeApiError(unknownCodeErr);

      // Assert
      expect(normalized).toEqual({
        statusCode: 422,
        code: 'UNKNOWN_ERROR',
        message: 'Upstream custom error',
        details: [],
        fieldErrors: {},
      });
    });

    it('retourne un fallback UNKNOWN_ERROR 500 pour les valeurs primitives ou nulles', () => {
      // Act & Assert
      for (const unknownVal of [null, undefined, 'boom', 500, {}]) {
        expect(normalizeApiError(unknownVal)).toEqual({
          statusCode: 500,
          code: 'UNKNOWN_ERROR',
          message: 'Une erreur inattendue est survenue.',
          details: [],
          fieldErrors: {},
        });
      }
    });
  });

  describe('loginInputSchema validation Front-End', () => {
    it('trim et met en minuscules un email valide sans altérer les espaces du mot de passe', () => {
      // Act
      const parsed = loginInputSchema.safeParse({
        email: '  ALEX@SocialManager.LOCAL  ',
        password: '  TrackStudio2026!  ',
      });

      // Assert
      expect(parsed.success).toBe(true);
      if (parsed.success) {
        expect(parsed.data).toEqual({
          email: 'alex@socialmanager.local',
          password: '  TrackStudio2026!  ',
        });
      }
    });

    it('produit les messages d’erreur attendus pour champs vides, email invalide et mot de passe > 128 caractères', () => {
      // Act
      const emptyResult = loginInputSchema.safeParse({ email: '', password: '' });
      const invalidEmailResult = loginInputSchema.safeParse({
        email: 'alex.socialmanager',
        password: 'ok',
      });
      const longPasswordResult = loginInputSchema.safeParse({
        email: 'alex@socialmanager.local',
        password: 'x'.repeat(129),
      });

      // Assert
      expect(emptyResult.success).toBe(false);
      if (!emptyResult.success) {
        const flattened = emptyResult.error.flatten().fieldErrors;
        expect(flattened.email?.[0]).toBe("L'email est requis");
        expect(flattened.password?.[0]).toBe('Le mot de passe est requis');
      }

      expect(invalidEmailResult.success).toBe(false);
      if (!invalidEmailResult.success) {
        expect(invalidEmailResult.error.flatten().fieldErrors.email?.[0]).toBe(
          "Format d'email invalide",
        );
      }

      expect(longPasswordResult.success).toBe(false);
      if (!longPasswordResult.success) {
        expect(longPasswordResult.error.flatten().fieldErrors.password?.[0]).toBe(
          'Le mot de passe ne doit pas dépasser 128 caractères',
        );
      }
    });
  });
});
