import {
  createError,
  getValidatedQuery,
  getValidatedRouterParams,
  readValidatedBody,
  type H3Event,
} from 'h3';
import { z, type ZodType, type ZodTypeDef } from 'zod';
import { AppError, notFoundError, validationError, zodErrorToDetails } from './api-error';

export const idParamSchema = z.object({
  id: z.string().uuid('Identifiant UUID invalide'),
});

export const sessionShotParamsSchema = z.object({
  id: z.string().uuid('Identifiant de séance UUID invalide'),
  shotId: z.string().uuid('Identifiant de plan UUID invalide'),
});

export const sessionGearCheckParamsSchema = z.object({
  id: z.string().uuid('Identifiant de séance UUID invalide'),
  checkId: z.string().uuid('Identifiant de matériel UUID invalide'),
});

function statusToHttpText(statusCode: number): string {
  switch (statusCode) {
    case 400:
      return 'Bad Request';
    case 401:
      return 'Unauthorized';
    case 403:
      return 'Forbidden';
    case 404:
      return 'Not Found';
    case 409:
      return 'Conflict';
    default:
      return 'Internal Server Error';
  }
}

export function toH3Error(error: AppError) {
  return createError({
    statusCode: error.statusCode,
    statusMessage: statusToHttpText(error.statusCode),
    message: error.message,
    data: {
      code: error.code,
      message: error.message,
      details: error.details,
    },
  });
}

export function rethrowH3Error(error: unknown): never {
  if (error instanceof AppError) {
    throw toH3Error(error);
  }
  throw error;
}

/**
 * Validates the JSON request body against a Zod schema using H3's `readValidatedBody`,
 * throwing a standardized `400 VALIDATION_ERROR` with per-field details on failure.
 */
export async function readValidatedSchemaBody<
  TOutput,
  TDef extends ZodTypeDef = ZodTypeDef,
  TInput = TOutput,
>(event: H3Event, schema: ZodType<TOutput, TDef, TInput>): Promise<TOutput> {
  const parsed = await readValidatedBody(event, (rawBody: unknown) =>
    schema.safeParse(rawBody ?? {}),
  );

  if (!parsed.success) {
    throw toH3Error(validationError(zodErrorToDetails(parsed.error)));
  }

  return parsed.data;
}

/**
 * Validates URL query parameters against a Zod schema using H3's `getValidatedQuery`,
 * throwing a standardized `400 VALIDATION_ERROR` with per-field details on failure.
 */
export async function getValidatedSchemaQuery<
  TOutput,
  TDef extends ZodTypeDef = ZodTypeDef,
  TInput = TOutput,
>(event: H3Event, schema: ZodType<TOutput, TDef, TInput>): Promise<TOutput> {
  const parsed = await getValidatedQuery(event, (rawQuery: unknown) =>
    schema.safeParse(rawQuery ?? {}),
  );

  if (!parsed.success) {
    throw toH3Error(validationError(zodErrorToDetails(parsed.error)));
  }

  return parsed.data;
}

/**
 * Validates route parameters against a Zod schema using H3's `getValidatedRouterParams`,
 * throwing a standardized `400 VALIDATION_ERROR` with per-field details on failure.
 */
export async function getValidatedSchemaParams<
  TOutput,
  TDef extends ZodTypeDef = ZodTypeDef,
  TInput = TOutput,
>(event: H3Event, schema: ZodType<TOutput, TDef, TInput>): Promise<TOutput> {
  const parsed = await getValidatedRouterParams(event, (rawParams: unknown) =>
    schema.safeParse(rawParams ?? {}),
  );

  if (!parsed.success) {
    throw toH3Error(validationError(zodErrorToDetails(parsed.error)));
  }

  return parsed.data;
}

/**
 * Throws a standardized `404 RESOURCE_NOT_FOUND` HTTP error for unmatched `/api` routes.
 */
export function throwApiNotFound(): never {
  throw toH3Error(notFoundError('Route API introuvable.'));
}
