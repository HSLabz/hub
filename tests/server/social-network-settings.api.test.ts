import { randomUUID } from 'node:crypto';
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiListResponse, ApiResponse } from '#shared/types/api';
import type {
  Goal,
  MetricSnapshotsOverview,
} from '#shared/types/goals';
import type { SocialNetworkSetting } from '#shared/types/settings';
import loginHandler from '../../server/api/v1/auth/login.post';
import goalsGetHandler from '../../server/api/v1/goals/index.get';
import goalsPostHandler from '../../server/api/v1/goals/index.post';
import metricSnapshotsGetHandler from '../../server/api/v1/metric-snapshots/index.get';
import metricSnapshotsPostHandler from '../../server/api/v1/metric-snapshots/index.post';
import metricSnapshotsOverviewGetHandler from '../../server/api/v1/metric-snapshots/overview.get';
import socialNetworksGetHandler from '../../server/api/v1/settings/social-networks/index.get';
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

describe('API v1 /api/v1/settings/social-networks (Paramètres Réseaux Sociaux)', () => {
  const store = createInMemorySupabaseStore();
  let admin: AppSupabaseClient;
  let requestHandler: (req: Request) => Promise<Response>;
  let authCookie = '';
  let alexId = '';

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
    router.get('/api/v1/settings/social-networks', socialNetworksGetHandler);
    router.patch('/api/v1/settings/social-networks/:platform', socialNetworkPatchHandler);
    router.get('/api/v1/goals', goalsGetHandler);
    router.post('/api/v1/goals', goalsPostHandler);
    router.get('/api/v1/metric-snapshots', metricSnapshotsGetHandler);
    router.get('/api/v1/metric-snapshots/overview', metricSnapshotsOverviewGetHandler);
    router.post('/api/v1/metric-snapshots', metricSnapshotsPostHandler);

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

  beforeEach(() => {
    store.resetBusinessTables();
  });

  it('retourne 401 UNAUTHORIZED sans session valide sur GET et PATCH', async () => {
    const unauthGet = await apiRequest('/api/v1/settings/social-networks');
    expect(unauthGet.status).toBe(401);
    expect(((await unauthGet.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');

    const forgedPatch = await apiRequest('/api/v1/settings/social-networks/INSTAGRAM', {
      method: 'PATCH',
      headers: {
        cookie: `${TEST_AUTH_COOKIE_NAME}=forged-token`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ enabled: false }),
    });
    expect(forgedPatch.status).toBe(401);
    expect(((await forgedPatch.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');
  });

  it('auto-seed de façon idempotente sur base vide et retourne les 3 réseaux triés par sortOrder', async () => {
    const res1 = await apiRequest('/api/v1/settings/social-networks', {
      headers: { cookie: authCookie },
    });
    expect(res1.status).toBe(200);
    const list1 = ((await res1.json()) as ApiResponse<SocialNetworkSetting[]>).data;

    expect(list1).toHaveLength(3);
    expect(
      list1.map((item) => ({
        platform: item.platform,
        enabled: item.enabled,
        colorHex: item.colorHex,
        sortOrder: item.sortOrder,
      })),
    ).toEqual([
      { platform: 'INSTAGRAM', enabled: true, colorHex: '#E1306C', sortOrder: 0 },
      { platform: 'TIKTOK', enabled: true, colorHex: '#0891B2', sortOrder: 1 },
      { platform: 'YOUTUBE', enabled: false, colorHex: '#DC2626', sortOrder: 2 },
    ]);
    for (const item of list1) {
      expect(item.updatedAt).toMatch(ISO_UTC_REGEX);
    }

    const res2 = await apiRequest('/api/v1/settings/social-networks', {
      headers: { cookie: authCookie },
    });
    expect(res2.status).toBe(200);
    const list2 = ((await res2.json()) as ApiResponse<SocialNetworkSetting[]>).data;
    expect(list2).toEqual(list1);
  });

  it('valide Zod (400) sur plateforme invalide, payload vide et format couleur #RRGGBB', async () => {
    const invalidPlatform = await apiRequest('/api/v1/settings/social-networks/FACEBOOK', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
    expect(invalidPlatform.status).toBe(400);
    expect(((await invalidPlatform.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    const lowercasePlatform = await apiRequest('/api/v1/settings/social-networks/youtube', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
    expect(lowercasePlatform.status).toBe(400);
    expect(((await lowercasePlatform.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    const emptyBody = await apiRequest('/api/v1/settings/social-networks/INSTAGRAM', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(emptyBody.status).toBe(400);

    const nonBooleanEnabled = await apiRequest('/api/v1/settings/social-networks/INSTAGRAM', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: 'true' }),
    });
    expect(nonBooleanEnabled.status).toBe(400);

    for (const badHex of ['#FFF', 'E1306C', '#GGGGGG', '#1234567', '#12345z', 'red', '']) {
      const badColorRes = await apiRequest('/api/v1/settings/social-networks/TIKTOK', {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ colorHex: badHex }),
      });
      expect(badColorRes.status).toBe(400);
      expect(((await badColorRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('met à jour enabled et colorHex (normalisé en majuscules) et persiste en base', async () => {
    const patchYtRes = await apiRequest('/api/v1/settings/social-networks/YOUTUBE', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true, colorHex: '  #ff5a1f  ' }),
    });
    expect(patchYtRes.status).toBe(200);
    const updatedYt = ((await patchYtRes.json()) as ApiResponse<SocialNetworkSetting>).data;
    expect(updatedYt.platform).toBe('YOUTUBE');
    expect(updatedYt.enabled).toBe(true);
    expect(updatedYt.colorHex).toBe('#FF5A1F');
    expect(updatedYt.updatedAt).toMatch(ISO_UTC_REGEX);

    const patchTtRes = await apiRequest('/api/v1/settings/social-networks/TIKTOK', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: false }),
    });
    expect(patchTtRes.status).toBe(200);
    const updatedTt = ((await patchTtRes.json()) as ApiResponse<SocialNetworkSetting>).data;
    expect(updatedTt.enabled).toBe(false);
    expect(updatedTt.colorHex).toBe('#0891B2');

    const getRes = await apiRequest('/api/v1/settings/social-networks', {
      headers: { cookie: authCookie },
    });
    const settings = ((await getRes.json()) as ApiResponse<SocialNetworkSetting[]>).data;
    expect(settings.map((s) => ({ platform: s.platform, enabled: s.enabled, colorHex: s.colorHex }))).toEqual([
      { platform: 'INSTAGRAM', enabled: true, colorHex: '#E1306C' },
      { platform: 'TIKTOK', enabled: false, colorHex: '#0891B2' },
      { platform: 'YOUTUBE', enabled: true, colorHex: '#FF5A1F' },
    ]);
  });

  it('exclut les réseaux désactivés des agrégats GLOBAL (FOLLOWERS, POSTS_PER_WEEK) et overview sans supprimer les données', async () => {
    const now = new Date();
    const { weekStartIso } = getUtcCurrentWeekBounds(now);
    const midWeekIso = new Date(Date.parse(weekStartIso) + 6 * 3600 * 1000).toISOString();
    const contentId = randomUUID();

    await admin.from('content_items').insert({
      id: contentId,
      title: 'Vidéo multi-plateforme',
      pillar: 'ATHLETICS',
      format: 'SHORT',
      status: 'PUBLISHED',
      priority: 'HIGH',
      created_by_id: alexId,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });

    await admin.from('publication_slots').insert([
      {
        id: randomUUID(),
        content_item_id: contentId,
        platform: 'INSTAGRAM_REEL',
        scheduled_at: midWeekIso,
        status: 'PUBLISHED',
        published_at: midWeekIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentId,
        platform: 'TIKTOK',
        scheduled_at: midWeekIso,
        status: 'PUBLISHED',
        published_at: midWeekIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: contentId,
        platform: 'YOUTUBE_SHORT',
        scheduled_at: midWeekIso,
        status: 'PUBLISHED',
        published_at: midWeekIso,
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ]);

    await admin.from('metric_snapshots').insert([
      {
        id: randomUUID(),
        platform: 'INSTAGRAM',
        recorded_at: now.toISOString(),
        followers_count: 3000,
        monthly_views: 50000,
        created_by_id: alexId,
        created_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        platform: 'TIKTOK',
        recorded_at: now.toISOString(),
        followers_count: 6000,
        monthly_views: 100000,
        created_by_id: alexId,
        created_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        platform: 'YOUTUBE',
        recorded_at: now.toISOString(),
        followers_count: 1500,
        monthly_views: 25000,
        created_by_id: alexId,
        created_at: now.toISOString(),
      },
    ]);

    await admin.from('goals').insert([
      {
        id: randomUUID(),
        title: 'Abonnés Global',
        platform: 'GLOBAL',
        metric_type: 'FOLLOWERS',
        target_value: 20000,
        current_value: 123,
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
      {
        id: randomUUID(),
        title: 'Cadence Global',
        platform: 'GLOBAL',
        metric_type: 'POSTS_PER_WEEK',
        target_value: 5,
        current_value: 0,
        status: 'ACTIVE',
        created_at: now.toISOString(),
        updated_at: now.toISOString(),
      },
    ]);

    const overviewDefault = ((await (await apiRequest('/api/v1/metric-snapshots/overview', {
      headers: { cookie: authCookie },
    })).json()) as ApiResponse<MetricSnapshotsOverview>).data;
    expect(overviewDefault.totalFollowers).toBe(9000);
    expect(overviewDefault.totalMonthlyViews).toBe(150000);

    const goalsDefault = ((await (await apiRequest('/api/v1/goals', {
      headers: { cookie: authCookie },
    })).json()) as ApiListResponse<Goal>).data;
    expect(goalsDefault.find((g) => g.title === 'Abonnés Global')?.effectiveCurrentValue).toBe(9000);
    expect(goalsDefault.find((g) => g.title === 'Cadence Global')?.effectiveCurrentValue).toBe(2);

    await apiRequest('/api/v1/settings/social-networks/YOUTUBE', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });

    const overviewWithYt = ((await (await apiRequest('/api/v1/metric-snapshots/overview', {
      headers: { cookie: authCookie },
    })).json()) as ApiResponse<MetricSnapshotsOverview>).data;
    expect(overviewWithYt.totalFollowers).toBe(10500);
    expect(overviewWithYt.totalMonthlyViews).toBe(175000);

    const goalsWithYt = ((await (await apiRequest('/api/v1/goals', {
      headers: { cookie: authCookie },
    })).json()) as ApiListResponse<Goal>).data;
    expect(goalsWithYt.find((g) => g.title === 'Abonnés Global')?.effectiveCurrentValue).toBe(10500);
    expect(goalsWithYt.find((g) => g.title === 'Cadence Global')?.effectiveCurrentValue).toBe(3);

    for (const platform of ['INSTAGRAM', 'TIKTOK', 'YOUTUBE'] as const) {
      await apiRequest(`/api/v1/settings/social-networks/${platform}`, {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: false }),
      });
    }

    const overviewNone = ((await (await apiRequest('/api/v1/metric-snapshots/overview', {
      headers: { cookie: authCookie },
    })).json()) as ApiResponse<MetricSnapshotsOverview>).data;
    expect(overviewNone.totalFollowers).toBe(0);
    expect(overviewNone.totalMonthlyViews).toBe(0);

    const goalsNone = ((await (await apiRequest('/api/v1/goals', {
      headers: { cookie: authCookie },
    })).json()) as ApiListResponse<Goal>).data;
    expect(goalsNone.find((g) => g.title === 'Abonnés Global')?.effectiveCurrentValue).toBe(123);
    expect(goalsNone.find((g) => g.title === 'Abonnés Global')?.valueSource).toBe('MANUAL');
    expect(goalsNone.find((g) => g.title === 'Cadence Global')?.effectiveCurrentValue).toBe(0);

    const ytSnapshots = ((await (await apiRequest('/api/v1/metric-snapshots?platform=YOUTUBE', {
      headers: { cookie: authCookie },
    })).json()) as ApiListResponse<unknown>).data;
    expect(ytSnapshots).toHaveLength(1);
  });

  it('bascule GLOBAL FOLLOWERS en MANUAL si seul un réseau désactivé possède un relevé et conserve la couleur lors d’un PATCH partiel', async () => {
    const now = new Date();

    await admin.from('metric_snapshots').insert({
      id: randomUUID(),
      platform: 'YOUTUBE',
      recorded_at: now.toISOString(),
      followers_count: 4200,
      monthly_views: 80000,
      created_by_id: alexId,
      created_at: now.toISOString(),
    });
    await admin.from('goals').insert({
      id: randomUUID(),
      title: 'Abonnés Global fallback',
      platform: 'GLOBAL',
      metric_type: 'FOLLOWERS',
      target_value: 10000,
      current_value: 555,
      status: 'ACTIVE',
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
    });

    const colorOnlyRes = await apiRequest('/api/v1/settings/social-networks/YOUTUBE', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ colorHex: '#10b981' }),
    });
    expect(colorOnlyRes.status).toBe(200);
    const updatedYt = ((await colorOnlyRes.json()) as ApiResponse<SocialNetworkSetting>).data;
    expect(updatedYt.enabled).toBe(false);
    expect(updatedYt.colorHex).toBe('#10B981');

    const goalsWhenYtOff = ((await (await apiRequest('/api/v1/goals', {
      headers: { cookie: authCookie },
    })).json()) as ApiListResponse<Goal>).data;
    const globalGoalOff = goalsWhenYtOff.find((g) => g.title === 'Abonnés Global fallback');
    expect(globalGoalOff?.effectiveCurrentValue).toBe(555);
    expect(globalGoalOff?.valueSource).toBe('MANUAL');

    await apiRequest('/api/v1/settings/social-networks/YOUTUBE', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    });
    const goalsWhenYtOn = ((await (await apiRequest('/api/v1/goals', {
      headers: { cookie: authCookie },
    })).json()) as ApiListResponse<Goal>).data;
    const globalGoalOn = goalsWhenYtOn.find((g) => g.title === 'Abonnés Global fallback');
    expect(globalGoalOn?.effectiveCurrentValue).toBe(4200);
    expect(globalGoalOn?.valueSource).toBe('SNAPSHOTS');
  });
});
