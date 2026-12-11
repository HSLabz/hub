import type { AuthUser } from '#shared/types/auth';
import type { ServerServices } from '../utils/services';
import type { AppSupabaseClient } from '../utils/supabase';

declare module 'h3' {
  interface H3EventContext {
    user?: AuthUser | null;
    supabase?: AppSupabaseClient;
    services?: ServerServices;
  }
}

export {};
