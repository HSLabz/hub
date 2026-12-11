import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../shared/types/database';
import { SOCIAL_NETWORK_DEFAULTS } from '../shared/types/settings';

type AdminSupabaseClient = SupabaseClient<Database>;

interface FounderConfig {
  email: string;
  name: string;
  password: string;
  avatarColor: string;
}

interface SeededFounder {
  id: string;
  email: string;
  name: string;
}

function resolveFoundersConfig(): [FounderConfig, FounderConfig] {
  return [
    {
      email: (process.env.SEED_ALEX_EMAIL ?? 'alex@socialmanager.local').trim().toLowerCase(),
      name: (process.env.SEED_ALEX_NAME ?? 'Alex').trim(),
      password: process.env.SEED_ALEX_PASSWORD ?? 'TrackStudio2026!',
      avatarColor: '#FF5A1F',
    },
    {
      email: (process.env.SEED_HUGO_EMAIL ?? 'hugo@socialmanager.local').trim().toLowerCase(),
      name: (process.env.SEED_HUGO_NAME ?? 'Hugo').trim(),
      password: process.env.SEED_HUGO_PASSWORD ?? 'TrackStudio2026!',
      avatarColor: '#06B6D4',
    },
  ];
}

async function seedFounders(
  supabase: AdminSupabaseClient,
): Promise<{ alex: SeededFounder; hugo: SeededFounder; createdCount: number; updatedCount: number }> {
  const founders = resolveFoundersConfig();
  const { data: listData, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  if (listError) {
    throw listError;
  }

  const existingByEmail = new Map<string, string>();
  for (const user of listData.users) {
    if (user.email) {
      existingByEmail.set(user.email.trim().toLowerCase(), user.id);
    }
  }

  let createdCount = 0;
  let updatedCount = 0;
  const seeded: SeededFounder[] = [];
  const nowIso = new Date().toISOString();

  for (const founder of founders) {
    let userId = existingByEmail.get(founder.email);

    if (userId) {
      const { error: updateAuthError } = await supabase.auth.admin.updateUserById(userId, {
        password: founder.password,
        email_confirm: true,
        user_metadata: { name: founder.name },
      });
      if (updateAuthError) {
        throw updateAuthError;
      }
      updatedCount += 1;
    } else {
      const { data: createdAuth, error: createAuthError } =
        await supabase.auth.admin.createUser({
          email: founder.email,
          password: founder.password,
          email_confirm: true,
          user_metadata: { name: founder.name },
        });
      if (createAuthError || !createdAuth.user) {
        throw createAuthError ?? new Error(`Failed to create auth user for ${founder.email}`);
      }
      userId = createdAuth.user.id;
      createdCount += 1;
    }

    const { error: profileError } = await supabase.from('profiles').upsert(
      {
        id: userId,
        email: founder.email,
        name: founder.name,
        role: 'FOUNDER',
        avatar_color: founder.avatarColor,
        updated_at: nowIso,
      },
      { onConflict: 'id' },
    );

    if (profileError) {
      throw profileError;
    }

    seeded.push({
      id: userId,
      email: founder.email,
      name: founder.name,
    });
  }

  const [alex, hugo] = seeded;
  if (!alex || !hugo) {
    throw new Error('Failed to seed both co-founders.');
  }

  return { alex, hugo, createdCount, updatedCount };
}

async function seedSocialNetworkSettings(supabase: AdminSupabaseClient): Promise<boolean> {
  const { count, error: countError } = await supabase
    .from('social_network_settings')
    .select('platform', { count: 'exact', head: true });

  if (countError) {
    throw countError;
  }

  if ((count ?? 0) >= SOCIAL_NETWORK_DEFAULTS.length) {
    return false;
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabase.from('social_network_settings').upsert(
    SOCIAL_NETWORK_DEFAULTS.map((item) => ({
      platform: item.platform,
      enabled: item.enabled,
      color_hex: item.colorHex,
      sort_order: item.sortOrder,
      updated_at: nowIso,
    })),
    { onConflict: 'platform', ignoreDuplicates: true },
  );

  if (error) {
    throw error;
  }
  return true;
}

async function main(): Promise<void> {
  const envPath = resolve(process.cwd(), '.env');
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }

  const supabaseUrl = process.env.NUXT_PUBLIC_SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();

  if (!supabaseUrl) {
    throw new Error('Missing NUXT_PUBLIC_SUPABASE_URL environment variable.');
  }
  if (!secretKey) {
    throw new Error(
      'Missing SUPABASE_SECRET_KEY environment variable (required only for offline db:seed).',
    );
  }

  const supabase = createClient<Database>(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { alex, hugo, createdCount, updatedCount } = await seedFounders(supabase);
  console.info(
    `[db:seed] Duo auth/profils : ${createdCount} créé(s), ${updatedCount} mis à jour (${alex.email}, ${hugo.email}).`,
  );

  const settingsSeeded = await seedSocialNetworkSettings(supabase);
  console.info(
    settingsSeeded
      ? '[db:seed] Paramètres réseaux sociaux créés (INSTAGRAM, TIKTOK, YOUTUBE).'
      : '[db:seed] Paramètres réseaux sociaux déjà présents.',
  );
}

main().catch((error: unknown) => {
  console.error('[db:seed] Échec du seed :', error);
  process.exitCode = 1;
});
