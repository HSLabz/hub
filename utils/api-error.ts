import type { ApiErrorCode, ApiErrorDetail, ApiErrorResponse } from '#shared/types/api';

export type NormalizedErrorCode = ApiErrorCode | 'NETWORK_ERROR' | 'UNKNOWN_ERROR';

export interface NormalizedApiError {
  statusCode: number;
  code: NormalizedErrorCode;
  message: string;
  details: ApiErrorDetail[];
  fieldErrors: Record<string, string>;
}

const API_ERROR_CODES: readonly ApiErrorCode[] = [
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'RESOURCE_NOT_FOUND',
  'CONFLICT',
  'INTERNAL_SERVER_ERROR',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function parseApiErrorCode(value: unknown): ApiErrorCode | null {
  if (typeof value !== 'string') {
    return null;
  }
  return API_ERROR_CODES.find((code) => code === value) ?? null;
}

function parseErrorDetails(value: unknown): ApiErrorDetail[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const parsed: ApiErrorDetail[] = [];
  for (const item of value) {
    if (!isRecord(item)) {
      continue;
    }
    if (typeof item.field !== 'string' || typeof item.message !== 'string') {
      continue;
    }
    const detail: ApiErrorDetail = {
      field: item.field,
      message: item.message,
    };
    if (typeof item.code === 'string') {
      detail.code = item.code;
    }
    parsed.push(detail);
  }
  return parsed;
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
  if (!isRecord(value) || !isRecord(value.error)) {
    return false;
  }

  return (
    parseApiErrorCode(value.error.code) !== null &&
    typeof value.error.message === 'string' &&
    Array.isArray(value.error.details)
  );
}

export function extractFieldErrors(details: readonly ApiErrorDetail[]): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const detail of details) {
    if (detail.field && !(detail.field in fieldErrors)) {
      fieldErrors[detail.field] = detail.message;
    }
  }
  return fieldErrors;
}

export class ApiClientError extends Error {
  readonly normalized: NormalizedApiError;
  readonly statusCode: number;
  readonly code: NormalizedErrorCode;
  readonly details: ApiErrorDetail[];
  readonly fieldErrors: Record<string, string>;

  constructor(normalized: NormalizedApiError) {
    super(normalized.message);
    this.name = 'ApiClientError';
    this.normalized = normalized;
    this.statusCode = normalized.statusCode;
    this.code = normalized.code;
    this.details = normalized.details;
    this.fieldErrors = normalized.fieldErrors;
  }
}

function extractStatusCode(errorRecord: Record<string, unknown>): number {
  if (typeof errorRecord.statusCode === 'number') {
    return errorRecord.statusCode;
  }
  if (typeof errorRecord.status === 'number') {
    return errorRecord.status;
  }
  if (isRecord(errorRecord.response) && typeof errorRecord.response.status === 'number') {
    return errorRecord.response.status;
  }
  return 0;
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (error instanceof ApiClientError) {
    return error.normalized;
  }

  if (isRecord(error) && error.cause instanceof ApiClientError) {
    return error.cause.normalized;
  }

  if (isRecord(error)) {
    const statusCode = extractStatusCode(error);
    const data = error.data;

    if (isApiErrorResponse(data)) {
      const details = parseErrorDetails(data.error.details);
      return {
        statusCode: statusCode || 500,
        code: data.error.code,
        message: data.error.message,
        details,
        fieldErrors: extractFieldErrors(details),
      };
    }

    if (statusCode === 0 && error instanceof Error) {
      return {
        statusCode: 0,
        code: 'NETWORK_ERROR',
        message: 'Impossible de contacter le serveur. Vérifiez votre connexion.',
        details: [],
        fieldErrors: {},
      };
    }

    if (error instanceof Error && error.message) {
      return {
        statusCode: statusCode || 500,
        code: 'UNKNOWN_ERROR',
        message: error.message,
        details: [],
        fieldErrors: {},
      };
    }
  }

  return {
    statusCode: 500,
    code: 'UNKNOWN_ERROR',
    message: 'Une erreur inattendue est survenue.',
    details: [],
    fieldErrors: {},
  };
}
