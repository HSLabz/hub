import { randomUUID } from 'node:crypto';
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiListResponse, ApiResponse } from '#shared/types/api';
import type { ContentItem, ContentItemDetail } from '#shared/types/editorial';
import loginHandler from '../../server/api/v1/auth/login.post';
import contentItemByIdDeleteHandler from '../../server/api/v1/content-items/[id].delete';
import contentItemByIdGetHandler from '../../server/api/v1/content-items/[id].get';
import contentItemByIdPatchHandler from '../../server/api/v1/content-items/[id].patch';
import contentItemsGetHandler from '../../server/api/v1/content-items/index.get';
import contentItemsPostHandler from '../../server/api/v1/content-items/index.post';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import type { AppSupabaseClient } from '../../server/utils/supabase';
import { createInMemorySupabaseStore, extractTestAuthCookie } from '../mocks/supabase-in-memory';

describe('API v1 /api/v1/content-items (Pipeline Vidéos)', () => {
  const store = createInMemorySupabaseStore();
  let admin: AppSupabaseClient;
  let requestHandler: (req: Request) => Promise<Response>;
  let authCookie = '';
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
    router.get('/api/v1/content-items', contentItemsGetHandler);
    router.post('/api/v1/content-items', contentItemsPostHandler);
    router.get('/api/v1/content-items/:id', contentItemByIdGetHandler);
    router.patch('/api/v1/content-items/:id', contentItemByIdPatchHandler);
    router.delete('/api/v1/content-items/:id', contentItemByIdDeleteHandler);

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

  it('retourne 401 UNAUTHORIZED sur les 5 endpoints sans session valide', async () => {
    const validId = randomUUID();
    const responses = await Promise.all([
      apiRequest('/api/v1/content-items'),
      apiRequest('/api/v1/content-items', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'Sans auth' }),
      }),
      apiRequest(`/api/v1/content-items/${validId}`),
      apiRequest(`/api/v1/content-items/${validId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'READY' }),
      }),
      apiRequest(`/api/v1/content-items/${validId}`, { method: 'DELETE' }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      const body = (await res.json()) as ApiErrorResponse;
      expect(body.error.code).toBe('UNAUTHORIZED');
    }
  });

  it('valide les UUID params, champs requis, URLs HTTP/HTTPS et rejette un PATCH vide (400 VALIDATION_ERROR)', async () => {
    const badUuidRes = await apiRequest('/api/v1/content-items/not-a-uuid', {
      headers: { cookie: authCookie },
    });
    expect(badUuidRes.status).toBe(400);
    expect(((await badUuidRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    const badUuidPatchRes = await apiRequest('/api/v1/content-items/not-a-uuid', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'READY' }),
    });
    expect(badUuidPatchRes.status).toBe(400);
    expect(((await badUuidPatchRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    const badUuidDeleteRes = await apiRequest('/api/v1/content-items/not-a-uuid', {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(badUuidDeleteRes.status).toBe(400);
    expect(((await badUuidDeleteRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    const badQueryRes = await apiRequest(
      '/api/v1/content-items?status=INVALID&assigneeId=bad-id&limit=101&page=0',
      { headers: { cookie: authCookie } },
    );
    expect(badQueryRes.status).toBe(400);
    expect(((await badQueryRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    const badCreateRes = await apiRequest('/api/v1/content-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: '   ',
        rushLink: 'ftp://drive.example.com/file',
        assigneeId: 'invalid-uuid',
      }),
    });
    expect(badCreateRes.status).toBe(400);
    const badCreateBody = (await badCreateRes.json()) as ApiErrorResponse;
    expect(badCreateBody.error.code).toBe('VALIDATION_ERROR');
    expect(badCreateBody.error.details.map((d) => d.field)).toEqual(
      expect.arrayContaining(['title', 'rushLink', 'assigneeId']),
    );

    const createdRes = await apiRequest('/api/v1/content-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Vidéo valide' }),
    });
    const created = ((await createdRes.json()) as ApiResponse<ContentItem>).data;

    const emptyPatchRes = await apiRequest(`/api/v1/content-items/${created.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(emptyPatchRes.status).toBe(400);
    expect(((await emptyPatchRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    const badPatchRes = await apiRequest(`/api/v1/content-items/${created.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: '   ', rushLink: 'javascript:alert(1)' }),
    });
    expect(badPatchRes.status).toBe(400);
    expect(((await badPatchRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');
  });

  it('normalise "" en null à la création et sur PATCH sans écraser les champs omis', async () => {
    const createRes = await apiRequest('/api/v1/content-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: '  Bloc 300m piste  ',
        hook: '   ',
        scriptNotes: 'Notes de départ',
        rushLink: '',
        assigneeId: '',
      }),
    });
    expect(createRes.status).toBe(201);
    const created = ((await createRes.json()) as ApiResponse<ContentItem>).data;

    expect(created.title).toBe('Bloc 300m piste');
    expect(created.pillar).toBe('ATHLETICS');
    expect(created.format).toBe('SHORT');
    expect(created.status).toBe('IDEA');
    expect(created.priority).toBe('MEDIUM');
    expect(created.hook).toBeNull();
    expect(created.scriptNotes).toBe('Notes de départ');
    expect(created.rushLink).toBeNull();
    expect(created.assigneeId).toBeNull();
    expect(created.createdById).toBe(alexId);
    expect(created.slotsCount).toBe(0);
    expect(created.shotsCount).toBe(0);

    // PATCH uniquement status -> ne doit pas écraser scriptNotes!
    const patchStatusRes = await apiRequest(`/api/v1/content-items/${created.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'TO_SHOOT' }),
    });
    expect(patchStatusRes.status).toBe(200);
    const patchedStatus = ((await patchStatusRes.json()) as ApiResponse<ContentItem>).data;
    expect(patchedStatus.status).toBe('TO_SHOOT');
    expect(patchedStatus.scriptNotes).toBe('Notes de départ');

    // PATCH scriptNotes avec "" -> normalise vers null
    const clearNotesRes = await apiRequest(`/api/v1/content-items/${created.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ scriptNotes: '   ', assigneeId: hugoId }),
    });
    expect(clearNotesRes.status).toBe(200);
    const cleared = ((await clearNotesRes.json()) as ApiResponse<ContentItem>).data;
    expect(cleared.scriptNotes).toBeNull();
    expect(cleared.assigneeId).toBe(hugoId);
    expect(cleared.assignee?.name).toBe('Hugo');

    // PATCH assigneeId: "" -> désassigne vers null
    const unassignRes = await apiRequest(`/api/v1/content-items/${created.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ assigneeId: '' }),
    });
    expect(unassignRes.status).toBe(200);
    const unassigned = ((await unassignRes.json()) as ApiResponse<ContentItem>).data;
    expect(unassigned.assigneeId).toBeNull();
    expect(unassigned.assignee).toBeNull();
  });

  it('retourne 404 si assigneeId inconnu à la création/édition ou si content-item inexistant', async () => {
    const unknownUserRes = await apiRequest('/api/v1/content-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Test assignee inconnu',
        assigneeId: randomUUID(),
      }),
    });
    expect(unknownUserRes.status).toBe(404);

    const validCreateRes = await apiRequest('/api/v1/content-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Pour test PATCH 404' }),
    });
    const validId = ((await validCreateRes.json()) as ApiResponse<ContentItem>).data.id;

    const patchUnknownAssigneeRes = await apiRequest(`/api/v1/content-items/${validId}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ assigneeId: randomUUID() }),
    });
    expect(patchUnknownAssigneeRes.status).toBe(404);

    const patchNotFoundRes = await apiRequest(`/api/v1/content-items/${randomUUID()}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'READY' }),
    });
    expect(patchNotFoundRes.status).toBe(404);

    const notFoundGet = await apiRequest(`/api/v1/content-items/${randomUUID()}`, {
      headers: { cookie: authCookie },
    });
    expect(notFoundGet.status).toBe(404);
  });

  it('filtre, trie, pagine GET /api/v1/content-items et retourne le détail complet avec créneaux & rushs liés', async () => {
    const now = Date.now();
    const id1 = randomUUID();
    const id2 = randomUUID();
    const id3 = randomUUID();

    await admin.from('content_items').insert([
      {
        id: id1,
        title: 'Bloc VMA 100% piste',
        pillar: 'ATHLETICS',
        format: 'SHORT',
        status: 'TO_SHOOT',
        priority: 'HIGH',
        hook: 'Accroche VMA',
        script_notes: 'Notes sprint',
        rush_link: null,
        assignee_id: alexId,
        created_by_id: alexId,
        created_at: new Date(now - 3000).toISOString(),
        updated_at: new Date(now - 3000).toISOString(),
      },
      {
        id: id2,
        title: 'Review pointes carbone',
        pillar: 'GEAR_REVIEW',
        format: 'LONG',
        status: 'EDITING',
        priority: 'MEDIUM',
        hook: 'Pointes rapides',
        script_notes: null,
        rush_link: 'https://drive.google.com/rushs',
        assignee_id: hugoId,
        created_by_id: hugoId,
        created_at: new Date(now - 2000).toISOString(),
        updated_at: new Date(now - 1000).toISOString(),
      },
      {
        id: id3,
        title: 'Idée starting blocks',
        pillar: 'TRAINING',
        format: 'SHORT',
        status: 'IDEA',
        priority: 'LOW',
        hook: null,
        script_notes: null,
        rush_link: null,
        assignee_id: null,
        created_by_id: alexId,
        created_at: new Date(now - 2500).toISOString(),
        updated_at: new Date(now - 2000).toISOString(),
      },
    ]);

    // Ajoute 2 créneaux (ordre inverse) et 2 séances avec shots liés sur id1
    const s1 = randomUUID();
    const s2 = randomUUID();
    await admin.from('publication_slots').insert([
      {
        id: randomUUID(),
        content_item_id: id1,
        platform: 'TIKTOK',
        scheduled_at: '2026-12-20T18:00:00.000Z',
        status: 'PLANNED',
        created_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
      },
      {
        id: randomUUID(),
        content_item_id: id1,
        platform: 'INSTAGRAM_REEL',
        scheduled_at: '2026-12-18T18:00:00.000Z',
        status: 'PUBLISHED',
        published_at: '2026-12-18T18:05:00.000Z',
        published_url: 'https://instagram.com/reel/1',
        created_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
      },
    ]);
    await admin.from('shoot_sessions').insert([
      {
        id: s1,
        title: 'Séance ancienne',
        scheduled_at: '2026-12-10T10:00:00.000Z',
        status: 'DONE',
        created_by_id: alexId,
        created_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
      },
      {
        id: s2,
        title: 'Séance récente',
        scheduled_at: '2026-12-16T17:00:00.000Z',
        status: 'PLANNED',
        created_by_id: alexId,
        created_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
      },
    ]);
    await admin.from('shot_items').insert([
      {
        id: randomUUID(),
        shoot_session_id: s1,
        content_item_id: id1,
        description: 'Plan ancien',
        shot_type: 'A_ROLL',
        status: 'SHOT',
        sort_order: 0,
        created_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
      },
      {
        id: randomUUID(),
        shoot_session_id: s2,
        content_item_id: id1,
        description: 'Plan récent',
        shot_type: 'SLOW_MO',
        status: 'TODO',
        sort_order: 0,
        created_at: new Date(now).toISOString(),
        updated_at: new Date(now).toISOString(),
      },
    ]);

    // Tri par défaut updatedAt DESC + pagination
    const allRes = await apiRequest('/api/v1/content-items?page=1&limit=2', {
      headers: { cookie: authCookie },
    });
    expect(allRes.status).toBe(200);
    const allBody = (await allRes.json()) as ApiListResponse<ContentItem>;
    expect(allBody.meta).toEqual({ total: 3, page: 1, limit: 2 });
    expect(allBody.data.map((i) => i.id)).toEqual([id2, id3]);

    // Filtres combinés + search avec % littéral + unassigned
    const unassignedRes = await apiRequest('/api/v1/content-items?assigneeId=unassigned&status=', {
      headers: { cookie: authCookie },
    });
    const unassignedBody = (await unassignedRes.json()) as ApiListResponse<ContentItem>;
    expect(unassignedBody.data.map((i) => i.id)).toEqual([id3]);

    const searchPercentRes = await apiRequest('/api/v1/content-items?search=100%25', {
      headers: { cookie: authCookie },
    });
    const searchPercentBody = (await searchPercentRes.json()) as ApiListResponse<ContentItem>;
    expect(searchPercentBody.data.map((i) => i.id)).toEqual([id1]);

    // Filtres pillar, format, status, assigneeId UUID et search dans hook/scriptNotes
    const pillarAndAssigneeRes = await apiRequest(
      `/api/v1/content-items?pillar=GEAR_REVIEW&assigneeId=${hugoId}&format=LONG&status=EDITING`,
      { headers: { cookie: authCookie } },
    );
    const pillarAndAssigneeBody =
      (await pillarAndAssigneeRes.json()) as ApiListResponse<ContentItem>;
    expect(pillarAndAssigneeBody.data.map((i) => i.id)).toEqual([id2]);

    const searchInScriptNotesRes = await apiRequest('/api/v1/content-items?search=NOTES%20SPRINT', {
      headers: { cookie: authCookie },
    });
    const searchInScriptNotesBody =
      (await searchInScriptNotesRes.json()) as ApiListResponse<ContentItem>;
    expect(searchInScriptNotesBody.data.map((i) => i.id)).toEqual([id1]);

    const searchInHookRes = await apiRequest('/api/v1/content-items?search=pointes%20rapides', {
      headers: { cookie: authCookie },
    });
    const searchInHookBody = (await searchInHookRes.json()) as ApiListResponse<ContentItem>;
    expect(searchInHookBody.data.map((i) => i.id)).toEqual([id2]);

    // Détail vidéo
    const detailRes = await apiRequest(`/api/v1/content-items/${id1}`, {
      headers: { cookie: authCookie },
    });
    expect(detailRes.status).toBe(200);
    const detail = ((await detailRes.json()) as ApiResponse<ContentItemDetail>).data;
    expect(detail.slotsCount).toBe(2);
    expect(detail.shotsCount).toBe(2);
    expect(detail.publicationSlots.map((s) => s.platform)).toEqual(['INSTAGRAM_REEL', 'TIKTOK']);
    expect(detail.linkedShots.map((s) => s.shootSessionTitle)).toEqual([
      'Séance récente',
      'Séance ancienne',
    ]);

    // DELETE cascade & set null
    const deleteRes = await apiRequest(`/api/v1/content-items/${id1}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(deleteRes.status).toBe(204);

    // Vérifie que les créneaux liés ont été supprimés en cascade et que les shot_items ont content_item_id = null
    const { data: remainingSlots } = await admin.from('publication_slots').select('*');
    expect(remainingSlots).toHaveLength(0);

    const { data: remainingShots } = await admin.from('shot_items').select('*');
    expect(remainingShots).toHaveLength(2);
    expect((remainingShots ?? []).every((shot) => shot.content_item_id === null)).toBe(true);

    const deleteAgainRes = await apiRequest(`/api/v1/content-items/${id1}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(deleteAgainRes.status).toBe(404);
  });

  it('persiste et déduplique les réseaux cibles (targetPlatforms : Insta + TikTok) en création et mise à jour', async () => {
    const createRes = await apiRequest('/api/v1/content-items', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie: authCookie,
      },
      body: JSON.stringify({
        title: 'Reel + TikTok 4x200m',
        targetPlatforms: ['INSTAGRAM', 'TIKTOK', 'INSTAGRAM'],
      }),
    });

    expect(createRes.status).toBe(201);
    const created = ((await createRes.json()) as ApiResponse<ContentItem>).data;
    expect(created.targetPlatforms).toEqual(['INSTAGRAM', 'TIKTOK']);

    const patchRes = await apiRequest(`/api/v1/content-items/${created.id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        cookie: authCookie,
      },
      body: JSON.stringify({
        targetPlatforms: ['TIKTOK'],
      }),
    });

    expect(patchRes.status).toBe(200);
    const patched = ((await patchRes.json()) as ApiResponse<ContentItem>).data;
    expect(patched.targetPlatforms).toEqual(['TIKTOK']);
  });
});
