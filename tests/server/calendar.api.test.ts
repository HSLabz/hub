import { randomUUID } from 'node:crypto';
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiListResponse, ApiResponse } from '#shared/types/api';
import type { PublicationSlot } from '#shared/types/calendar';
import loginHandler from '../../server/api/v1/auth/login.post';
import publicationSlotByIdDeleteHandler from '../../server/api/v1/publication-slots/[id].delete';
import publicationSlotByIdPatchHandler from '../../server/api/v1/publication-slots/[id].patch';
import publicationSlotsGetHandler from '../../server/api/v1/publication-slots/index.get';
import publicationSlotsPostHandler from '../../server/api/v1/publication-slots/index.post';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import type { AppSupabaseClient } from '../../server/utils/supabase';
import { createInMemorySupabaseStore, extractTestAuthCookie } from '../mocks/supabase-in-memory';

const ISO_UTC_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('API v1 /api/v1/publication-slots (Planning Éditorial)', () => {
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
    router.get('/api/v1/publication-slots', publicationSlotsGetHandler);
    router.post('/api/v1/publication-slots', publicationSlotsPostHandler);
    router.patch('/api/v1/publication-slots/:id', publicationSlotByIdPatchHandler);
    router.delete('/api/v1/publication-slots/:id', publicationSlotByIdDeleteHandler);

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
      title: 'Test Nike Victory 2',
      pillar: 'GEAR_REVIEW',
      format: 'SHORT',
      status: 'READY',
      priority: 'HIGH',
      assignee_id: alexId,
      created_by_id: alexId,
      created_at: now,
      updated_at: now,
    });
    if (error) {
      throw new Error(error.message);
    }
  });

  it('retourne 401 UNAUTHORIZED sur les 4 endpoints sans session valide', async () => {
    const validId = randomUUID();
    const responses = await Promise.all([
      apiRequest('/api/v1/publication-slots'),
      apiRequest('/api/v1/publication-slots', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }),
      apiRequest(`/api/v1/publication-slots/${validId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'PUBLISHED' }),
      }),
      apiRequest(`/api/v1/publication-slots/${validId}`, { method: 'DELETE' }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(((await res.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');
    }
  });

  it('valide from > to, dates ISO, URL HTTP/HTTPS, UUID et PATCH vide avec 400 VALIDATION_ERROR', async () => {
    const badRangeRes = await apiRequest(
      '/api/v1/publication-slots?from=2026-12-20T00:00:00Z&to=2026-12-10T00:00:00Z',
      { headers: { cookie: authCookie } },
    );
    expect(badRangeRes.status).toBe(400);
    const badRangeBody = (await badRangeRes.json()) as ApiErrorResponse;
    expect(badRangeBody.error.code).toBe('VALIDATION_ERROR');
    expect(badRangeBody.error.details[0]?.field).toBe('to');

    const badPostRes = await apiRequest('/api/v1/publication-slots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        contentItemId: 'bad-uuid',
        platform: 'TIKTOK',
        scheduledAt: '2026-12-15',
        publishedUrl: 'javascript:alert(1)',
      }),
    });
    expect(badPostRes.status).toBe(400);

    const badUuidPatchRes = await apiRequest('/api/v1/publication-slots/not-uuid', {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'PUBLISHED' }),
    });
    expect(badUuidPatchRes.status).toBe(400);

    const badUuidDeleteRes = await apiRequest('/api/v1/publication-slots/not-uuid', {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(badUuidDeleteRes.status).toBe(400);

    const badQueryRes = await apiRequest(
      '/api/v1/publication-slots?from=2026-12-15&platformGroup=SNAPCHAT&contentItemId=bad-uuid&limit=201',
      { headers: { cookie: authCookie } },
    );
    expect(badQueryRes.status).toBe(400);
    expect(((await badQueryRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    // Crée un créneau valide puis tente un PATCH vide
    const createdRes = await apiRequest('/api/v1/publication-slots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        contentItemId,
        platform: 'TIKTOK',
        scheduledAt: '2026-12-15T18:00:00+01:00',
      }),
    });
    expect(createdRes.status).toBe(201);
    const created = ((await createdRes.json()) as ApiResponse<PublicationSlot>).data;
    expect(created.scheduledAt).toBe('2026-12-15T17:00:00.000Z');

    const emptyPatchRes = await apiRequest(`/api/v1/publication-slots/${created.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(emptyPatchRes.status).toBe(400);
  });

  it('retourne 404 si contentItemId ou slot id est introuvable', async () => {
    const unknownContentRes = await apiRequest('/api/v1/publication-slots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        contentItemId: randomUUID(),
        platform: 'INSTAGRAM_REEL',
        scheduledAt: '2026-12-15T18:00:00Z',
      }),
    });
    expect(unknownContentRes.status).toBe(404);

    const unknownSlotPatch = await apiRequest(`/api/v1/publication-slots/${randomUUID()}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'PUBLISHED' }),
    });
    expect(unknownSlotPatch.status).toBe(404);

    // Crée un créneau valide puis PATCH avec contentItemId inconnu -> 404
    const createdSlotRes = await apiRequest('/api/v1/publication-slots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        contentItemId,
        platform: 'TIKTOK',
        scheduledAt: '2026-12-15T18:00:00Z',
      }),
    });
    const createdSlotId = ((await createdSlotRes.json()) as ApiResponse<PublicationSlot>).data.id;

    const patchUnknownContentRes = await apiRequest(`/api/v1/publication-slots/${createdSlotId}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ contentItemId: randomUUID() }),
    });
    expect(patchUnknownContentRes.status).toBe(404);

    const unknownSlotDelete = await apiRequest(`/api/v1/publication-slots/${randomUUID()}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(unknownSlotDelete.status).toBe(404);
  });

  it('gère automatiquement publishedAt à la création et lors des transitions de statut', async () => {
    // 1. Création directe en PUBLISHED sans publishedAt -> auto now
    const directPublishedRes = await apiRequest('/api/v1/publication-slots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        contentItemId,
        platform: 'INSTAGRAM_REEL',
        scheduledAt: '2026-12-12T18:00:00Z',
        status: 'PUBLISHED',
        caption: '  ',
        publishedUrl: '',
      }),
    });
    expect(directPublishedRes.status).toBe(201);
    const directPublished = ((await directPublishedRes.json()) as ApiResponse<PublicationSlot>).data;
    expect(directPublished.publishedAt).toMatch(ISO_UTC_REGEX);
    expect(directPublished.caption).toBeNull();
    expect(directPublished.publishedUrl).toBeNull();
    expect(directPublished.contentItem.assignee?.name).toBe('Alex');

    // 2. Création PLANNED puis passage 1 clic à PUBLISHED -> auto publishedAt
    const plannedRes = await apiRequest('/api/v1/publication-slots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        contentItemId,
        platform: 'YOUTUBE_SHORT',
        scheduledAt: '2026-12-14T17:00:00Z',
      }),
    });
    const planned = ((await plannedRes.json()) as ApiResponse<PublicationSlot>).data;
    expect(planned.status).toBe('PLANNED');
    expect(planned.publishedAt).toBeNull();

    const publishRes = await apiRequest(`/api/v1/publication-slots/${planned.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'PUBLISHED' }),
    });
    expect(publishRes.status).toBe(200);
    const published = ((await publishRes.json()) as ApiResponse<PublicationSlot>).data;
    expect(published.status).toBe('PUBLISHED');
    expect(published.publishedAt).toMatch(ISO_UTC_REGEX);

    // 3. Mise à jour caption sur créneau déjà PUBLISHED -> conserve publishedAt
    const updateCaptionRes = await apiRequest(`/api/v1/publication-slots/${published.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ caption: 'Légende mise à jour' }),
    });
    const updatedCaption = ((await updateCaptionRes.json()) as ApiResponse<PublicationSlot>).data;
    expect(updatedCaption.publishedAt).toBe(published.publishedAt);

    // 4. Retour à SKIPPED sans publishedAt -> publishedAt remis à null
    const skipRes = await apiRequest(`/api/v1/publication-slots/${published.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'SKIPPED' }),
    });
    const skipped = ((await skipRes.json()) as ApiResponse<PublicationSlot>).data;
    expect(skipped.status).toBe('SKIPPED');
    expect(skipped.publishedAt).toBeNull();

    // 5. Création PUBLISHED avec publishedAt explicite (+02:00) -> conservé et normalisé en UTC
    const explicitPublishedRes = await apiRequest('/api/v1/publication-slots', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        contentItemId,
        platform: 'TIKTOK',
        scheduledAt: '2026-12-16T18:00:00Z',
        status: 'PUBLISHED',
        publishedAt: '2026-12-16T20:15:00+02:00',
      }),
    });
    expect(explicitPublishedRes.status).toBe(201);
    const explicitPublished =
      ((await explicitPublishedRes.json()) as ApiResponse<PublicationSlot>).data;
    expect(explicitPublished.publishedAt).toBe('2026-12-16T18:15:00.000Z');

    // 6. Retour à PLANNED sans publishedAt -> remet publishedAt à null, puis clear caption/publishedUrl
    const backToPlannedRes = await apiRequest(`/api/v1/publication-slots/${explicitPublished.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'PLANNED', caption: ' ', publishedUrl: '' }),
    });
    const backToPlanned = ((await backToPlannedRes.json()) as ApiResponse<PublicationSlot>).data;
    expect(backToPlanned.status).toBe('PLANNED');
    expect(backToPlanned.publishedAt).toBeNull();
    expect(backToPlanned.caption).toBeNull();
    expect(backToPlanned.publishedUrl).toBeNull();
  });

  it('filtre par plage UTC [from, to], platformGroup (INSTAGRAM/TIKTOK/YOUTUBE), status et supprime en 204', async () => {
    const slotsToCreate = [
      { platform: 'INSTAGRAM_REEL', scheduledAt: '2026-12-10T18:00:00Z', status: 'PUBLISHED' },
      { platform: 'INSTAGRAM_POST', scheduledAt: '2026-12-11T12:00:00Z', status: 'PLANNED' },
      { platform: 'TIKTOK', scheduledAt: '2026-12-12T19:00:00Z', status: 'PLANNED' },
      { platform: 'YOUTUBE_SHORT', scheduledAt: '2026-12-15T17:00:00Z', status: 'PLANNED' },
      { platform: 'YOUTUBE_LONG', scheduledAt: '2026-12-22T10:00:00Z', status: 'SKIPPED' },
    ] as const;

    const createdIds: string[] = [];
    for (const payload of slotsToCreate) {
      const res = await apiRequest('/api/v1/publication-slots', {
        method: 'POST',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ contentItemId, ...payload }),
      });
      createdIds.push(((await res.json()) as ApiResponse<PublicationSlot>).data.id);
    }

    // Filtre platformGroup=INSTAGRAM
    const igRes = await apiRequest('/api/v1/publication-slots?platformGroup=INSTAGRAM', {
      headers: { cookie: authCookie },
    });
    const igBody = (await igRes.json()) as ApiListResponse<PublicationSlot>;
    expect(igBody.meta.total).toBe(2);
    expect(igBody.data.map((s) => s.platform)).toEqual(['INSTAGRAM_REEL', 'INSTAGRAM_POST']);

    // Filtre platformGroup=YOUTUBE
    const ytRes = await apiRequest('/api/v1/publication-slots?platformGroup=YOUTUBE', {
      headers: { cookie: authCookie },
    });
    const ytBody = (await ytRes.json()) as ApiListResponse<PublicationSlot>;
    expect(ytBody.data.map((s) => s.platform)).toEqual(['YOUTUBE_SHORT', 'YOUTUBE_LONG']);

    // Filtre platformGroup=TIKTOK + status=PLANNED
    const ttRes = await apiRequest('/api/v1/publication-slots?platformGroup=TIKTOK&status=PLANNED', {
      headers: { cookie: authCookie },
    });
    const ttBody = (await ttRes.json()) as ApiListResponse<PublicationSlot>;
    expect(ttBody.data.map((s) => s.platform)).toEqual(['TIKTOK']);

    // Filtre borne exacte from === to (200 OK)
    const exactBoundaryRes = await apiRequest(
      `/api/v1/publication-slots?from=${encodeURIComponent('2026-12-12T19:00:00Z')}&to=${encodeURIComponent('2026-12-12T19:00:00Z')}`,
      { headers: { cookie: authCookie } },
    );
    expect(exactBoundaryRes.status).toBe(200);
    const exactBoundaryBody = (await exactBoundaryRes.json()) as ApiListResponse<PublicationSlot>;
    expect(exactBoundaryBody.data.map((s) => s.platform)).toEqual(['TIKTOK']);

    // Filtre plage [from, to] avec offset
    const rangeRes = await apiRequest(
      `/api/v1/publication-slots?from=${encodeURIComponent('2026-12-11T00:00:00+00:00')}&to=${encodeURIComponent('2026-12-15T23:59:59+00:00')}`,
      { headers: { cookie: authCookie } },
    );
    const rangeBody = (await rangeRes.json()) as ApiListResponse<PublicationSlot>;
    expect(rangeBody.data.map((s) => s.platform)).toEqual([
      'INSTAGRAM_POST',
      'TIKTOK',
      'YOUTUBE_SHORT',
    ]);

    // Delete 204
    const firstId = createdIds[0];
    if (!firstId) {
      throw new Error('Expected slot id');
    }
    const delRes = await apiRequest(`/api/v1/publication-slots/${firstId}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(delRes.status).toBe(204);
  });
});
