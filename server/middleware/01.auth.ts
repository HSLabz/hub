import { defineEventHandler } from 'h3';
import type { AuthUser } from '#shared/types/auth';
import { useServerServices } from '../utils/services';
import { getServerSupabase, hasSupabaseAuthCookie } from '../utils/supabase';

const PROFILE_CACHE_TTL_MS = 60_000;
const profileCache = new Map<string, { profile: AuthUser; expiresAt: number }>();

function getCachedProfile(userId: string): AuthUser | null {
  const entry = profileCache.get(userId);
  if (!entry) {
    return null;
  }
  if (entry.expiresAt <= Date.now()) {
    profileCache.delete(userId);
    return null;
  }
  return entry.profile;
}

function setCachedProfile(userId: string, profile: AuthUser): void {
  if (profileCache.size >= 50) {
    profileCache.clear();
  }
  profileCache.set(userId, {
    profile,
    expiresAt: Date.now() + PROFILE_CACHE_TTL_MS,
  });
}

export default defineEventHandler(async (event) => {
  event.context.user = null;

  const path = (event.path || '').split('?')[0] ?? '';
  if (path === '/api/v1/health') {
    return;
  }

  if (!hasSupabaseAuthCookie(event)) {
    return;
  }

  const isInjectedTestClient = Boolean(event.context.supabase);

  try {
    const supabase = getServerSupabase(event);
    const { data, error } = await supabase.auth.getClaims();
    const userId = typeof data?.claims?.sub === 'string' ? data.claims.sub : null;

    if (error || !userId) {
      event.context.user = null;
      return;
    }

    if (!isInjectedTestClient) {
      const cached = getCachedProfile(userId);
      if (cached) {
        event.context.user = cached;
        return;
      }
    }

    const { userRepository } = useServerServices(event);
    const profile = await userRepository.findById(userId);
    if (profile && !isInjectedTestClient) {
      setCachedProfile(userId, profile);
    }
    event.context.user = profile;
  } catch (error: unknown) {
    console.error('[Auth Middleware] Failed to resolve Supabase session:', error);
    event.context.user = null;
  }
});
