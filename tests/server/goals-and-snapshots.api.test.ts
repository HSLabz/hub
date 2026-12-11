import { randomUUID } from 'node:crypto';
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiListResponse, ApiResponse } from '#shared/types/api';
import type {
  Goal,
  MetricSnapshot,
  MetricSnapshotsOverview,
} from '#shared/types/goals';
import loginHandler from '../../server/api/v1/auth/login.post';
import goalByIdDeleteHandler from '../../server/api/v1/goals/[id].delete';
import goalByIdPatchHandler from '../../server/api/v1/goals/[id].patch';
import goalsGetHandler from '../../server/api/v1/goals/index.get';
import goalsPostHandler from '../../server/api/v1/goals/index.post';
import metricSnapshotByIdDeleteHandler from '../../server/api/v1/metric-snapshots/[id].delete';
import metricSnapshotsGetHandler from '../../server/api/v1/metric-snapshots/index.get';
import metricSnapshotsPostHandler from '../../server/api/v1/metric-snapshots/index.post';
import metricSnapshotsOverviewGetHandler from '../../server/api/v1/metric-snapshots/overview.get';
import socialNetworkPatchHandler from '../../server/api/v1/settings/social-networks/[platform].patch';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import { getUtcCurrentWeekBounds } from '../../server/services/goals.service';
import type { AppSupabaseClient } from '../../server/utils/supabase';
import {
  createInMemorySupabaseStore,
  extractTestAuthCookie,
  TEST_AUTH_COOKIE_NAME,
} from '../mocks/supabase-in-memory';

const ISO_UTC_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('API v1 /api/v1/goals & /api/v1/metric-snapshots (Objectifs & Croissance)', () => {
  const store = createInMemorySupabaseStore();
  let admin: AppSupabaseClient;
  let requestHandler: (req: Request) => Promise<Response>;
  let authCookie = '';
  let alexId = '';
  let contentItemId = '';

  async function apiRequest(path: string, init?: RequestInit): Promise<Response> {
    return requestHandler(new Request(`http://localhost${path}`, init));
  }

  beforeAll(async () => {
    const { alex } = store.seedFounders();
    alexId = alex.id;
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
    router.get('/api/v1/goals', goalsGetHandler);
    router.post('/api/v1/goals', goalsPostHandler);
    router.patch('/api/v1/goals/:id', goalByIdPatchHandler);
    router.delete('/api/v1/goals/:id', goalByIdDeleteHandler);
    router.get('/api/v1/metric-snapshots', metricSnapshotsGetHandler);
    router.get('/api/v1/metric-snapshots/overview', metricSnapshotsOverviewGetHandler);
    router.post('/api/v1/metric-snapshots', metricSnapshotsPostHandler);
    router.delete('/api/v1/metric-snapshots/:id', metricSnapshotByIdDeleteHandler);
    router.patch('/api/v1/settings/social-networks/:platform', socialNetworkPatchHandler);

    app.use(router);
    requestHandler = toWebHandler(app);

    const loginRes = await apiRequest('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'alex@socialmanager.local',
        password: 'TrackStudio2026!',
      }),
    });
    const cookie = extractTestAuthCookie(loginRes.headers.get('set-cookie'));
    if (!cookie) {
      throw new Error('Expected login cookie');
    }
    authCookie = cookie;
  });

  beforeEach(async () => {
    store.resetBusinessTables();

    const now = new Date().toISOString();
    contentItemId = randomUUID();
    const { error } = await admin.from('content_items').insert({
      id: contentItemId,
      title: 'Vidéo test objectifs',
      pillar: 'ATHLETICS',
      format: 'SHORT',
      status: 'READY',
      priority: 'MEDIUM',
      assignee_id: alexId,
      created_by_id: alexId,
      created_at: now,
      updated_at: now,
    });
    if (error) {
      throw new Error(error.message);
    }
  });

  it('retourne 401 UNAUTHORIZED sur les 8 endpoints sans session valide', async () => {
    const id = randomUUID();
    const responses = await Promise.all([
      apiRequest('/api/v1/goals'),
      apiRequest('/api/v1/goals', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Cap', targetValue: 100 }),
      }),
      apiRequest(`/api/v1/goals/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Maj' }),
      }),
      apiRequest(`/api/v1/goals/${id}`, { method: 'DELETE' }),
      apiRequest('/api/v1/metric-snapshots'),
      apiRequest('/api/v1/metric-snapshots/overview'),
      apiRequest('/api/v1/metric-snapshots', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ platform: 'INSTAGRAM', followersCount: 100 }),
      }),
      apiRequest(`/api/v1/metric-snapshots/${id}`, { method: 'DELETE' }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(((await res.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');
    }
  });

  it('valide Zod (400) et gère les ressources introuvables (404)', async () => {
    // targetValue < 1
    expect(
      (
        await apiRequest('/api/v1/goals', {
          method: 'POST',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ title: 'Cap', targetValue: 0 }),
        })
      ).status,
    ).toBe(400);

    // currentValue négatif
    expect(
      (
        await apiRequest('/api/v1/goals', {
          method: 'POST',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ title: 'Cap', targetValue: 100, currentValue: -1 }),
        })
      ).status,
    ).toBe(400);

    // followersCount négatif et monthlyViews flottant
    expect(
      (
        await apiRequest('/api/v1/metric-snapshots', {
          method: 'POST',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ platform: 'INSTAGRAM', followersCount: -5 }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest('/api/v1/metric-snapshots', {
          method: 'POST',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ platform: 'INSTAGRAM', followersCount: 10, monthlyViews: 12.4 }),
        })
      ).status,
    ).toBe(400);

    // UUID invalides
    expect(
      (
        await apiRequest('/api/v1/goals/bad-uuid', {
          method: 'PATCH',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ title: 'Maj' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest('/api/v1/goals/bad-uuid', {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest('/api/v1/metric-snapshots/bad-uuid', {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(400);

    // Goal valide -> PATCH vide -> 400
    const createdGoalRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Milestone', metricType: 'MILESTONE', targetValue: 10 }),
    });
    const createdGoal = ((await createdGoalRes.json()) as ApiResponse<Goal>).data;

    expect(
      (
        await apiRequest(`/api/v1/goals/${createdGoal.id}`, {
          method: 'PATCH',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({}),
        })
      ).status,
    ).toBe(400);

    // 404 sur IDs inconnus
    expect(
      (
        await apiRequest(`/api/v1/goals/${randomUUID()}`, {
          method: 'PATCH',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ title: 'X' }),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await apiRequest(`/api/v1/goals/${randomUUID()}`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await apiRequest(`/api/v1/metric-snapshots/${randomUUID()}`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(404);
  });

  it('calcule getUtcCurrentWeekBounds sur les bornes lundi 00:00:00.000Z -> dimanche 23:59:59.999Z (passage de mois, année, bissextile)', () => {
    const sunday = new Date('2026-03-01T23:59:59.000Z');
    expect(getUtcCurrentWeekBounds(sunday)).toEqual({
      weekStartIso: '2026-02-23T00:00:00.000Z',
      weekEndIso: '2026-03-01T23:59:59.999Z',
    });

    const monday = new Date('2026-03-02T00:00:00.000Z');
    expect(getUtcCurrentWeekBounds(monday)).toEqual({
      weekStartIso: '2026-03-02T00:00:00.000Z',
      weekEndIso: '2026-03-08T23:59:59.999Z',
    });

    expect(getUtcCurrentWeekBounds(new Date('2026-01-01T00:00:00.000Z'))).toEqual({
      weekStartIso: '2025-12-29T00:00:00.000Z',
      weekEndIso: '2026-01-04T23:59:59.999Z',
    });

    expect(getUtcCurrentWeekBounds(new Date('2024-02-29T12:00:00.000Z'))).toEqual({
      weekStartIso: '2024-02-26T00:00:00.000Z',
      weekEndIso: '2024-03-03T23:59:59.999Z',
    });
  });

  it('calcule dynamiquement POSTS_PER_WEEK sur la semaine UTC courante (GLOBAL, INSTAGRAM, TIKTOK, YOUTUBE) avec bornes strictes à 1ms près', async () => {
    const now = new Date();
    const { weekStartIso, weekEndIso } = getUtcCurrentWeekBounds(now);
    const weekStartMs = new Date(weekStartIso).getTime();
    const weekEndMs = new Date(weekEndIso).getTime();
    const justBeforeStartIso = new Date(weekStartMs - 1).toISOString();
    const justAfterEndIso = new Date(weekEndMs + 1).toISOString();
    const midWeekIso = new Date(weekStartMs + 12 * 3600 * 1000).toISOString();

    await admin.from('publication_slots').insert([
      {
        id: randomUUID(),
        content_item_id: contentItemId,
        platform: 'INSTAGRAM_REEL',
        scheduled_at: justBeforeStartIso,
        status: 'PUBLISHED',
        published_at: weekStartIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentItemId,
        platform: 'INSTAGRAM_POST',
        scheduled_at: midWeekIso,
        status: 'PUBLISHED',
        published_at: midWeekIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentItemId,
        platform: 'TIKTOK',
        scheduled_at: weekEndIso,
        status: 'PUBLISHED',
        published_at: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentItemId,
        platform: 'YOUTUBE_SHORT',
        scheduled_at: midWeekIso,
        status: 'PLANNED',
        published_at: null,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentItemId,
        platform: 'YOUTUBE_LONG',
        scheduled_at: midWeekIso,
        status: 'SKIPPED',
        published_at: midWeekIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentItemId,
        platform: 'INSTAGRAM_POST',
        scheduled_at: justBeforeStartIso,
        status: 'PUBLISHED',
        published_at: justBeforeStartIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentItemId,
        platform: 'YOUTUBE_LONG',
        scheduled_at: justAfterEndIso,
        status: 'PUBLISHED',
        published_at: justAfterEndIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ]);

    const globalGoalRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: '4 vidéos / semaine',
        platform: 'GLOBAL',
        metricType: 'POSTS_PER_WEEK',
        targetValue: 4,
        currentValue: 0,
      }),
    });
    expect(globalGoalRes.status).toBe(201);
    const globalGoal = ((await globalGoalRes.json()) as ApiResponse<Goal>).data;
    expect(globalGoal.currentValue).toBe(0);
    expect(globalGoal.effectiveCurrentValue).toBe(3);
    expect(globalGoal.progressPercent).toBe(75);
    expect(globalGoal.valueSource).toBe('PUBLICATIONS');

    const igGoalRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: '2 IG / semaine',
        platform: 'INSTAGRAM',
        metricType: 'POSTS_PER_WEEK',
        targetValue: 2,
      }),
    });
    const igGoal = ((await igGoalRes.json()) as ApiResponse<Goal>).data;
    expect(igGoal.effectiveCurrentValue).toBe(2);
    expect(igGoal.progressPercent).toBe(100);

    const ttGoalRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: '2 TikTok / semaine',
        platform: 'TIKTOK',
        metricType: 'POSTS_PER_WEEK',
        targetValue: 2,
      }),
    });
    const ttGoal = ((await ttGoalRes.json()) as ApiResponse<Goal>).data;
    expect(ttGoal.effectiveCurrentValue).toBe(1);
    expect(ttGoal.progressPercent).toBe(50);

    const ytGoalRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: '1 YouTube / semaine',
        platform: 'YOUTUBE',
        metricType: 'POSTS_PER_WEEK',
        targetValue: 1,
      }),
    });
    const ytGoal = ((await ytGoalRes.json()) as ApiResponse<Goal>).data;
    expect(ytGoal.effectiveCurrentValue).toBe(0);
    expect(ytGoal.progressPercent).toBe(0);
  });

  it('gère les relevés MetricSnapshot (tri, deltas, overview) et calcule dynamiquement FOLLOWERS, VIEWS et MILESTONE', async () => {
    const emptyOverviewRes = await apiRequest('/api/v1/metric-snapshots/overview', {
      headers: { cookie: authCookie },
    });
    expect(emptyOverviewRes.status).toBe(200);
    const emptyOverview =
      ((await emptyOverviewRes.json()) as ApiResponse<MetricSnapshotsOverview>).data;
    expect(emptyOverview.totalFollowers).toBe(0);
    expect(emptyOverview.totalMonthlyViews).toBe(0);
    expect(emptyOverview.platforms.map((p) => p.platform)).toEqual([
      'INSTAGRAM',
      'TIKTOK',
      'YOUTUBE',
    ]);
    expect(emptyOverview.platforms.every((p) => p.latest === null && p.followersDelta === null)).toBe(
      true,
    );

    const globalFollowersRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Cap 15k abonnés',
        platform: 'GLOBAL',
        metricType: 'FOLLOWERS',
        targetValue: 15000,
        currentValue: 1200,
        deadline: '2026-12-30T12:00:00+01:00',
      }),
    });
    const globalFollowers = ((await globalFollowersRes.json()) as ApiResponse<Goal>).data;
    expect(globalFollowers.effectiveCurrentValue).toBe(1200);
    expect(globalFollowers.valueSource).toBe('MANUAL');
    expect(globalFollowers.deadline).toBe('2026-12-30T11:00:00.000Z');

    await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Cap 5k IG',
        platform: 'INSTAGRAM',
        metricType: 'FOLLOWERS',
        targetValue: 5000,
        currentValue: 0,
        deadline: '2026-12-20T10:00:00Z',
      }),
    });

    await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: '50k vues YT',
        platform: 'YOUTUBE',
        metricType: 'VIEWS',
        targetValue: 50000,
        currentValue: 500,
      }),
    });

    await new Promise((resolve) => setTimeout(resolve, 2));

    await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Vues globales manuelles',
        platform: 'GLOBAL',
        metricType: 'VIEWS',
        targetValue: 200000,
        currentValue: 40000,
      }),
    });

    await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Publier série France',
        platform: 'GLOBAL',
        metricType: 'MILESTONE',
        targetValue: 10,
        currentValue: 15,
        status: 'PAUSED',
      }),
    });

    const igNewRes = await apiRequest('/api/v1/metric-snapshots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        platform: 'INSTAGRAM',
        recordedAt: '2026-12-08T19:00:00+01:00',
        followersCount: 3620,
        monthlyViews: 61200,
        notes: '   ',
      }),
    });
    expect(igNewRes.status).toBe(201);
    const igNew = ((await igNewRes.json()) as ApiResponse<MetricSnapshot>).data;
    expect(igNew.recordedAt).toBe('2026-12-08T18:00:00.000Z');
    expect(igNew.notes).toBeNull();
    expect(igNew.createdBy?.name).toBe('Alex');

    await apiRequest('/api/v1/metric-snapshots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        platform: 'INSTAGRAM',
        recordedAt: '2026-12-01T18:00:00Z',
        followersCount: 3190,
        monthlyViews: 46500,
      }),
    });

    await apiRequest('/api/v1/metric-snapshots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        platform: 'TIKTOK',
        recordedAt: '2026-12-08T18:00:00Z',
        followersCount: 6840,
        monthlyViews: 149500,
      }),
    });

    await apiRequest('/api/v1/metric-snapshots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        platform: 'YOUTUBE',
        recordedAt: '2026-12-01T18:00:00Z',
        followersCount: 1000,
        monthlyViews: 28400,
      }),
    });
    const ytLatestRes = await apiRequest('/api/v1/metric-snapshots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        platform: 'YOUTUBE',
        recordedAt: '',
        followersCount: 1120,
        monthlyViews: '',
      }),
    });
    expect(ytLatestRes.status).toBe(201);
    const ytLatest = ((await ytLatestRes.json()) as ApiResponse<MetricSnapshot>).data;
    expect(ytLatest.recordedAt).toMatch(ISO_UTC_REGEX);
    expect(ytLatest.monthlyViews).toBeNull();

    const overviewOffRes = await apiRequest('/api/v1/metric-snapshots/overview', {
      headers: { cookie: authCookie },
    });
    const overviewOff = ((await overviewOffRes.json()) as ApiResponse<MetricSnapshotsOverview>).data;
    expect(overviewOff.totalFollowers).toBe(3620 + 6840);
    expect(overviewOff.totalMonthlyViews).toBe(61200 + 149500);

    const enableYtRes = await apiRequest('/api/v1/settings/social-networks/YOUTUBE', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
    expect(enableYtRes.status).toBe(200);

    const overviewRes = await apiRequest('/api/v1/metric-snapshots/overview', {
      headers: { cookie: authCookie },
    });
    const overview = ((await overviewRes.json()) as ApiResponse<MetricSnapshotsOverview>).data;
    expect(overview.totalFollowers).toBe(3620 + 6840 + 1120);
    expect(overview.totalMonthlyViews).toBe(61200 + 149500);

    const igPlatform = overview.platforms.find((p) => p.platform === 'INSTAGRAM');
    expect(igPlatform?.history.map((h) => h.followersCount)).toEqual([3190, 3620]);
    expect(igPlatform?.latest?.followersCount).toBe(3620);
    expect(igPlatform?.previous?.followersCount).toBe(3190);
    expect(igPlatform?.followersDelta).toBe(430);
    expect(igPlatform?.monthlyViewsDelta).toBe(61200 - 46500);

    const ytPlatform = overview.platforms.find((p) => p.platform === 'YOUTUBE');
    expect(ytPlatform?.followersDelta).toBe(120);
    expect(ytPlatform?.monthlyViewsDelta).toBeNull();

    const listIgRes = await apiRequest('/api/v1/metric-snapshots?platform=INSTAGRAM', {
      headers: { cookie: authCookie },
    });
    const listIg = (await listIgRes.json()) as ApiListResponse<MetricSnapshot>;
    expect(listIg.data.map((s) => s.followersCount)).toEqual([3620, 3190]);

    const goalsListRes = await apiRequest('/api/v1/goals', {
      headers: { cookie: authCookie },
    });
    const goalsList = (await goalsListRes.json()) as ApiListResponse<Goal>;
    expect(goalsList.data.map((g) => g.title)).toEqual([
      'Cap 5k IG',
      'Cap 15k abonnés',
      'Vues globales manuelles',
      '50k vues YT',
      'Publier série France',
    ]);

    const byTitle = new Map(goalsList.data.map((g) => [g.title, g]));
    expect(byTitle.get('Cap 15k abonnés')?.effectiveCurrentValue).toBe(11580);
    expect(byTitle.get('Cap 15k abonnés')?.valueSource).toBe('SNAPSHOTS');
    expect(byTitle.get('Cap 15k abonnés')?.progressPercent).toBe(Math.round((11580 / 15000) * 100));

    expect(byTitle.get('Cap 5k IG')?.effectiveCurrentValue).toBe(3620);
    expect(byTitle.get('Cap 5k IG')?.valueSource).toBe('SNAPSHOTS');

    expect(byTitle.get('50k vues YT')?.effectiveCurrentValue).toBe(28400);
    expect(byTitle.get('50k vues YT')?.valueSource).toBe('SNAPSHOTS');

    expect(byTitle.get('Vues globales manuelles')?.effectiveCurrentValue).toBe(40000);
    expect(byTitle.get('Vues globales manuelles')?.valueSource).toBe('MANUAL');

    expect(byTitle.get('Publier série France')?.effectiveCurrentValue).toBe(15);
    expect(byTitle.get('Publier série France')?.progressPercent).toBe(100);
    expect(byTitle.get('Publier série France')?.valueSource).toBe('MANUAL');

    const deleteSnapRes = await apiRequest(`/api/v1/metric-snapshots/${igNew.id}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(deleteSnapRes.status).toBe(204);

    const goalsAfterDeleteRes = await apiRequest('/api/v1/goals?platform=INSTAGRAM', {
      headers: { cookie: authCookie },
    });
    const goalsAfterDelete = (await goalsAfterDeleteRes.json()) as ApiListResponse<Goal>;
    expect(goalsAfterDelete.data[0]?.effectiveCurrentValue).toBe(3190);
  });

  it('gère le CRUD complet PATCH (200) / DELETE (204) sur goals, les filtres/pagination et le repli MANUAL si monthlyViews=null partout ou snapshots supprimés', async () => {
    const [gYtFollowersRes, gYtViewsRes, gTtFollowersRes, snapYtRes] = await Promise.all([
      apiRequest('/api/v1/goals', {
        method: 'POST',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Cap 2k YouTube',
          platform: 'YOUTUBE',
          metricType: 'FOLLOWERS',
          targetValue: 2000,
          currentValue: 150,
          deadline: '2026-12-31T20:00:00Z',
        }),
      }),
      apiRequest('/api/v1/goals', {
        method: 'POST',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Vues YT manuelles si vues null',
          platform: 'YOUTUBE',
          metricType: 'VIEWS',
          targetValue: 10000,
          currentValue: 1200,
        }),
      }),
      apiRequest('/api/v1/goals', {
        method: 'POST',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          title: 'Cap 10k TikTok',
          platform: 'TIKTOK',
          metricType: 'FOLLOWERS',
          targetValue: 10000,
          currentValue: 500,
          status: 'PAUSED',
        }),
      }),
      apiRequest('/api/v1/metric-snapshots', {
        method: 'POST',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({
          platform: 'YOUTUBE',
          recordedAt: '2026-12-09T12:00:00Z',
          followersCount: 1120,
          monthlyViews: null,
        }),
      }),
    ]);

    const gYtFollowers = ((await gYtFollowersRes.json()) as ApiResponse<Goal>).data;
    const gYtViews = ((await gYtViewsRes.json()) as ApiResponse<Goal>).data;
    const gTtFollowers = ((await gTtFollowersRes.json()) as ApiResponse<Goal>).data;
    const snapYt = ((await snapYtRes.json()) as ApiResponse<MetricSnapshot>).data;

    const listBeforeRes = await apiRequest('/api/v1/goals?metricType=FOLLOWERS', {
      headers: { cookie: authCookie },
    });
    const listBefore = (await listBeforeRes.json()) as ApiListResponse<Goal>;
    expect(listBefore.meta.total).toBe(2);
    expect(listBefore.data.find((g) => g.id === gYtFollowers.id)?.effectiveCurrentValue).toBe(1120);
    expect(listBefore.data.find((g) => g.id === gYtFollowers.id)?.valueSource).toBe('SNAPSHOTS');
    expect(listBefore.data.find((g) => g.id === gTtFollowers.id)?.effectiveCurrentValue).toBe(500);
    expect(listBefore.data.find((g) => gTtFollowers.id === g.id)?.valueSource).toBe('MANUAL');

    const viewsListRes = await apiRequest('/api/v1/goals?metricType=VIEWS', {
      headers: { cookie: authCookie },
    });
    const viewsList = (await viewsListRes.json()) as ApiListResponse<Goal>;
    expect(viewsList.data.find((g) => g.id === gYtViews.id)?.effectiveCurrentValue).toBe(1200);
    expect(viewsList.data.find((g) => g.id === gYtViews.id)?.valueSource).toBe('MANUAL');

    const patchedRes = await apiRequest(`/api/v1/goals/${gYtFollowers.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Cap 1k YouTube atteint',
        targetValue: 1000,
        status: 'COMPLETED',
        deadline: '',
      }),
    });
    expect(patchedRes.status).toBe(200);
    const patched = ((await patchedRes.json()) as ApiResponse<Goal>).data;
    expect(patched.title).toBe('Cap 1k YouTube atteint');
    expect(patched.targetValue).toBe(1000);
    expect(patched.status).toBe('COMPLETED');
    expect(patched.deadline).toBeNull();
    expect(patched.completedAt).toMatch(ISO_UTC_REGEX);
    expect(patched.effectiveCurrentValue).toBe(1120);
    expect(patched.progressPercent).toBe(100);

    expect(
      (
        await apiRequest(`/api/v1/metric-snapshots/${snapYt.id}`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(204);

    const afterSnapDeleteRes = await apiRequest('/api/v1/goals?status=COMPLETED', {
      headers: { cookie: authCookie },
    });
    const afterSnapDelete = (await afterSnapDeleteRes.json()) as ApiListResponse<Goal>;
    expect(afterSnapDelete.data).toHaveLength(1);
    expect(afterSnapDelete.data[0]?.effectiveCurrentValue).toBe(150);
    expect(afterSnapDelete.data[0]?.valueSource).toBe('MANUAL');
    expect(afterSnapDelete.data[0]?.progressPercent).toBe(15);

    const pagedRes = await apiRequest('/api/v1/goals?page=2&limit=2', {
      headers: { cookie: authCookie },
    });
    const paged = (await pagedRes.json()) as ApiListResponse<Goal>;
    expect(paged.meta).toEqual({ total: 3, page: 2, limit: 2 });
    expect(paged.data).toHaveLength(1);

    const delGoalRes = await apiRequest(`/api/v1/goals/${gTtFollowers.id}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(delGoalRes.status).toBe(204);
    expect(
      (
        await apiRequest(`/api/v1/goals/${gTtFollowers.id}`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(404);

    expect(
      (await apiRequest('/api/v1/goals?status=UNKNOWN', { headers: { cookie: authCookie } })).status,
    ).toBe(400);
    expect(
      (
        await apiRequest('/api/v1/metric-snapshots?platform=GLOBAL', {
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest('/api/v1/metric-snapshots/overview', {
          headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=forged-cookie` },
        })
      ).status,
    ).toBe(401);
  });

  it('gère completedAt à la création et à la mise à jour (auto-remplissage COMPLETED, saisie manuelle, conservation, effacement et retour ACTIVE)', async () => {
    const activeRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Objectif actif',
        metricType: 'MILESTONE',
        targetValue: 10,
      }),
    });
    expect(activeRes.status).toBe(201);
    const activeGoal = ((await activeRes.json()) as ApiResponse<Goal>).data;
    expect(activeGoal.status).toBe('ACTIVE');
    expect(activeGoal.completedAt).toBeNull();

    const autoCompletedRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Objectif terminé auto',
        metricType: 'MILESTONE',
        targetValue: 5,
        status: 'COMPLETED',
      }),
    });
    expect(autoCompletedRes.status).toBe(201);
    const autoCompletedGoal = ((await autoCompletedRes.json()) as ApiResponse<Goal>).data;
    expect(autoCompletedGoal.completedAt).toMatch(ISO_UTC_REGEX);

    const manualCompletedRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Objectif terminé manuel',
        metricType: 'MILESTONE',
        targetValue: 5,
        status: 'COMPLETED',
        completedAt: '2026-11-15T14:30:00+01:00',
      }),
    });
    expect(manualCompletedRes.status).toBe(201);
    const manualCompletedGoal = ((await manualCompletedRes.json()) as ApiResponse<Goal>).data;
    expect(manualCompletedGoal.completedAt).toBe('2026-11-15T13:30:00.000Z');

    const invalidCompletedAtRes = await apiRequest('/api/v1/goals', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Date invalide',
        metricType: 'MILESTONE',
        targetValue: 5,
        completedAt: 'not-a-date',
      }),
    });
    expect(invalidCompletedAtRes.status).toBe(400);

    const patchCompleteRes = await apiRequest(`/api/v1/goals/${activeGoal.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    expect(patchCompleteRes.status).toBe(200);
    const patchCompleteGoal = ((await patchCompleteRes.json()) as ApiResponse<Goal>).data;
    expect(patchCompleteGoal.status).toBe('COMPLETED');
    expect(patchCompleteGoal.completedAt).toMatch(ISO_UTC_REGEX);

    const patchTitleRes = await apiRequest(`/api/v1/goals/${activeGoal.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Objectif actif renommé' }),
    });
    expect(patchTitleRes.status).toBe(200);
    const patchTitleGoal = ((await patchTitleRes.json()) as ApiResponse<Goal>).data;
    expect(patchTitleGoal.completedAt).toBe(patchCompleteGoal.completedAt);

    const patchManualDateRes = await apiRequest(`/api/v1/goals/${activeGoal.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ completedAt: '2026-12-01T10:00:00+01:00' }),
    });
    expect(patchManualDateRes.status).toBe(200);
    const patchManualDateGoal = ((await patchManualDateRes.json()) as ApiResponse<Goal>).data;
    expect(patchManualDateGoal.completedAt).toBe('2026-12-01T09:00:00.000Z');

    const patchClearRes = await apiRequest(`/api/v1/goals/${activeGoal.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ completedAt: '' }),
    });
    expect(patchClearRes.status).toBe(200);
    const patchClearGoal = ((await patchClearRes.json()) as ApiResponse<Goal>).data;
    expect(patchClearGoal.status).toBe('COMPLETED');
    expect(patchClearGoal.completedAt).toBeNull();

    const patchBackToActiveRes = await apiRequest(`/api/v1/goals/${manualCompletedGoal.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'ACTIVE' }),
    });
    expect(patchBackToActiveRes.status).toBe(200);
    const patchBackToActiveGoal = ((await patchBackToActiveRes.json()) as ApiResponse<Goal>).data;
    expect(patchBackToActiveGoal.status).toBe('ACTIVE');
    expect(patchBackToActiveGoal.completedAt).toBeNull();

    const patchPausedExplicitRes = await apiRequest(`/api/v1/goals/${autoCompletedGoal.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        status: 'ACTIVE',
        completedAt: '2026-12-05T08:00:00Z',
      }),
    });
    expect(patchPausedExplicitRes.status).toBe(200);
    const patchPausedExplicitGoal = ((await patchPausedExplicitRes.json()) as ApiResponse<Goal>).data;
    expect(patchPausedExplicitGoal.status).toBe('ACTIVE');
    expect(patchPausedExplicitGoal.completedAt).toBe('2026-12-05T08:00:00.000Z');
  });
});
