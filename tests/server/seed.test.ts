import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUserRepository } from '../../server/repositories/user.repository';
import { createAuthService } from '../../server/services/auth.service';
import { createHealthService } from '../../server/services/health.service';
import { AppError } from '../../server/utils/api-error';
import type { AppSupabaseClient } from '../../server/utils/supabase';
import { createInMemorySupabaseStore } from '../mocks/supabase-in-memory';

let activeMockAdminClient: AppSupabaseClient | null = null;

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => {
    if (!activeMockAdminClient) {
      throw new Error('Missing mock Supabase admin client for seed test');
    }
    return activeMockAdminClient;
  },
}));

async function runSupabaseSeedScript(adminClient: AppSupabaseClient): Promise<void> {
  activeMockAdminClient = adminClient;
  const previousUrl = process.env.NUXT_PUBLIC_SUPABASE_URL;
  const previousSecret = process.env.SUPABASE_SECRET_KEY;
  process.env.NUXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
  process.env.SUPABASE_SECRET_KEY = 'sb_secret_test_key';

  const consoleInfoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
  try {
    vi.resetModules();
    await import('../../supabase/seed');
    // Allow top-level `main().catch(...)` promise chain in supabase/seed.ts to settle
    await new Promise((resolve) => setTimeout(resolve, 25));
  } finally {
    consoleInfoSpy.mockRestore();
    if (previousUrl === undefined) {
      delete process.env.NUXT_PUBLIC_SUPABASE_URL;
    } else {
      process.env.NUXT_PUBLIC_SUPABASE_URL = previousUrl;
    }
    if (previousSecret === undefined) {
      delete process.env.SUPABASE_SECRET_KEY;
    } else {
      process.env.SUPABASE_SECRET_KEY = previousSecret;
    }
  }
}

describe('supabase/seed.ts idempotence, health ping & missing-profile guard', () => {
  afterEach(() => {
    activeMockAdminClient = null;
    process.exitCode = undefined;
  });

  it('exécute supabase/seed.ts de façon 100% idempotente sur toutes les tables et comptes fondateurs', async () => {
    // Arrange
    const store = createInMemorySupabaseStore();
    const admin = store.createAdminClient();

    // Act : 2 exécutions consécutives de supabase/seed.ts
    await runSupabaseSeedScript(admin);
    await runSupabaseSeedScript(admin);

    // Assert
    const authList = await admin.auth.admin.listUsers({ page: 1, perPage: 100 });
    expect(authList.error).toBeNull();
    expect(authList.data.users).toHaveLength(2);
    expect(authList.data.users.map((u) => u.email).sort()).toEqual([
      'alex@socialmanager.local',
      'hugo@socialmanager.local',
    ]);

    const [
      profilesRes,
      settingsRes,
      contentRes,
      slotsRes,
      sessionsRes,
      shotsRes,
      checksRes,
      gearRes,
      goalsRes,
      snapshotsRes,
    ] = await Promise.all([
      admin.from('profiles').select('*'),
      admin.from('social_network_settings').select('*').order('sort_order', { ascending: true }),
      admin.from('content_items').select('*'),
      admin.from('publication_slots').select('*'),
      admin.from('shoot_sessions').select('*'),
      admin.from('shot_items').select('*'),
      admin.from('shoot_gear_checks').select('*'),
      admin.from('gear_items').select('*'),
      admin.from('goals').select('*'),
      admin.from('metric_snapshots').select('*'),
    ]);

    expect(profilesRes.data).toHaveLength(2);
    expect(settingsRes.data?.map((s) => ({ platform: s.platform, enabled: s.enabled }))).toEqual([
      { platform: 'INSTAGRAM', enabled: true },
      { platform: 'TIKTOK', enabled: true },
      { platform: 'YOUTUBE', enabled: false },
    ]);
    expect(contentRes.data).toHaveLength(5);
    expect(slotsRes.data).toHaveLength(4);
    expect(sessionsRes.data).toHaveLength(2);
    expect(shotsRes.data).toHaveLength(8);
    expect(checksRes.data).toHaveLength(8);
    expect(gearRes.data).toHaveLength(5);
    expect(goalsRes.data).toHaveLength(4);
    expect(snapshotsRes.data).toHaveLength(9);
  });

  it('healthService sonde supabase.rpc("ping") et masque les erreurs en 500', async () => {
    // Arrange
    const store = createInMemorySupabaseStore();
    const anonClient = store.createAnonClient();
    const healthService = createHealthService({ supabase: anonClient });

    // Act 1 : ping nominal
    const okStatus = await healthService.getHealthStatus('0.1.0');
    expect(okStatus.status).toBe('ok');
    expect(okStatus.database).toBe('connected');
    expect(okStatus.version).toBe('0.1.0');

    // Act 2 : ping en erreur -> 500 INTERNAL_SERVER_ERROR
    store.setPingError({
      code: 'PGRST000',
      message: 'connection refused on internal pg host',
      details: null,
      hint: null,
    });

    await expect(healthService.getHealthStatus('0.1.0')).rejects.toMatchObject({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'La base de données est inaccessible.',
    } satisfies Partial<AppError>);
  });

  it('rejette un compte auth.users sans profil public.profiles avec 403 FORBIDDEN et révoque sa session', async () => {
    // Arrange
    const store = createInMemorySupabaseStore();
    store.seedFounders();
    store.createAuthUserWithoutProfile({
      email: 'no-profile@socialmanager.local',
      password: 'TrackStudio2026!',
    });

    const supabase = store.createSessionClient();
    const userRepository = createUserRepository(supabase);
    const authService = createAuthService({ supabase, userRepository });

    // Act & Assert
    await expect(
      authService.login({
        email: 'no-profile@socialmanager.local',
        password: 'TrackStudio2026!',
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'Accès refusé : profil co-fondateur introuvable.',
    } satisfies Partial<AppError>);

    expect(supabase.getSessionToken()).toBeNull();
    expect(store.listAuthSessions()).toHaveLength(0);
  });
});
