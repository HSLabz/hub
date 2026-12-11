import { defineEventHandler } from 'h3';
import { useServerServices } from '../utils/services';
import { getServerSupabase, hasSupabaseAuthCookie } from '../utils/supabase';

export default defineEventHandler(async (event) => {
  event.context.user = null;

  const path = (event.path || '').split('?')[0] ?? '';
  if (path === '/api/v1/health') {
    return;
  }

  if (!hasSupabaseAuthCookie(event)) {
    return;
  }

  try {
    const supabase = getServerSupabase(event);
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      event.context.user = null;
      return;
    }

    const { userRepository } = useServerServices(event);
    const profile = await userRepository.findById(data.user.id);
    event.context.user = profile;
  } catch (error: unknown) {
    console.error('[Auth Middleware] Failed to resolve Supabase session:', error);
    event.context.user = null;
  }
});
