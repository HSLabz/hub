import { randomUUID } from 'node:crypto';
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiListResponse, ApiResponse } from '#shared/types/api';
import type {
  ShootGearCheck,
  ShootSession,
  ShootSessionDetail,
  ShotItem,
} from '#shared/types/rushes';
import loginHandler from '../../server/api/v1/auth/login.post';
import shootSessionByIdDeleteHandler from '../../server/api/v1/shoot-sessions/[id].delete';
import shootSessionByIdGetHandler from '../../server/api/v1/shoot-sessions/[id].get';
import shootSessionByIdPatchHandler from '../../server/api/v1/shoot-sessions/[id].patch';
import gearCheckByIdDeleteHandler from '../../server/api/v1/shoot-sessions/[id]/gear-checks/[checkId].delete';
import gearCheckByIdPatchHandler from '../../server/api/v1/shoot-sessions/[id]/gear-checks/[checkId].patch';
import gearChecksPostHandler from '../../server/api/v1/shoot-sessions/[id]/gear-checks/index.post';
import shotByIdDeleteHandler from '../../server/api/v1/shoot-sessions/[id]/shots/[shotId].delete';
import shotByIdPatchHandler from '../../server/api/v1/shoot-sessions/[id]/shots/[shotId].patch';
import shotsPostHandler from '../../server/api/v1/shoot-sessions/[id]/shots/index.post';
import shootSessionsGetHandler from '../../server/api/v1/shoot-sessions/index.get';
import shootSessionsPostHandler from '../../server/api/v1/shoot-sessions/index.post';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import type { AppSupabaseClient } from '../../server/utils/supabase';
import { createInMemorySupabaseStore, extractTestAuthCookie } from '../mocks/supabase-in-memory';

describe('API v1 /api/v1/shoot-sessions (Sessions de Tournage & Rushs)', () => {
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
    router.get('/api/v1/shoot-sessions', shootSessionsGetHandler);
    router.post('/api/v1/shoot-sessions', shootSessionsPostHandler);
    router.get('/api/v1/shoot-sessions/:id', shootSessionByIdGetHandler);
    router.patch('/api/v1/shoot-sessions/:id', shootSessionByIdPatchHandler);
    router.delete('/api/v1/shoot-sessions/:id', shootSessionByIdDeleteHandler);
    router.post('/api/v1/shoot-sessions/:id/shots', shotsPostHandler);
    router.patch('/api/v1/shoot-sessions/:id/shots/:shotId', shotByIdPatchHandler);
    router.delete('/api/v1/shoot-sessions/:id/shots/:shotId', shotByIdDeleteHandler);
    router.post('/api/v1/shoot-sessions/:id/gear-checks', gearChecksPostHandler);
    router.patch('/api/v1/shoot-sessions/:id/gear-checks/:checkId', gearCheckByIdPatchHandler);
    router.delete('/api/v1/shoot-sessions/:id/gear-checks/:checkId', gearCheckByIdDeleteHandler);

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
      title: 'Sub 2m45 au 1000m',
      pillar: 'ATHLETICS',
      format: 'SHORT',
      status: 'TO_SHOOT',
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

  it('retourne 401 UNAUTHORIZED sur les 11 endpoints sans session valide', async () => {
    const id = randomUUID();
    const childId = randomUUID();
    const responses = await Promise.all([
      apiRequest('/api/v1/shoot-sessions'),
      apiRequest('/api/v1/shoot-sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }),
      apiRequest(`/api/v1/shoot-sessions/${id}`),
      apiRequest(`/api/v1/shoot-sessions/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'X' }),
      }),
      apiRequest(`/api/v1/shoot-sessions/${id}`, { method: 'DELETE' }),
      apiRequest(`/api/v1/shoot-sessions/${id}/shots`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ description: 'Plan' }),
      }),
      apiRequest(`/api/v1/shoot-sessions/${id}/shots/${childId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'SHOT' }),
      }),
      apiRequest(`/api/v1/shoot-sessions/${id}/shots/${childId}`, { method: 'DELETE' }),
      apiRequest(`/api/v1/shoot-sessions/${id}/gear-checks`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label: 'Trépied' }),
      }),
      apiRequest(`/api/v1/shoot-sessions/${id}/gear-checks/${childId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isChecked: true }),
      }),
      apiRequest(`/api/v1/shoot-sessions/${id}/gear-checks/${childId}`, { method: 'DELETE' }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(((await res.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');
    }
  });

  it('crée une séance atomiquement (201) avec shots & gearChecks, et rollback totalement si un enfant échoue (404 / RPC)', async () => {
    // 1. Rejet 404 si shot contentItemId inconnu
    const rollbackRes = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Séance qui doit rollback',
        scheduledAt: '2026-12-20T17:30:00+01:00',
        shots: [
          { description: 'Plan valide', contentItemId },
          { description: 'Plan invalide', contentItemId: randomUUID() },
        ],
        gearChecks: [{ label: 'Trépied' }],
      }),
    });
    expect(rollbackRes.status).toBe(404);

    // 1b. Rejet 404 si gearItemId inconnu dans gearChecks
    const unknownGearRes = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Séance gear inconnu',
        scheduledAt: '2026-12-20T17:30:00+01:00',
        gearChecks: [{ label: 'Caméra introuvable', gearItemId: randomUUID() }],
      }),
    });
    expect(unknownGearRes.status).toBe(404);

    // 1c. Rollback atomique direct du RPC create_shoot_session_with_children sur erreur enfant
    const { error: rpcError } = await admin.rpc('create_shoot_session_with_children', {
      p_session: {
        id: randomUUID(),
        title: 'Séance RPC rollback',
        scheduled_at: '2026-12-20T16:30:00.000Z',
        created_by_id: alexId,
      },
      p_shots: [
        { description: 'Plan 1 valide', content_item_id: contentItemId },
        { description: 'Plan 2 FK cassée', content_item_id: randomUUID() },
      ],
      p_gear_checks: [{ label: 'Trépied rollback' }],
    });
    expect(rpcError?.code).toBe('23503');

    const [sessionsAfter, shotsAfter, checksAfter] = await Promise.all([
      admin.from('shoot_sessions').select('*'),
      admin.from('shot_items').select('*'),
      admin.from('shoot_gear_checks').select('*'),
    ]);
    expect(sessionsAfter.data).toHaveLength(0);
    expect(shotsAfter.data).toHaveLength(0);
    expect(checksAfter.data).toHaveLength(0);

    // 2. Création réussie avec normalisation "" -> null et offset -> UTC
    const createRes = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Séance stade Charléty',
        scheduledAt: '2026-12-20T18:30:00+01:00',
        location: '   ',
        weatherNotes: 'Golden hour',
        shots: [
          {
            description: 'Intro face cam',
            shotType: 'A_ROLL',
            contentItemId,
            durationSeconds: '30',
          },
          {
            description: 'B-roll piste général',
            shotType: 'B_ROLL',
            contentItemId: '',
            durationSeconds: '',
            storageRef: '',
          },
        ],
        gearChecks: [
          { label: 'Trépied carbone', isChecked: true, gearItemId: '' },
          { label: 'Micro DJI', isChecked: false },
        ],
      }),
    });
    expect(createRes.status).toBe(201);
    const created = ((await createRes.json()) as ApiResponse<ShootSessionDetail>).data;

    expect(created.scheduledAt).toBe('2026-12-20T17:30:00.000Z');
    expect(created.location).toBeNull();
    expect(created.weatherNotes).toBe('Golden hour');
    expect(created.shotCounts).toEqual({ total: 2, todo: 2, shot: 0, retake: 0 });
    expect(created.gearCheckCounts).toEqual({ total: 2, checked: 1 });
    expect(created.shots[0]?.durationSeconds).toBe(30);
    expect(created.shots[0]?.contentItem?.title).toBe('Sub 2m45 au 1000m');
    expect(created.shots[1]?.durationSeconds).toBeNull();
    expect(created.shots[1]?.contentItem).toBeNull();
    expect(created.shots[1]?.storageRef).toBeNull();
    expect(created.gearChecks[0]?.gearItemId).toBeNull();
  });

  it('liste les séances triées scheduledAt DESC avec jauges 0/0 et gère les validations 400', async () => {
    const emptySessionRes = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Séance plus tard',
        scheduledAt: '2026-12-28T10:00:00Z',
        status: 'PLANNED',
      }),
    });
    const emptySession = ((await emptySessionRes.json()) as ApiResponse<ShootSessionDetail>).data;
    expect(emptySession.shotCounts).toEqual({ total: 0, todo: 0, shot: 0, retake: 0 });
    expect(emptySession.gearCheckCounts).toEqual({ total: 0, checked: 0 });

    await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Séance passée',
        scheduledAt: '2026-12-05T10:00:00Z',
        status: 'DONE',
      }),
    });

    const listRes = await apiRequest('/api/v1/shoot-sessions', {
      headers: { cookie: authCookie },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as ApiListResponse<ShootSession>;
    expect(listBody.data.map((s) => s.title)).toEqual(['Séance plus tard', 'Séance passée']);

    const filteredRes = await apiRequest('/api/v1/shoot-sessions?status=DONE', {
      headers: { cookie: authCookie },
    });
    const filteredBody = (await filteredRes.json()) as ApiListResponse<ShootSession>;
    expect(filteredBody.data.map((s) => s.title)).toEqual(['Séance passée']);

    // Validation 400: UUID malformés, bornes durationSeconds, champs vides, PATCH vides
    expect(
      (await apiRequest('/api/v1/shoot-sessions/bad-id', { headers: { cookie: authCookie } }))
        .status,
    ).toBe(400);
    expect(
      (
        await apiRequest('/api/v1/shoot-sessions/bad-id', {
          method: 'PATCH',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ title: 'X' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest('/api/v1/shoot-sessions/bad-id', {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${emptySession.id}/shots/bad-shot-id`, {
          method: 'PATCH',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ status: 'SHOT' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${emptySession.id}/shots/bad-shot-id`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${emptySession.id}/gear-checks/bad-check-id`, {
          method: 'PATCH',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ isChecked: true }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${emptySession.id}/gear-checks/bad-check-id`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${emptySession.id}/shots`, {
          method: 'POST',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ description: 'Plan', durationSeconds: 0 }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${emptySession.id}/shots`, {
          method: 'POST',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ description: 'Plan', durationSeconds: 3601 }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${emptySession.id}/gear-checks`, {
          method: 'POST',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ label: '   ' }),
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${emptySession.id}`, {
          method: 'PATCH',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({}),
        })
      ).status,
    ).toBe(400);
  });

  it('gère le Mode Terrain (shots & gear-checks), sortOrder auto max+1, isolation entre sessions (404) et cascade DELETE', async () => {
    const s1Res = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Session A',
        scheduledAt: '2026-12-21T17:00:00Z',
      }),
    });
    const s2Res = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Session B',
        scheduledAt: '2026-12-22T17:00:00Z',
      }),
    });
    const sessionA = ((await s1Res.json()) as ApiResponse<ShootSessionDetail>).data;
    const sessionB = ((await s2Res.json()) as ApiResponse<ShootSessionDetail>).data;

    // Ajout 2 shots sans sortOrder -> sortOrder auto 0 puis 1
    const shot1Res = await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}/shots`, {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        description: 'Plan 1',
        shotType: 'SLOW_MO',
        contentItemId,
      }),
    });
    expect(shot1Res.status).toBe(201);
    const shot1 = ((await shot1Res.json()) as ApiResponse<ShotItem>).data;
    expect(shot1.sortOrder).toBe(0);
    expect(shot1.status).toBe('TODO');

    const shot2Res = await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}/shots`, {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        description: 'Plan 2',
        shotType: 'POV',
      }),
    });
    const shot2 = ((await shot2Res.json()) as ApiResponse<ShotItem>).data;
    expect(shot2.sortOrder).toBe(1);

    // Bascule TODO -> SHOT puis RETAKE sur session A + rejet PATCH vide sur shot
    const emptyShotPatchRes = await apiRequest(
      `/api/v1/shoot-sessions/${sessionA.id}/shots/${shot1.id}`,
      {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({}),
      },
    );
    expect(emptyShotPatchRes.status).toBe(400);

    const patchShotRes = await apiRequest(
      `/api/v1/shoot-sessions/${sessionA.id}/shots/${shot1.id}`,
      {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'SHOT', storageRef: 'Carte A - 001' }),
      },
    );
    expect(patchShotRes.status).toBe(200);
    const patchedShot = ((await patchShotRes.json()) as ApiResponse<ShotItem>).data;
    expect(patchedShot.status).toBe('SHOT');
    expect(patchedShot.storageRef).toBe('Carte A - 001');

    // Délier contentItemId via "" -> null
    const unlinkShotRes = await apiRequest(
      `/api/v1/shoot-sessions/${sessionA.id}/shots/${shot1.id}`,
      {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ contentItemId: '' }),
      },
    );
    expect(unlinkShotRes.status).toBe(200);
    const unlinkedShot = ((await unlinkShotRes.json()) as ApiResponse<ShotItem>).data;
    expect(unlinkedShot.contentItemId).toBeNull();
    expect(unlinkedShot.contentItem).toBeNull();

    // Isolation: PATCH / DELETE du shot de Session A via l'URL de Session B -> 404
    const crossShotPatch = await apiRequest(
      `/api/v1/shoot-sessions/${sessionB.id}/shots/${shot1.id}`,
      {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'RETAKE' }),
      },
    );
    expect(crossShotPatch.status).toBe(404);

    const crossShotDelete = await apiRequest(
      `/api/v1/shoot-sessions/${sessionB.id}/shots/${shot1.id}`,
      {
        method: 'DELETE',
        headers: { cookie: authCookie },
      },
    );
    expect(crossShotDelete.status).toBe(404);

    // Gear checks: ajout avec sortOrder auto, toggle isChecked, isolation entre sessions
    const check1Res = await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}/gear-checks`, {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Trépied carbone' }),
    });
    expect(check1Res.status).toBe(201);
    const check1 = ((await check1Res.json()) as ApiResponse<ShootGearCheck>).data;
    expect(check1.sortOrder).toBe(0);
    expect(check1.isChecked).toBe(false);

    const check2Res = await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}/gear-checks`, {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'Micro DJI' }),
    });
    const check2 = ((await check2Res.json()) as ApiResponse<ShootGearCheck>).data;
    expect(check2.sortOrder).toBe(1);

    const toggleCheckRes = await apiRequest(
      `/api/v1/shoot-sessions/${sessionA.id}/gear-checks/${check1.id}`,
      {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ isChecked: true }),
      },
    );
    expect(toggleCheckRes.status).toBe(200);
    expect(((await toggleCheckRes.json()) as ApiResponse<ShootGearCheck>).data.isChecked).toBe(true);

    // Rejet PATCH vide sur gear-check
    const emptyCheckPatchRes = await apiRequest(
      `/api/v1/shoot-sessions/${sessionA.id}/gear-checks/${check1.id}`,
      {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({}),
      },
    );
    expect(emptyCheckPatchRes.status).toBe(400);

    // Isolation gear-check entre sessions (PATCH et DELETE) -> 404
    const crossCheckPatch = await apiRequest(
      `/api/v1/shoot-sessions/${sessionB.id}/gear-checks/${check1.id}`,
      {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ isChecked: false }),
      },
    );
    expect(crossCheckPatch.status).toBe(404);

    const crossCheckDelete = await apiRequest(
      `/api/v1/shoot-sessions/${sessionB.id}/gear-checks/${check1.id}`,
      {
        method: 'DELETE',
        headers: { cookie: authCookie },
      },
    );
    expect(crossCheckDelete.status).toBe(404);

    // Toggle retour true -> false + mise à jour compteur 1/2 -> 0/2
    const untoggleCheckRes = await apiRequest(
      `/api/v1/shoot-sessions/${sessionA.id}/gear-checks/${check1.id}`,
      {
        method: 'PATCH',
        headers: { cookie: authCookie, 'content-type': 'application/json' },
        body: JSON.stringify({ isChecked: false }),
      },
    );
    expect(untoggleCheckRes.status).toBe(200);
    expect(((await untoggleCheckRes.json()) as ApiResponse<ShootGearCheck>).data.isChecked).toBe(
      false,
    );

    const detailUntoggledRes = await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}`, {
      headers: { cookie: authCookie },
    });
    const detailUntoggled =
      ((await detailUntoggledRes.json()) as ApiResponse<ShootSessionDetail>).data;
    expect(detailUntoggled.gearCheckCounts).toEqual({ total: 2, checked: 0 });

    // Re-coche check1 pour l'assertion 1/2 suivante
    await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}/gear-checks/${check1.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ isChecked: true }),
    });

    // Vérification détail Session A (compteurs à jour)
    const detailARes = await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}`, {
      headers: { cookie: authCookie },
    });
    const detailA = ((await detailARes.json()) as ApiResponse<ShootSessionDetail>).data;
    expect(detailA.shotCounts).toEqual({ total: 2, todo: 1, shot: 1, retake: 0 });
    expect(detailA.gearCheckCounts).toEqual({ total: 2, checked: 1 });

    // DELETE shot2 et check2 -> 204
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}/shots/${shot2.id}`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}/gear-checks/${check2.id}`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(204);

    // DELETE Session A -> 204 + GET Session A -> 404
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}`, {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await apiRequest(`/api/v1/shoot-sessions/${sessionA.id}`, {
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(404);
  });
});
