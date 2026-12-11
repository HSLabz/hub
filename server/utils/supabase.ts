import {
  createServerClient,
  parseCookieHeader,
  serializeCookieHeader,
  type CookieOptions,
} from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { appendHeader, getHeader, setResponseHeader, type H3Event } from 'h3';
import { useRuntimeConfig } from 'nitropack/runtime';
import type { Database } from '#shared/types/database';

export type AppSupabaseClient = SupabaseClient<Database>;

const SUPABASE_COOKIE_PREFIX = 'sb-';

/**
 * Checks whether the incoming request carries at least one Supabase auth cookie (`sb-*`).
 * Allows anonymous requests to skip `supabase.auth.getUser()` network validation.
 */
export function hasSupabaseAuthCookie(event: H3Event): boolean {
  const rawCookie = getHeader(event, 'cookie');
  if (!rawCookie) {
    return false;
  }

  const parsed = parseCookieHeader(rawCookie);
  return parsed.some(
    (cookie) => cookie.name.startsWith(SUPABASE_COOKIE_PREFIX) && cookie.value.length > 0,
  );
}

/**
 * Returns a request-scoped Supabase SSR client bound to H3 cookies and memoized on `event.context.supabase`.
 * Always uses the public publishable key so PostgreSQL RLS policies are strictly enforced.
 */
export function getServerSupabase(event: H3Event): AppSupabaseClient {
  if (event.context.supabase) {
    return event.context.supabase;
  }

  const config = useRuntimeConfig(event);
  const supabaseUrl = config.public?.supabaseUrl;
  const supabasePublishableKey = config.public?.supabasePublishableKey;

  if (!supabaseUrl || !supabasePublishableKey) {
    throw new Error(
      'Missing Supabase runtime configuration (NUXT_PUBLIC_SUPABASE_URL / NUXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).',
    );
  }

  const secureCookie = Boolean(config.sessionCookieSecure);

  const client = createServerClient<Database>(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return parseCookieHeader(getHeader(event, 'cookie') ?? '');
      },
      setAll(
        cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>,
        headers?: Record<string, string>,
      ) {
        for (const { name, value, options } of cookiesToSet) {
          appendHeader(
            event,
            'Set-Cookie',
            serializeCookieHeader(name, value, {
              ...options,
              httpOnly: true,
              sameSite: 'lax',
              path: '/',
              secure: secureCookie,
            }),
          );
        }

        if (headers) {
          for (const [key, value] of Object.entries(headers)) {
            setResponseHeader(event, key as Parameters<typeof setResponseHeader>[1], value);
          }
        }
      },
    },
  });

  event.context.supabase = client;
  return client;
}
