import type { HealthStatus } from '#shared/types/api';
import { internalServerError } from '../utils/api-error';
import type { AppSupabaseClient } from '../utils/supabase';

export interface HealthServiceDeps {
  supabase?: AppSupabaseClient;
  checkDatabase?: () => Promise<void>;
}

export function createHealthService(deps: HealthServiceDeps) {
  const checkDatabase =
    deps.checkDatabase ??
    (async () => {
      if (!deps.supabase) {
        throw new Error('Missing Supabase client for health check.');
      }
      const { error } = await deps.supabase.rpc('ping');
      if (error) {
        throw error;
      }
    });

  return {
    async getHealthStatus(version = '0.1.0'): Promise<HealthStatus> {
      try {
        await checkDatabase();
      } catch {
        throw internalServerError('La base de données est inaccessible.');
      }

      return {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
        version,
      };
    },
  };
}

export type HealthService = ReturnType<typeof createHealthService>;
