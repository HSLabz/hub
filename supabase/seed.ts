import { randomUUID } from 'node:crypto';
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

function shiftUtcDate(base: Date, deltaDays: number, hour: number, minute: number): string {
  const date = new Date(
    Date.UTC(
      base.getUTCFullYear(),
      base.getUTCMonth(),
      base.getUTCDate() + deltaDays,
      hour,
      minute,
      0,
      0,
    ),
  );
  return date.toISOString();
}

async function isTableEmpty(
  supabase: AdminSupabaseClient,
  table:
    | 'content_items'
    | 'gear_items'
    | 'goals'
    | 'metric_snapshots'
    | 'social_network_settings',
): Promise<boolean> {
  const { count, error } = await supabase
    .from(table)
    .select('id' as never, { count: 'exact', head: true });

  if (error) {
    throw error;
  }
  return (count ?? 0) === 0;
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

async function seedProductionDataIfEmpty(
  supabase: AdminSupabaseClient,
  alex: SeededFounder,
  hugo: SeededFounder,
): Promise<boolean> {
  const empty = await isTableEmpty(supabase, 'content_items');
  if (!empty) {
    return false;
  }

  const now = new Date();
  const baseMs = now.getTime();
  const isoAt = (offsetSeconds: number) => new Date(baseMs + offsetSeconds * 1000).toISOString();
  const nowIso = now.toISOString();

  const video1Id = randomUUID();
  const video2Id = randomUUID();
  const video3Id = randomUUID();
  const video4Id = randomUUID();
  const video5Id = randomUUID();

  const session1Id = randomUUID();
  const session2Id = randomUUID();

  const { error: contentError } = await supabase.from('content_items').insert([
    {
      id: video1Id,
      title: "Sub 2'45 au 1000m : mon bloc VMA décortiqué",
      pillar: 'ATHLETICS',
      format: 'SHORT',
      status: 'TO_SHOOT',
      priority: 'HIGH',
      hook: "Les 3 séances piste qui m'ont fait passer sous les 2'45 au 1000m.",
      script_notes:
        'Intro face cam au départ du 400m -> splits 10x400m récup 45s -> focus relance dernier 200m.',
      rush_link: null,
      assignee_id: alex.id,
      created_by_id: alex.id,
      created_at: isoAt(-500),
      updated_at: isoAt(-10),
    },
    {
      id: video2Id,
      title: 'Test des pointes carbone Nike Victory 2 sur piste',
      pillar: 'GEAR_REVIEW',
      format: 'SHORT',
      status: 'EDITING',
      priority: 'HIGH',
      hook: 'La plaque carbone des Victory 2 fait-elle vraiment gagner 2 secondes ?',
      script_notes:
        'Gros plan semelle carbone -> 200m lancé à 95% -> ressenti relance en sortie de virage.',
      rush_link: 'https://drive.google.com/drive/folders/victory2-rushs',
      assignee_id: hugo.id,
      created_by_id: hugo.id,
      created_at: isoAt(-400),
      updated_at: isoAt(-20),
    },
    {
      id: video3Id,
      title: 'Défi relais 4x200m contre un sprinteur U23',
      pillar: 'CHALLENGE',
      format: 'SHORT',
      status: 'READY',
      priority: 'MEDIUM',
      hook: "On laisse 15m d'avance au sprinteur U23 : qui franchit la ligne en premier ?",
      script_notes:
        'Caméra embarquée au passage de témoin + chrono live incrusté en bas de cadre.',
      rush_link: 'https://drive.google.com/drive/folders/relais-4x200-ready',
      assignee_id: alex.id,
      created_by_id: alex.id,
      created_at: isoAt(-300),
      updated_at: isoAt(-30),
    },
    {
      id: video4Id,
      title: "Une semaine d'entraînement type avant les France",
      pillar: 'VLOG',
      format: 'LONG',
      status: 'SCRIPT',
      priority: 'MEDIUM',
      hook: '7 jours à J-14 des championnats de France : volume, récup et affûtage.',
      script_notes:
        'Lundi PPG piste, Mercredi spécifique 800m, Vendredi déblocage blocs, Dimanche footing souple.',
      rush_link: null,
      assignee_id: hugo.id,
      created_by_id: hugo.id,
      created_at: isoAt(-200),
      updated_at: isoAt(-40),
    },
    {
      id: video5Id,
      title: '5 erreurs de placement au départ en starting-blocks',
      pillar: 'TRAINING',
      format: 'SHORT',
      status: 'IDEA',
      priority: 'LOW',
      hook: 'Tu perds déjà 2 dixièmes avant le coup de pistolet si tu commets cette erreur.',
      script_notes:
        'Filmer de profil en slow-mo 120fps : angle des genoux, hauteur du bassin, poussée premier appui.',
      rush_link: null,
      assignee_id: null,
      created_by_id: alex.id,
      created_at: isoAt(-100),
      updated_at: isoAt(-50),
    },
  ]);

  if (contentError) {
    throw contentError;
  }

  const publishedAtIso = shiftUtcDate(now, -1, 18, 5);
  const { error: slotsError } = await supabase.from('publication_slots').insert([
    {
      id: randomUUID(),
      content_item_id: video3Id,
      platform: 'INSTAGRAM_REEL',
      scheduled_at: shiftUtcDate(now, -1, 18, 0),
      status: 'PUBLISHED',
      caption: 'Relais 4x200m sous tension contre le sprinteur U23 ! Verdict au finish.',
      published_url: 'https://www.instagram.com/reel/trackstudio-relais-4x200/',
      published_at: publishedAtIso,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      content_item_id: video2Id,
      platform: 'TIKTOK',
      scheduled_at: shiftUtcDate(now, 1, 18, 30),
      status: 'PLANNED',
      caption: 'Verdict terrain des Nike Victory 2 sur 200m lancé. Validez-vous le son ?',
      published_url: null,
      published_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      content_item_id: video1Id,
      platform: 'INSTAGRAM_REEL',
      scheduled_at: shiftUtcDate(now, 3, 19, 0),
      status: 'PLANNED',
      caption: "Séance VMA 10x400m pour aller chercher le sub 2'45 au 1000m.",
      published_url: null,
      published_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      content_item_id: video3Id,
      platform: 'YOUTUBE_SHORT',
      scheduled_at: shiftUtcDate(now, 5, 17, 30),
      status: 'PLANNED',
      caption: 'Défi relais 4x200m : la remontada dans la dernière ligne droite.',
      published_url: null,
      published_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ]);

  if (slotsError) {
    throw slotsError;
  }

  const { error: sessionsError } = await supabase.from('shoot_sessions').insert([
    {
      id: session1Id,
      title: 'Séance VMA 10x400m + plans sprint',
      scheduled_at: shiftUtcDate(now, 2, 17, 30),
      location: 'Stade Charléty - Piste',
      weather_notes: "Fin d'après-midi, golden hour, prévoir coupe-vent",
      status: 'PLANNED',
      created_by_id: alex.id,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: session2Id,
      title: 'Test pointes carbone sur 200m lancé',
      scheduled_at: shiftUtcDate(now, -3, 10, 0),
      location: 'INSEP - Halle couverte',
      weather_notes: 'Piste sèche indoor, lumière artificielle',
      status: 'DONE',
      created_by_id: hugo.id,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ]);

  if (sessionsError) {
    throw sessionsError;
  }

  const { error: shotsError } = await supabase.from('shot_items').insert([
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      content_item_id: video1Id,
      description: 'Intro face cam sur la ligne de départ du 400m avec annonce du bloc',
      shot_type: 'A_ROLL',
      duration_seconds: 35,
      status: 'TODO',
      storage_ref: null,
      sort_order: 0,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      content_item_id: video1Id,
      description: 'Passage 120fps dans le dernier virage plein gaz',
      shot_type: 'SLOW_MO',
      duration_seconds: 15,
      status: 'SHOT',
      storage_ref: 'Carte A - Clip 004',
      sort_order: 1,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      content_item_id: video3Id,
      description: 'Séquence POV départ et relance ligne droite',
      shot_type: 'POV',
      duration_seconds: 20,
      status: 'RETAKE',
      storage_ref: 'Carte A - Clip 007 (flou)',
      sort_order: 2,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      content_item_id: null,
      description: 'Plans coupe ambiance piste, plots et chrono posé au sol',
      shot_type: 'B_ROLL',
      duration_seconds: 12,
      status: 'TODO',
      storage_ref: null,
      sort_order: 3,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      content_item_id: video1Id,
      description: 'Prise son respiration et débriefing à chaud fin de série',
      shot_type: 'AUDIO',
      duration_seconds: 45,
      status: 'TODO',
      storage_ref: null,
      sort_order: 4,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session2Id,
      content_item_id: video2Id,
      description: 'Présentation détaillée des pointes Victory 2 face caméra',
      shot_type: 'A_ROLL',
      duration_seconds: 40,
      status: 'SHOT',
      storage_ref: 'Drive/victory2-rushs/A001.mp4',
      sort_order: 0,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session2Id,
      content_item_id: video2Id,
      description: 'Ralenti appui médio-pied à pleine vitesse sur 200m lancé',
      shot_type: 'SLOW_MO',
      duration_seconds: 18,
      status: 'SHOT',
      storage_ref: 'Drive/victory2-rushs/C012.mp4',
      sort_order: 1,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session2Id,
      content_item_id: video2Id,
      description: 'Plan serré laçage, tige Atomknit et plaque carbone',
      shot_type: 'B_ROLL',
      duration_seconds: 25,
      status: 'SHOT',
      storage_ref: 'Drive/victory2-rushs/B003.mp4',
      sort_order: 2,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ]);

  if (shotsError) {
    throw shotsError;
  }

  const { error: checksError } = await supabase.from('shoot_gear_checks').insert([
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      label: 'Trépied carbone',
      gear_item_id: null,
      is_checked: true,
      sort_order: 0,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      label: 'Micro cravate DJI',
      gear_item_id: null,
      is_checked: true,
      sort_order: 1,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      label: 'Boîtier Sony + 24-70mm',
      gear_item_id: null,
      is_checked: false,
      sort_order: 2,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      label: 'Batteries x3 chargées',
      gear_item_id: null,
      is_checked: false,
      sort_order: 3,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session1Id,
      label: 'Carte SD 128Go formatée',
      gear_item_id: null,
      is_checked: false,
      sort_order: 4,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session2Id,
      label: 'Boîtier Sony + 24-70mm',
      gear_item_id: null,
      is_checked: true,
      sort_order: 0,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session2Id,
      label: 'Micro cravate DJI',
      gear_item_id: null,
      is_checked: true,
      sort_order: 1,
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: randomUUID(),
      shoot_session_id: session2Id,
      label: 'Pointes Nike Victory 2 + mètre',
      gear_item_id: null,
      is_checked: true,
      sort_order: 2,
      created_at: nowIso,
      updated_at: nowIso,
    },
  ]);

  if (checksError) {
    throw checksError;
  }

  return true;
}

async function seedGearGoalsAndMetricsIfEmpty(
  supabase: AdminSupabaseClient,
  alex: SeededFounder,
  hugo: SeededFounder,
): Promise<{ gearSeeded: boolean; goalsSeeded: boolean; snapshotsSeeded: boolean }> {
  const [gearEmpty, goalsEmpty, snapshotsEmpty] = await Promise.all([
    isTableEmpty(supabase, 'gear_items'),
    isTableEmpty(supabase, 'goals'),
    isTableEmpty(supabase, 'metric_snapshots'),
  ]);

  const now = new Date();
  const baseMs = now.getTime();
  const isoAt = (offsetSeconds: number) => new Date(baseMs + offsetSeconds * 1000).toISOString();

  if (gearEmpty) {
    const { error } = await supabase.from('gear_items').insert([
      {
        id: randomUUID(),
        name: 'Boîtier Sony ZV-E10 II + 18-50mm',
        category: 'CAMERA',
        status: 'OWNED',
        price_cents: 109900,
        purchase_url: null,
        purchased_at: shiftUtcDate(now, -45, 10, 0),
        paid_by_user_id: alex.id,
        share_mode: 'SPLIT_50_50',
        payer_share_percent: 50,
        notes: 'Boîtier principal piste & vlog avec objectif polyvalent 18-50mm.',
        created_at: isoAt(-500),
        updated_at: isoAt(-10),
      },
      {
        id: randomUUID(),
        name: 'DJI Mic 2 (Duo émetteurs + récepteur)',
        category: 'AUDIO',
        status: 'OWNED',
        price_cents: 34900,
        purchase_url: null,
        purchased_at: shiftUtcDate(now, -30, 14, 0),
        paid_by_user_id: hugo.id,
        share_mode: 'SPLIT_50_50',
        payer_share_percent: 50,
        notes: 'Duo de micros sans fil pour les debriefings et interviews au stade.',
        created_at: isoAt(-400),
        updated_at: isoAt(-20),
      },
      {
        id: randomUUID(),
        name: 'Trépied carbone compact SmallRig',
        category: 'TRIPOD',
        status: 'OWNED',
        price_cents: 16900,
        purchase_url: null,
        purchased_at: shiftUtcDate(now, -20, 11, 0),
        paid_by_user_id: alex.id,
        share_mode: 'CUSTOM',
        payer_share_percent: 60,
        notes: 'Trépied léger pour les plans fixes en bord de piste (partage 60/40).',
        created_at: isoAt(-300),
        updated_at: isoAt(-30),
      },
      {
        id: randomUUID(),
        name: 'Stabilisateur DJI RS 4 Mini',
        category: 'ACCESSORY',
        status: 'WISHLIST',
        price_cents: 38900,
        purchase_url: 'https://store.dji.com/product/dji-rs-4-mini',
        purchased_at: null,
        paid_by_user_id: null,
        share_mode: 'SPLIT_50_50',
        payer_share_percent: 50,
        notes: 'Pour suivre les sprints et relances en mouvement avec une image fluide.',
        created_at: isoAt(-200),
        updated_at: isoAt(-40),
      },
      {
        id: randomUUID(),
        name: 'Panneau LED portable Amaran Ace 25c',
        category: 'LIGHTING',
        status: 'WISHLIST',
        price_cents: 11500,
        purchase_url: 'https://www.aputure.com/products/amaran-ace-25c/',
        purchased_at: null,
        paid_by_user_id: null,
        share_mode: 'SPLIT_50_50',
        payer_share_percent: 50,
        notes: "Éclairage d'appoint compact pour les tournages piste en fin de journée.",
        created_at: isoAt(-100),
        updated_at: isoAt(-50),
      },
    ]);
    if (error) {
      throw error;
    }
  }

  if (goalsEmpty) {
    const { error } = await supabase.from('goals').insert([
      {
        id: randomUUID(),
        title: 'Cap 5 000 abonnés Instagram',
        platform: 'INSTAGRAM',
        metric_type: 'FOLLOWERS',
        target_value: 5000,
        current_value: 0,
        deadline: shiftUtcDate(now, 45, 20, 0),
        status: 'ACTIVE',
        created_at: isoAt(-400),
        updated_at: isoAt(-10),
      },
      {
        id: randomUUID(),
        title: 'Cap 10 000 abonnés TikTok',
        platform: 'TIKTOK',
        metric_type: 'FOLLOWERS',
        target_value: 10000,
        current_value: 0,
        deadline: shiftUtcDate(now, 60, 20, 0),
        status: 'ACTIVE',
        created_at: isoAt(-300),
        updated_at: isoAt(-20),
      },
      {
        id: randomUUID(),
        title: 'Publier 4 vidéos par semaine',
        platform: 'GLOBAL',
        metric_type: 'POSTS_PER_WEEK',
        target_value: 4,
        current_value: 0,
        deadline: null,
        status: 'ACTIVE',
        created_at: isoAt(-200),
        updated_at: isoAt(-30),
      },
      {
        id: randomUUID(),
        title: 'Atteindre 50k vues mensuelles YouTube',
        platform: 'YOUTUBE',
        metric_type: 'VIEWS',
        target_value: 50000,
        current_value: 0,
        deadline: shiftUtcDate(now, 30, 20, 0),
        status: 'ACTIVE',
        created_at: isoAt(-100),
        updated_at: isoAt(-40),
      },
    ]);
    if (error) {
      throw error;
    }
  }

  if (snapshotsEmpty) {
    const { error } = await supabase.from('metric_snapshots').insert([
      {
        id: randomUUID(),
        platform: 'INSTAGRAM',
        recorded_at: shiftUtcDate(now, -21, 18, 0),
        followers_count: 2840,
        monthly_views: 38000,
        notes: 'Bilan début de cycle piste',
        created_by_id: alex.id,
        created_at: isoAt(-90),
      },
      {
        id: randomUUID(),
        platform: 'INSTAGRAM',
        recorded_at: shiftUtcDate(now, -14, 18, 0),
        followers_count: 3190,
        monthly_views: 46500,
        notes: 'Effet Reel bloc VMA',
        created_by_id: alex.id,
        created_at: isoAt(-60),
      },
      {
        id: randomUUID(),
        platform: 'INSTAGRAM',
        recorded_at: shiftUtcDate(now, -2, 18, 0),
        followers_count: 3620,
        monthly_views: 61200,
        notes: 'Forte rétention sur le relais 4x200m',
        created_by_id: hugo.id,
        created_at: isoAt(-30),
      },
      {
        id: randomUUID(),
        platform: 'TIKTOK',
        recorded_at: shiftUtcDate(now, -21, 18, 5),
        followers_count: 4950,
        monthly_views: 92000,
        notes: 'Relevé hebdo TikTok',
        created_by_id: hugo.id,
        created_at: isoAt(-85),
      },
      {
        id: randomUUID(),
        platform: 'TIKTOK',
        recorded_at: shiftUtcDate(now, -14, 18, 5),
        followers_count: 5780,
        monthly_views: 118000,
        notes: 'Vidéo starting-blocks bien relayée',
        created_by_id: hugo.id,
        created_at: isoAt(-55),
      },
      {
        id: randomUUID(),
        platform: 'TIKTOK',
        recorded_at: shiftUtcDate(now, -2, 18, 5),
        followers_count: 6840,
        monthly_views: 149500,
        notes: 'Belle traction test pointes carbone',
        created_by_id: alex.id,
        created_at: isoAt(-25),
      },
      {
        id: randomUUID(),
        platform: 'YOUTUBE',
        recorded_at: shiftUtcDate(now, -21, 18, 10),
        followers_count: 740,
        monthly_views: 14200,
        notes: 'Lancement régulier Shorts athlé',
        created_by_id: alex.id,
        created_at: isoAt(-80),
      },
      {
        id: randomUUID(),
        platform: 'YOUTUBE',
        recorded_at: shiftUtcDate(now, -14, 18, 10),
        followers_count: 890,
        monthly_views: 19800,
        notes: 'Progression régulière Shorts',
        created_by_id: hugo.id,
        created_at: isoAt(-50),
      },
      {
        id: randomUUID(),
        platform: 'YOUTUBE',
        recorded_at: shiftUtcDate(now, -2, 18, 10),
        followers_count: 1120,
        monthly_views: 28400,
        notes: 'Nouveau palier de vues mensuelles',
        created_by_id: alex.id,
        created_at: isoAt(-20),
      },
    ]);
    if (error) {
      throw error;
    }
  }

  return {
    gearSeeded: gearEmpty,
    goalsSeeded: goalsEmpty,
    snapshotsSeeded: snapshotsEmpty,
  };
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

  const productionSeeded = await seedProductionDataIfEmpty(supabase, alex, hugo);
  console.info(
    productionSeeded
      ? '[db:seed] Données de production créées (5 vidéos, 4 créneaux, 2 séances, 8 plans, 8 checks matériel).'
      : '[db:seed] Données de production déjà présentes.',
  );

  const { gearSeeded, goalsSeeded, snapshotsSeeded } = await seedGearGoalsAndMetricsIfEmpty(
    supabase,
    alex,
    hugo,
  );
  console.info(
    `[db:seed] Lot 3 : gear=${gearSeeded ? 'seeded' : 'skipped'}, goals=${goalsSeeded ? 'seeded' : 'skipped'}, snapshots=${snapshotsSeeded ? 'seeded' : 'skipped'}.`,
  );
}

main().catch((error: unknown) => {
  console.error('[db:seed] Échec du seed :', error);
  process.exitCode = 1;
});
