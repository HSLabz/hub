import { ApiClientError, normalizeApiError } from '~/utils/api-error';

export type ApiQueryValue = string | number | boolean | null | undefined;
export type ApiQueryParams = Record<string, ApiQueryValue>;

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: Record<string, unknown> | object | FormData;
  query?: ApiQueryParams;
  headers?: Record<string, string>;
}

const API_BASE_PREFIX = '/api/v1';

function normalizeApiPath(path: string): string {
  if (path.startsWith('/api/')) {
    return path;
  }
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_PREFIX}${cleanPath}`;
}

function sanitizeQuery(query?: ApiQueryParams): Record<string, string | number | boolean> | undefined {
  if (!query) {
    return undefined;
  }

  const sanitized: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null) {
      sanitized[key] = value;
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

export function useApi() {
  const fetcher = import.meta.server ? useRequestFetch() : $fetch;

  async function request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    const targetUrl = normalizeApiPath(path);
    const cleanedQuery = sanitizeQuery(options.query);

    try {
      return await fetcher<T>(targetUrl, {
        method: options.method ?? 'GET',
        body: options.body,
        query: cleanedQuery,
        headers: options.headers,
      });
    } catch (error: unknown) {
      throw new ApiClientError(normalizeApiError(error));
    }
  }

  function get<T>(path: string, query?: ApiQueryParams): Promise<T> {
    return request<T>(path, { method: 'GET', query });
  }

  function post<TResponse, TBody extends object = Record<string, unknown>>(
    path: string,
    body?: TBody,
  ): Promise<TResponse> {
    return request<TResponse>(path, { method: 'POST', body });
  }

  function put<TResponse, TBody extends object = Record<string, unknown>>(
    path: string,
    body?: TBody,
  ): Promise<TResponse> {
    return request<TResponse>(path, { method: 'PUT', body });
  }

  function patch<TResponse, TBody extends object = Record<string, unknown>>(
    path: string,
    body?: TBody,
  ): Promise<TResponse> {
    return request<TResponse>(path, { method: 'PATCH', body });
  }

  function del<TResponse = void>(path: string): Promise<TResponse> {
    return request<TResponse>(path, { method: 'DELETE' });
  }

  return {
    request,
    get,
    post,
    put,
    patch,
    del,
  };
}
