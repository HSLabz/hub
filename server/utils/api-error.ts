import type { ZodError } from 'zod';
import type { ApiErrorCode, ApiErrorDetail, ApiErrorResponse } from '#shared/types/api';

/**
 * Pure domain/application error decoupled from HTTP transport details.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details: ApiErrorDetail[];

  constructor(params: {
    statusCode: number;
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
  }) {
    super(params.message);
    this.name = 'AppError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.details = params.details ?? [];
  }
}

export function validationError(
  details: ApiErrorDetail[],
  message = 'Les données soumises sont invalides.',
): AppError {
  return new AppError({
    statusCode: 400,
    code: 'VALIDATION_ERROR',
    message,
    details,
  });
}

export function unauthorizedError(message = 'Authentification requise.'): AppError {
  return new AppError({
    statusCode: 401,
    code: 'UNAUTHORIZED',
    message,
  });
}

export function forbiddenError(message = 'Accès refusé.'): AppError {
  return new AppError({
    statusCode: 403,
    code: 'FORBIDDEN',
    message,
  });
}

export function notFoundError(message = 'Ressource introuvable.'): AppError {
  return new AppError({
    statusCode: 404,
    code: 'RESOURCE_NOT_FOUND',
    message,
  });
}

export function conflictError(message = 'Conflit avec une ressource existante.'): AppError {
  return new AppError({
    statusCode: 409,
    code: 'CONFLICT',
    message,
  });
}

export function internalServerError(message = 'Une erreur interne est survenue.'): AppError {
  return new AppError({
    statusCode: 500,
    code: 'INTERNAL_SERVER_ERROR',
    message,
  });
}

export function zodErrorToDetails(error: ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : 'body',
    message: issue.message,
    code: issue.code,
  }));
}

interface UnknownH3ErrorShape {
  statusCode?: unknown;
  statusMessage?: unknown;
  message?: unknown;
  data?: unknown;
  cause?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isZodErrorLike(value: unknown): value is ZodError {
  return isRecord(value) && Array.isArray(value.issues) && value.name === 'ZodError';
}

function isApiErrorDetail(value: unknown): value is ApiErrorDetail {
  return (
    isRecord(value) &&
    typeof value.field === 'string' &&
    typeof value.message === 'string'
  );
}

function isApiErrorCode(value: unknown): value is ApiErrorCode {
  return (
    value === 'VALIDATION_ERROR' ||
    value === 'UNAUTHORIZED' ||
    value === 'FORBIDDEN' ||
    value === 'RESOURCE_NOT_FOUND' ||
    value === 'CONFLICT' ||
    value === 'INTERNAL_SERVER_ERROR'
  );
}

function statusToDefaultCode(statusCode: number): ApiErrorCode {
  switch (statusCode) {
    case 400:
      return 'VALIDATION_ERROR';
    case 401:
      return 'UNAUTHORIZED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'RESOURCE_NOT_FOUND';
    case 409:
      return 'CONFLICT';
    default:
      return 'INTERNAL_SERVER_ERROR';
  }
}

/**
 * Normalizes any thrown error (AppError, ZodError, H3Error, or unknown)
 * into the strict API error contract `{ error: { code, message, details } }`.
 * Never leaks stack traces or internal database messages on 5xx errors.
 */
export function normalizeErrorToApiResponse(error: unknown): {
  statusCode: number;
  body: ApiErrorResponse;
} {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      body: {
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
        },
      },
    };
  }

  if (isZodErrorLike(error)) {
    return {
      statusCode: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Les données soumises sont invalides.',
          details: zodErrorToDetails(error),
        },
      },
    };
  }

  if (isRecord(error)) {
    const h3Error = error as UnknownH3ErrorShape;

    if (isZodErrorLike(h3Error.cause)) {
      return {
        statusCode: 400,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Les données soumises sont invalides.',
            details: zodErrorToDetails(h3Error.cause),
          },
        },
      };
    }

    if (isZodErrorLike(h3Error.data)) {
      return {
        statusCode: 400,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Les données soumises sont invalides.',
            details: zodErrorToDetails(h3Error.data),
          },
        },
      };
    }

    if (isRecord(h3Error.cause) && h3Error.cause instanceof AppError) {
      return normalizeErrorToApiResponse(h3Error.cause);
    }

    const rawStatus = typeof h3Error.statusCode === 'number' ? h3Error.statusCode : 500;
    const statusCode = rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;

    if (statusCode >= 500) {
      return {
        statusCode: 500,
        body: {
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Une erreur interne est survenue.',
            details: [],
          },
        },
      };
    }

    const dataObj = isRecord(h3Error.data) ? h3Error.data : undefined;
    const code = dataObj && isApiErrorCode(dataObj.code)
      ? dataObj.code
      : statusToDefaultCode(statusCode);
    const details =
      dataObj && Array.isArray(dataObj.details)
        ? dataObj.details.filter(isApiErrorDetail)
        : [];

    const customMessage =
      dataObj && typeof dataObj.message === 'string' && dataObj.message.length > 0
        ? dataObj.message
        : typeof h3Error.message === 'string' && h3Error.message.length > 0
          ? h3Error.message
          : typeof h3Error.statusMessage === 'string' && h3Error.statusMessage.length > 0
            ? h3Error.statusMessage
            : statusCode === 404
              ? 'Ressource introuvable.'
              : 'Requête invalide.';

    return {
      statusCode,
      body: {
        error: {
          code,
          message:
            statusCode === 404 && customMessage.startsWith('Cannot find any path')
              ? 'Endpoint API introuvable.'
              : customMessage,
          details,
        },
      },
    };
  }

  return {
    statusCode: 500,
    body: {
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Une erreur interne est survenue.',
        details: [],
      },
    },
  };
}
