import { sendNoContent, setResponseStatus, type H3Event } from 'h3';
import type { ApiListResponse, ApiResponse, PaginationMeta } from '#shared/types/api';

export function sendOk<T>(event: H3Event, data: T): ApiResponse<T> {
  setResponseStatus(event, 200);
  return { data };
}

export function sendCreated<T>(event: H3Event, data: T): ApiResponse<T> {
  setResponseStatus(event, 201);
  return { data };
}

export function sendList<T>(
  event: H3Event,
  data: T[],
  meta: PaginationMeta,
): ApiListResponse<T> {
  setResponseStatus(event, 200);
  return { data, meta };
}

export function sendEmptyNoContent(event: H3Event): void {
  sendNoContent(event, 204);
}
