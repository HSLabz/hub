import { randomUUID } from 'node:crypto';
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiResponse } from '#shared/types/api';
import type { CockpitSummary } from '#shared/types/cockpit';
import loginHandler from '../../server/api/v1/auth/login.post';
import cockpitGetHandler from '../../server/api/v1/cockpit/index.get';
import socialNetworkPatchHandler from '../../server/api/v1/settings/social-networks/[platform].patch';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import {
  getIsoWeekInfo,
  getUtcCurrentMonthBounds,
} from '../../server/services/cockpit.service';
import type { AppSupabaseClient } from '../../server/utils/supabase';
import {
  createInMemorySupabaseStore,
  extractTestAuthCookie,
  TEST_AUTH_COOKIE_NAME,
} from '../mocks/supabase-in-memory';

describe('API v1 /api/v1/cockpit (Cockpit Bento allégé Lot 4)', () => {
  const store = createInMemorySupabaseStore();
  let admin: AppSupabaseClient;
  let requestHandler: (req: Request) => Promise<Response>;
  let alexCookie = '';
  let alexId = '';
  let hugoId = '';

  async function apiRequest(path: string, init?: RequestInit): Promise<Response> {
    return requestHandler(new Request(`http://localhost${path}`, init));
  }

  beforeAll(async () => {
    const { alex, hugo } = store.seedFounders();
    alexId = alex.id;
    hugoId = hugo.id;
    admin = store.createAdminClient();

    const app = createApp({
      onError: async (error, event) => {
        await errorHandler(error, event, {
          defaultHandler: () => ({
            status: error.statusCode || 500,
            statusText: error.statusMessage || 'Error',
            headers: { 'content-type': 'application/json' },
            body: { error: true },
          }),
        });
      },
    });

    app.use(
      defineEventHandler((event) => {
        event.context.supabase = store.createRequestClient(event);
      }),
    );
    app.use(authMiddleware);

    const router = createRouter();
    router.post('/api/v1/auth/login', loginHandler);
    router.get('/api/v1/cockpit', cockpitGetHandler);
    router.patch('/api/v1/settings/social-networks/:platform', socialNetworkPatchHandler);

    app.use(router);
    requestHandler = toWebHandler(app);

    const loginAlexRes = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'alex@socialmanager.local',
        password: 'TrackStudio2026!',
      }),
    });

    const cookieA = extractTestAuthCookie(loginAlexRes.headers.get('set-cookie'));
    if (!cookieA) {
      throw new Error('Expected login cookie');
    }
    alexCookie = cookieA;
  });

  beforeEach(() => {
    store.resetBusinessTables();
  });

  it('retourne 401 UNAUTHORIZED sans session valide ou avec cookie forgé', async () => {
    const unauthRes = await apiRequest('/api/v1/cockpit');
    expect(unauthRes.status).toBe(401);
    expect(((await unauthRes.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');

    const forgedRes = await apiRequest('/api/v1/cockpit', {
      headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=forged-cockpit-token` },
    });
    expect(forgedRes.status).toBe(401);
    expect(((await forgedRes.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');
  });

  it('retourne le nouveau CockpitSummary allégé et exclut toutes les anciennes clés supprimées sur base vierge', async () => {
    const now = new Date();
    const expectedWeekInfo = getIsoWeekInfo(now);

    const res = await apiRequest('/api/v1/cockpit', {
      headers: { cookie: alexCookie },
    });
    expect(res.status).toBe(200);

    const cockpit = ((await res.json()) as ApiResponse<CockpitSummary>).data;

    expect(Object.keys(cockpit).sort()).toEqual([
      'enabledPlatforms',
      'followerGoals',
      'latestSnapshotsByPlatform',
      'nextPublication',
      'nextShootSession',
      'publicationStats',
      'socialNetworks',
      'upcomingMajorGoals',
      'weekInfo',
    ]);

    expect(cockpit.enabledPlatforms).toEqual(['INSTAGRAM', 'TIKTOK']);
    expect(
      cockpit.socialNetworks.map((s) => ({
        platform: s.platform,
        enabled: s.enabled,
        colorHex: s.colorHex,
      })),
    ).toEqual([
      { platform: 'INSTAGRAM', enabled: true, colorHex: '#E1306C' },
      { platform: 'TIKTOK', enabled: true, colorHex: '#0891B2' },
      { platform: 'YOUTUBE', enabled: false, colorHex: '#DC2626' },
    ]);

    for (const removedKey of [
      'duoMembers',
      'myPendingContent',
      'totalActiveContentCount',
      'upcomingPublications',
      'publishedThisWeekCount',
      'plannedShootSessionsCount',
      'gearSummary',
      'activeGoals',
      'platformStats',
    ]) {
      expect(removedKey in cockpit).toBe(false);
    }

    expect(cockpit.weekInfo).toEqual(expectedWeekInfo);
    expect(cockpit.followerGoals).toEqual([]);
    expect(cockpit.latestSnapshotsByPlatform).toEqual({
      INSTAGRAM: null,
      TIKTOK: null,
      YOUTUBE: null,
    });
    expect(cockpit.publicationStats).toEqual({
      publishedThisMonthCount: 0,
      publishedThisWeekCount: 0,
      weeklyTargetCount: null,
      activePublicationGoals: [],
    });
    expect(cockpit.nextPublication).toBeNull();
    expect(cockpit.nextShootSession).toBeNull();
    expect(cockpit.upcomingMajorGoals).toEqual([]);
  });

  it('agrège les 6 blocs Bento : weekInfo, followerGoals, latestSnapshotsByPlatform, publicationStats, nextPublication avec missingItems, nextShootSession léger et top 4 upcomingMajorGoals', async () => {
    const now = new Date();
    const isoOffsetMs = (ms: number) => new Date(now.getTime() + ms).toISOString();
    const dayMs = 24 * 60 * 60 * 1000;
    const expectedWeekInfo = getIsoWeekInfo(now);
    const { monthStartIso, monthEndIso } = getUtcCurrentMonthBounds(now);

    const nextContentId = randomUUID();
    const laterContentId = randomUUID();
    await admin.from('content_items').insert([
      {
        id: nextContentId,
        title: 'Séance 10x200m lactique',
        pillar: 'TRAINING',
        format: 'SHORT',
        status: 'EDITING',
        priority: 'HIGH',
        hook: null,
        script_notes: null,
        assignee_id: alexId,
        created_by_id: alexId,
        created_at: isoOffsetMs(-5000),
        updated_at: isoOffsetMs(-2000),
      },
      {
        id: laterContentId,
        title: 'Débriefing meeting',
        pillar: 'ATHLETICS',
        format: 'LONG',
        status: 'READY',
        priority: 'MEDIUM',
        hook: 'Retour sur la finale',
        script_notes: 'Notes prêtes',
        assignee_id: hugoId,
        created_by_id: hugoId,
        created_at: isoOffsetMs(-4000),
        updated_at: isoOffsetMs(-1000),
      },
    ]);

    const inMonthOutsideWeekIso =
      monthStartIso < expectedWeekInfo.startIso ? monthStartIso : monthEndIso;

    await admin.from('publication_slots').insert([
      {
        id: randomUUID(),
        content_item_id: laterContentId,
        platform: 'TIKTOK',
        scheduled_at: isoOffsetMs(-3600 * 1000),
        status: 'PLANNED',
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
      {
        id: randomUUID(),
        content_item_id: laterContentId,
        platform: 'INSTAGRAM_POST',
        scheduled_at: isoOffsetMs(3600 * 1000),
        status: 'SKIPPED',
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
      {
        id: randomUUID(),
        content_item_id: nextContentId,
        platform: 'INSTAGRAM_REEL',
        scheduled_at: isoOffsetMs(12 * 3600 * 1000),
        status: 'PLANNED',
        caption: '   ',
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
      {
        id: randomUUID(),
        content_item_id: laterContentId,
        platform: 'YOUTUBE_LONG',
        scheduled_at: isoOffsetMs(36 * 3600 * 1000),
        status: 'PLANNED',
        caption: 'Description complète',
        created_at: isoOffsetMs(-1000),
        updated_at: isoOffsetMs(-1000),
      },
      {
        id: randomUUID(),
        content_item_id: laterContentId,
        platform: 'TIKTOK',
        scheduled_at: isoOffsetMs(-1000),
        status: 'PUBLISHED',
        published_at: isoOffsetMs(-1000),
        created_at: isoOffsetMs(-3000),
        updated_at: isoOffsetMs(-3000),
      },
      {
        id: randomUUID(),
        content_item_id: laterContentId,
        platform: 'INSTAGRAM_REEL',
        scheduled_at: inMonthOutsideWeekIso,
        status: 'PUBLISHED',
        published_at: null,
        created_at: isoOffsetMs(-3000),
        updated_at: isoOffsetMs(-3000),
      },
    ]);

    const pastShootId = randomUUID();
    const nextShootId = randomUUID();
    const cancelledFutureShootId = randomUUID();

    await admin.from('shoot_sessions').insert([
      {
        id: pastShootId,
        title: 'Séance passée non clôturée',
        scheduled_at: isoOffsetMs(-dayMs),
        status: 'PLANNED',
        created_by_id: alexId,
        created_at: isoOffsetMs(-5000),
        updated_at: isoOffsetMs(-5000),
      },
      {
        id: cancelledFutureShootId,
        title: 'Séance future annulée',
        scheduled_at: isoOffsetMs(6 * 3600 * 1000),
        status: 'CANCELLED',
        created_by_id: alexId,
        created_at: isoOffsetMs(-4000),
        updated_at: isoOffsetMs(-4000),
      },
      {
        id: nextShootId,
        title: 'Tournage piste nocturne',
        scheduled_at: isoOffsetMs(2 * dayMs),
        location: 'Stade Sébastien Charléty',
        weather_notes: 'Vent léger',
        status: 'PLANNED',
        created_by_id: alexId,
        created_at: isoOffsetMs(-3000),
        updated_at: isoOffsetMs(-3000),
      },
    ]);

    await admin.from('shot_items').insert([
      {
        id: randomUUID(),
        shoot_session_id: nextShootId,
        content_item_id: nextContentId,
        description: 'Plan 1 TODO sur nextContent',
        shot_type: 'A_ROLL',
        status: 'TODO',
        sort_order: 0,
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
      {
        id: randomUUID(),
        shoot_session_id: nextShootId,
        content_item_id: nextContentId,
        description: 'Plan 2 RETAKE sur nextContent',
        shot_type: 'SLOW_MO',
        status: 'RETAKE',
        sort_order: 1,
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
      {
        id: randomUUID(),
        shoot_session_id: nextShootId,
        content_item_id: nextContentId,
        description: 'Plan 3 déjà SHOT',
        shot_type: 'B_ROLL',
        status: 'SHOT',
        sort_order: 2,
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
    ]);

    await admin.from('shoot_gear_checks').insert([
      {
        id: randomUUID(),
        shoot_session_id: nextShootId,
        label: 'Boîtier Sony A7S III',
        is_checked: true,
        sort_order: 0,
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
      {
        id: randomUUID(),
        shoot_session_id: nextShootId,
        label: 'Micro cravate DJI',
        is_checked: false,
        sort_order: 1,
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
      {
        id: randomUUID(),
        shoot_session_id: nextShootId,
        label: 'Trépied carbone',
        is_checked: false,
        sort_order: 2,
        created_at: isoOffsetMs(-2000),
        updated_at: isoOffsetMs(-2000),
      },
    ]);

    const igLatestRecordedAt = isoOffsetMs(-1 * dayMs);
    const ttLatestRecordedAt = isoOffsetMs(-2 * dayMs);
    await admin.from('metric_snapshots').insert([
      {
        id: randomUUID(),
        platform: 'INSTAGRAM',
        recorded_at: isoOffsetMs(-20 * dayMs),
        followers_count: 2500,
        monthly_views: 20000,
        created_by_id: alexId,
        created_at: isoOffsetMs(-3000),
      },
      {
        id: randomUUID(),
        platform: 'INSTAGRAM',
        recorded_at: isoOffsetMs(-10 * dayMs),
        followers_count: 3000,
        monthly_views: 30000,
        created_by_id: alexId,
        created_at: isoOffsetMs(-2000),
      },
      {
        id: randomUUID(),
        platform: 'INSTAGRAM',
        recorded_at: igLatestRecordedAt,
        followers_count: 3500,
        monthly_views: 45000,
        created_by_id: alexId,
        created_at: isoOffsetMs(-1000),
      },
      {
        id: randomUUID(),
        platform: 'TIKTOK',
        recorded_at: ttLatestRecordedAt,
        followers_count: 6200,
        monthly_views: 90000,
        created_by_id: hugoId,
        created_at: isoOffsetMs(-1000),
      },
    ]);

    await admin.from('goals').insert([
      {
        id: randomUUID(),
        title: '5k Instagram',
        platform: 'INSTAGRAM',
        metric_type: 'FOLLOWERS',
        target_value: 5000,
        current_value: 0,
        deadline: isoOffsetMs(15 * dayMs),
        status: 'ACTIVE',
        created_at: isoOffsetMs(-1000),
        updated_at: isoOffsetMs(-1000),
      },
      {
        id: randomUUID(),
        title: '15k Global',
        platform: 'GLOBAL',
        metric_type: 'FOLLOWERS',
        target_value: 15000,
        current_value: 0,
        deadline: null,
        status: 'ACTIVE',
        created_at: isoOffsetMs(-1000),
        updated_at: isoOffsetMs(-500),
      },
      {
        id: randomUUID(),
        title: '2 Reels / semaine',
        platform: 'INSTAGRAM',
        metric_type: 'POSTS_PER_WEEK',
        target_value: 2,
        current_value: 0,
        deadline: isoOffsetMs(5 * dayMs),
        status: 'ACTIVE',
        created_at: isoOffsetMs(-1000),
        updated_at: isoOffsetMs(-1000),
      },
      {
        id: randomUUID(),
        title: '4 vidéos / semaine Global',
        platform: 'GLOBAL',
        metric_type: 'POSTS_PER_WEEK',
        target_value: 4,
        current_value: 0,
        deadline: isoOffsetMs(20 * dayMs),
        status: 'ACTIVE',
        created_at: isoOffsetMs(-1000),
        updated_at: isoOffsetMs(-1000),
      },
      {
        id: randomUUID(),
        title: 'Milestone 10 interviews',
        platform: 'GLOBAL',
        metric_type: 'MILESTONE',
        target_value: 10,
        current_value: 4,
        deadline: isoOffsetMs(10 * dayMs),
        status: 'ACTIVE',
        created_at: isoOffsetMs(-1000),
        updated_at: isoOffsetMs(-1000),
      },
      {
        id: randomUUID(),
        title: 'Goal en pause',
        platform: 'YOUTUBE',
        metric_type: 'FOLLOWERS',
        target_value: 1000,
        current_value: 0,
        deadline: isoOffsetMs(2 * dayMs),
        status: 'PAUSED',
        created_at: isoOffsetMs(-1000),
        updated_at: isoOffsetMs(-1000),
      },
    ]);

    const res = await apiRequest('/api/v1/cockpit', {
      headers: { cookie: alexCookie },
    });
    expect(res.status).toBe(200);
    const cockpit = ((await res.json()) as ApiResponse<CockpitSummary>).data;

    expect(cockpit.weekInfo).toEqual(expectedWeekInfo);

    expect(cockpit.followerGoals.map((g) => g.title)).toEqual([
      '5k Instagram',
      '15k Global',
    ]);
    expect(cockpit.followerGoals[0]?.effectiveCurrentValue).toBe(3500);
    expect(cockpit.followerGoals[0]?.valueSource).toBe('SNAPSHOTS');
    expect(cockpit.followerGoals[1]?.effectiveCurrentValue).toBe(9700);

    expect(cockpit.latestSnapshotsByPlatform).toEqual({
      INSTAGRAM: {
        followersCount: 3500,
        followersDelta: 500,
        recordedAt: igLatestRecordedAt,
      },
      TIKTOK: {
        followersCount: 6200,
        followersDelta: null,
        recordedAt: ttLatestRecordedAt,
      },
      YOUTUBE: null,
    });

    expect(cockpit.publicationStats.publishedThisWeekCount).toBe(1);
    expect(cockpit.publicationStats.publishedThisMonthCount).toBe(2);
    expect(cockpit.publicationStats.weeklyTargetCount).toBe(4);
    expect(cockpit.publicationStats.activePublicationGoals.map((g) => g.title)).toEqual([
      '2 Reels / semaine',
      '4 vidéos / semaine Global',
    ]);

    expect(cockpit.nextPublication).not.toBeNull();
    expect(cockpit.nextPublication?.contentItemId).toBe(nextContentId);
    expect(cockpit.nextPublication?.contentTitle).toBe('Séance 10x200m lactique');
    expect(cockpit.nextPublication?.contentStatus).toBe('EDITING');
    expect(cockpit.nextPublication?.platform).toBe('INSTAGRAM_REEL');
    expect(cockpit.nextPublication?.isReady).toBe(false);
    expect(cockpit.nextPublication?.missingItems).toEqual([
      'Script / hook à rédiger',
      '2 plan(s) à tourner',
      'Montage à finaliser',
      'Légende à rédiger',
    ]);

    expect(cockpit.nextShootSession).toMatchObject({
      id: nextShootId,
      title: 'Tournage piste nocturne',
      location: 'Stade Sébastien Charléty',
      remainingShotsCount: 2,
      uncheckedGearCount: 2,
    });
    expect(
      cockpit.nextShootSession ? 'weatherNotes' in cockpit.nextShootSession : true,
    ).toBe(false);

    expect(cockpit.upcomingMajorGoals.map((g) => g.title)).toEqual([
      '2 Reels / semaine',
      'Milestone 10 interviews',
      '5k Instagram',
      '4 vidéos / semaine Global',
    ]);
  });

  it('retourne nextPublication.isReady = true lorsque script/hook, plans, statut READY et légende sont complets', async () => {
    const now = new Date();
    const futureIso = new Date(now.getTime() + 6 * 3600 * 1000).toISOString();
    const contentId = randomUUID();

    await admin.from('content_items').insert({
      id: contentId,
      title: 'Vidéo prête pour publication',
      pillar: 'ATHLETICS',
      format: 'SHORT',
      status: 'READY',
      priority: 'HIGH',
      hook: 'Record perso sur 400m !',
      script_notes: null,
      assignee_id: alexId,
      created_by_id: alexId,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });

    await admin.from('publication_slots').insert({
      id: randomUUID(),
      content_item_id: contentId,
      platform: 'TIKTOK',
      scheduled_at: futureIso,
      status: 'PLANNED',
      caption: 'Objectif sub-50 cette saison !',
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });

    const res = await apiRequest('/api/v1/cockpit', {
      headers: { cookie: alexCookie },
    });
    expect(res.status).toBe(200);

    const cockpit = ((await res.json()) as ApiResponse<CockpitSummary>).data;
    expect(cockpit.nextPublication).toMatchObject({
      contentItemId: contentId,
      contentTitle: 'Vidéo prête pour publication',
      contentStatus: 'READY',
      platform: 'TIKTOK',
      scheduledAt: futureIso,
      missingItems: [],
      isReady: true,
    });
  });

  it('respecte les bornes UTC exactes de la semaine et du mois pour publishedThisWeekCount / publishedThisMonthCount et signale "Tournage à réaliser" / séance prête à 0', async () => {
    const now = new Date();
    const weekInfo = getIsoWeekInfo(now);
    const { monthStartIso, monthEndIso } = getUtcCurrentMonthBounds(now);
    const shiftMs = (iso: string, deltaMs: number) =>
      new Date(Date.parse(iso) + deltaMs).toISOString();

    const ideaContentId = randomUUID();
    const shootId = randomUUID();
    await admin.from('content_items').insert({
      id: ideaContentId,
      title: 'Idée sans plans ni légende',
      pillar: 'TRAINING',
      format: 'SHORT',
      status: 'IDEA',
      priority: 'MEDIUM',
      hook: 'Hook déjà écrit',
      script_notes: null,
      assignee_id: alexId,
      created_by_id: alexId,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });

    await admin.from('publication_slots').insert([
      {
        id: randomUUID(),
        content_item_id: ideaContentId,
        platform: 'TIKTOK',
        scheduled_at: weekInfo.startIso,
        status: 'PUBLISHED',
        published_at: weekInfo.startIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: ideaContentId,
        platform: 'INSTAGRAM_REEL',
        scheduled_at: weekInfo.endIso,
        status: 'PUBLISHED',
        published_at: weekInfo.endIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: ideaContentId,
        platform: 'YOUTUBE_SHORT',
        scheduled_at: shiftMs(monthStartIso, -1),
        status: 'PUBLISHED',
        published_at: shiftMs(monthStartIso, -1),
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: ideaContentId,
        platform: 'YOUTUBE_LONG',
        scheduled_at: shiftMs(monthEndIso, 1),
        status: 'PUBLISHED',
        published_at: shiftMs(monthEndIso, 1),
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: ideaContentId,
        platform: 'INSTAGRAM_POST',
        scheduled_at: shiftMs(now.toISOString(), 3600 * 1000),
        status: 'PLANNED',
        caption: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ]);

    await admin.from('shoot_sessions').insert({
      id: shootId,
      title: 'Séance prête',
      scheduled_at: shiftMs(now.toISOString(), 2 * 3600 * 1000),
      location: null,
      status: 'PLANNED',
      created_by_id: alexId,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });

    const res = await apiRequest('/api/v1/cockpit', {
      headers: { cookie: alexCookie },
    });

    expect(res.status).toBe(200);
    const cockpit = ((await res.json()) as ApiResponse<CockpitSummary>).data;

    expect(cockpit.publicationStats.publishedThisWeekCount).toBe(2);
    const expectedInMonth = [weekInfo.startIso, weekInfo.endIso].filter(
      (iso) => iso >= monthStartIso && iso <= monthEndIso,
    ).length;
    expect(cockpit.publicationStats.publishedThisMonthCount).toBe(expectedInMonth);

    expect(cockpit.nextPublication).toMatchObject({
      contentItemId: ideaContentId,
      isReady: false,
      missingItems: ['Tournage à réaliser', 'Légende à rédiger'],
    });
    expect(cockpit.nextShootSession).toMatchObject({
      id: shootId,
      location: null,
      remainingShotsCount: 0,
      uncheckedGearCount: 0,
    });
  });

  it('filtre les données des réseaux désactivés (snapshots, objectifs avant LIMIT, créneaux, stats) sans perte et gère 0 réseau actif', async () => {
    const now = new Date();
    const isoOffsetMs = (ms: number) => new Date(now.getTime() + ms).toISOString();
    const dayMs = 24 * 3600 * 1000;
    const contentId = randomUUID();

    await admin.from('content_items').insert({
      id: contentId,
      title: 'Vidéo multi-réseaux Lot 5',
      pillar: 'ATHLETICS',
      format: 'SHORT',
      status: 'READY',
      priority: 'HIGH',
      hook: 'Hook prêt',
      script_notes: 'Notes prêtes',
      assignee_id: alexId,
      created_by_id: alexId,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });

    await admin.from('publication_slots').insert([
      {
        id: randomUUID(),
        content_item_id: contentId,
        platform: 'YOUTUBE_SHORT',
        scheduled_at: isoOffsetMs(3600 * 1000),
        status: 'PLANNED',
        caption: 'Caption YT',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentId,
        platform: 'INSTAGRAM_REEL',
        scheduled_at: isoOffsetMs(5 * 3600 * 1000),
        status: 'PLANNED',
        caption: 'Caption IG',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentId,
        platform: 'YOUTUBE_LONG',
        scheduled_at: isoOffsetMs(-1000),
        status: 'PUBLISHED',
        published_at: isoOffsetMs(-1000),
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ]);

    await admin.from('metric_snapshots').insert({
      id: randomUUID(),
      platform: 'YOUTUBE',
      recorded_at: isoOffsetMs(-dayMs),
      followers_count: 1500,
      monthly_views: 20000,
      created_by_id: alexId,
      created_at: now.toISOString(),
    });

    await admin.from('goals').insert([
      {
        id: randomUUID(),
        title: 'Objectif YT prioritaire',
        platform: 'YOUTUBE',
        metric_type: 'FOLLOWERS',
        target_value: 2000,
        current_value: 0,
        deadline: isoOffsetMs(1 * dayMs),
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        title: 'Objectif YT cadence',
        platform: 'YOUTUBE',
        metric_type: 'POSTS_PER_WEEK',
        target_value: 2,
        current_value: 0,
        deadline: isoOffsetMs(2 * dayMs),
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        title: 'Objectif IG 1',
        platform: 'INSTAGRAM',
        metric_type: 'FOLLOWERS',
        target_value: 5000,
        current_value: 0,
        deadline: isoOffsetMs(3 * dayMs),
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        title: 'Objectif TT 2',
        platform: 'TIKTOK',
        metric_type: 'FOLLOWERS',
        target_value: 10000,
        current_value: 0,
        deadline: isoOffsetMs(4 * dayMs),
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        title: 'Objectif Global 3',
        platform: 'GLOBAL',
        metric_type: 'MILESTONE',
        target_value: 10,
        current_value: 2,
        deadline: isoOffsetMs(5 * dayMs),
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        title: 'Objectif Global 4',
        platform: 'GLOBAL',
        metric_type: 'POSTS_PER_WEEK',
        target_value: 4,
        current_value: 0,
        deadline: isoOffsetMs(6 * dayMs),
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ]);

    // 1. Par défaut YOUTUBE OFF
    const resDefault = await apiRequest('/api/v1/cockpit', {
      headers: { cookie: alexCookie },
    });
    expect(resDefault.status).toBe(200);
    const cockpitDefault = ((await resDefault.json()) as ApiResponse<CockpitSummary>).data;

    expect(cockpitDefault.enabledPlatforms).toEqual(['INSTAGRAM', 'TIKTOK']);
    expect(cockpitDefault.latestSnapshotsByPlatform.YOUTUBE).toBeNull();
    expect(cockpitDefault.nextPublication?.platform).toBe('INSTAGRAM_REEL');
    expect(cockpitDefault.publicationStats.publishedThisWeekCount).toBe(0);
    expect(cockpitDefault.publicationStats.publishedThisMonthCount).toBe(0);
    expect(cockpitDefault.publicationStats.activePublicationGoals.map((g) => g.title)).toEqual([
      'Objectif Global 4',
    ]);
    expect(cockpitDefault.followerGoals.map((g) => g.title)).toEqual([
      'Objectif IG 1',
      'Objectif TT 2',
    ]);
    expect(cockpitDefault.upcomingMajorGoals.map((g) => g.title)).toEqual([
      'Objectif IG 1',
      'Objectif TT 2',
      'Objectif Global 3',
      'Objectif Global 4',
    ]);

    // 2. Réactivation de YOUTUBE
    const enableYtRes = await apiRequest('/api/v1/settings/social-networks/YOUTUBE', {
      method: 'PATCH',
      headers: { cookie: alexCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
    expect(enableYtRes.status).toBe(200);

    const resWithYt = await apiRequest('/api/v1/cockpit', {
      headers: { cookie: alexCookie },
    });
    const cockpitWithYt = ((await resWithYt.json()) as ApiResponse<CockpitSummary>).data;
    expect(cockpitWithYt.enabledPlatforms).toEqual(['INSTAGRAM', 'TIKTOK', 'YOUTUBE']);
    expect(cockpitWithYt.latestSnapshotsByPlatform.YOUTUBE?.followersCount).toBe(1500);
    expect(cockpitWithYt.nextPublication?.platform).toBe('YOUTUBE_SHORT');
    expect(cockpitWithYt.publicationStats.publishedThisWeekCount).toBe(1);
    expect(cockpitWithYt.upcomingMajorGoals.map((g) => g.title)).toEqual([
      'Objectif YT prioritaire',
      'Objectif YT cadence',
      'Objectif IG 1',
      'Objectif TT 2',
    ]);

    // 3. 0 réseau actif
    for (const platform of ['INSTAGRAM', 'TIKTOK', 'YOUTUBE'] as const) {
      await apiRequest(`/api/v1/settings/social-networks/${platform}`, {
        method: 'PATCH',
        headers: { cookie: alexCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });
    }

    const resNone = await apiRequest('/api/v1/cockpit', {
      headers: { cookie: alexCookie },
    });
    expect(resNone.status).toBe(200);
    const cockpitNone = ((await resNone.json()) as ApiResponse<CockpitSummary>).data;
    expect(cockpitNone.enabledPlatforms).toEqual([]);
    expect(cockpitNone.latestSnapshotsByPlatform).toEqual({
      INSTAGRAM: null,
      TIKTOK: null,
      YOUTUBE: null,
    });
    expect(cockpitNone.nextPublication).toBeNull();
    expect(cockpitNone.publicationStats.publishedThisWeekCount).toBe(0);
    expect(cockpitNone.publicationStats.publishedThisMonthCount).toBe(0);
    expect(cockpitNone.followerGoals).toEqual([]);
    expect(cockpitNone.upcomingMajorGoals.map((g) => g.title)).toEqual([
      'Objectif Global 3',
      'Objectif Global 4',
    ]);
  });
});
