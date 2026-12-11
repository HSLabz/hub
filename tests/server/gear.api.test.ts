import { randomUUID } from 'node:crypto';
import { createApp, createRouter, defineEventHandler, toWebHandler } from 'h3';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiListResponse, ApiResponse } from '#shared/types/api';
import type { UserSummary } from '#shared/types/auth';
import type { GearBudgetSummary, GearItem } from '#shared/types/gear';
import type { ShootGearCheck, ShootSessionDetail } from '#shared/types/rushes';
import loginHandler from '../../server/api/v1/auth/login.post';
import gearItemByIdDeleteHandler from '../../server/api/v1/gear-items/[id].delete';
import gearItemByIdPatchHandler from '../../server/api/v1/gear-items/[id].patch';
import gearItemsGetHandler from '../../server/api/v1/gear-items/index.get';
import gearItemsPostHandler from '../../server/api/v1/gear-items/index.post';
import gearItemsSummaryGetHandler from '../../server/api/v1/gear-items/summary.get';
import gearChecksPostHandler from '../../server/api/v1/shoot-sessions/[id]/gear-checks/index.post';
import shootSessionByIdGetHandler from '../../server/api/v1/shoot-sessions/[id].get';
import shootSessionsPostHandler from '../../server/api/v1/shoot-sessions/index.post';
import errorHandler from '../../server/error';
import authMiddleware from '../../server/middleware/01.auth';
import type { GearItemRepository } from '../../server/repositories/gear-item.repository';
import type { UserRepository } from '../../server/repositories/user.repository';
import { createGearService } from '../../server/services/gear.service';
import {
  createInMemorySupabaseStore,
  extractTestAuthCookie,
  TEST_AUTH_COOKIE_NAME,
} from '../mocks/supabase-in-memory';

const ISO_UTC_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe('API v1 /api/v1/gear-items (Matos & Finances Duo)', () => {
  const store = createInMemorySupabaseStore();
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
    router.get('/api/v1/gear-items', gearItemsGetHandler);
    router.get('/api/v1/gear-items/summary', gearItemsSummaryGetHandler);
    router.post('/api/v1/gear-items', gearItemsPostHandler);
    router.patch('/api/v1/gear-items/:id', gearItemByIdPatchHandler);
    router.delete('/api/v1/gear-items/:id', gearItemByIdDeleteHandler);
    router.post('/api/v1/shoot-sessions', shootSessionsPostHandler);
    router.get('/api/v1/shoot-sessions/:id', shootSessionByIdGetHandler);
    router.post('/api/v1/shoot-sessions/:id/gear-checks', gearChecksPostHandler);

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
    const id = randomUUID();
    const responses = await Promise.all([
      apiRequest('/api/v1/gear-items'),
      apiRequest('/api/v1/gear-items/summary'),
      apiRequest('/api/v1/gear-items', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Trépied' }),
      }),
      apiRequest(`/api/v1/gear-items/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Maj' }),
      }),
      apiRequest(`/api/v1/gear-items/${id}`, { method: 'DELETE' }),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(401);
      expect(((await res.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');
    }
  });

  it('valide les règles Zod (400) : prix entier >= 0, pourcentage 0..100, URL http(s), UUID et PATCH vide', async () => {
    const badPriceRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Test', priceCents: -1 }),
    });
    expect(badPriceRes.status).toBe(400);
    expect(((await badPriceRes.json()) as ApiErrorResponse).error.code).toBe('VALIDATION_ERROR');

    const floatPriceRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Test', priceCents: 12.5 }),
    });
    expect(floatPriceRes.status).toBe(400);

    const badPercentRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Test', shareMode: 'CUSTOM', payerSharePercent: 101 }),
    });
    expect(badPercentRes.status).toBe(400);

    const badUrlRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Test', purchaseUrl: 'javascript:alert(1)' }),
    });
    expect(badUrlRes.status).toBe(400);

    const badQueryRes = await apiRequest('/api/v1/gear-items?paidByUserId=not-uuid&limit=101', {
      headers: { cookie: authCookie },
    });
    expect(badQueryRes.status).toBe(400);

    expect(
      (
        await apiRequest('/api/v1/gear-items/bad-uuid', {
          method: 'PATCH',
          headers: { cookie: authCookie, 'content-type': 'application/json' },
          body: JSON.stringify({ name: 'X' }),
        })
      ).status,
    ).toBe(400);

    expect(
      (
        await apiRequest('/api/v1/gear-items/bad-uuid', {
          method: 'DELETE',
          headers: { cookie: authCookie },
        })
      ).status,
    ).toBe(400);

    // Crée un équipement valide puis tente un PATCH vide
    const createdRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Micro DJI' }),
    });
    expect(createdRes.status).toBe(201);
    const created = ((await createdRes.json()) as ApiResponse<GearItem>).data;

    const emptyPatchRes = await apiRequest(`/api/v1/gear-items/${created.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(emptyPatchRes.status).toBe(400);
  });

  it('retourne 404 si paidByUserId ou item id est introuvable', async () => {
    const unknownPayerPost = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Objectif 50mm',
        status: 'OWNED',
        priceCents: 25000,
        paidByUserId: randomUUID(),
      }),
    });
    expect(unknownPayerPost.status).toBe(404);

    const unknownItemPatch = await apiRequest(`/api/v1/gear-items/${randomUUID()}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Maj' }),
    });
    expect(unknownItemPatch.status).toBe(404);

    const unknownItemDelete = await apiRequest(`/api/v1/gear-items/${randomUUID()}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(unknownItemDelete.status).toBe(404);
  });

  it('normalise payerSharePercent selon shareMode et gère purchasedAt sur POST et transition WISHLIST -> OWNED -> WISHLIST', async () => {
    // 1. POST OWNED en SPLIT_50_50 avec payerSharePercent=99 forcé à 50 et auto purchasedAt
    const ownedSplitRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Boîtier Sony',
        category: 'CAMERA',
        status: 'OWNED',
        priceCents: 100000,
        paidByUserId: alexId,
        shareMode: 'SPLIT_50_50',
        payerSharePercent: 99,
        purchaseUrl: '',
        notes: '   ',
      }),
    });
    expect(ownedSplitRes.status).toBe(201);
    const ownedSplit = ((await ownedSplitRes.json()) as ApiResponse<GearItem>).data;
    expect(ownedSplit.payerSharePercent).toBe(50);
    expect(ownedSplit.purchasedAt).toMatch(ISO_UTC_REGEX);
    expect(ownedSplit.purchaseUrl).toBeNull();
    expect(ownedSplit.notes).toBeNull();

    // 2. POST WISHLIST en PERSONAL avec payerSharePercent=10 forcé à 100 et purchasedAt=null
    const wishlistPersonalRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Pointes perso',
        category: 'OTHER',
        status: 'WISHLIST',
        priceCents: 18000,
        shareMode: 'PERSONAL',
        payerSharePercent: 10,
      }),
    });
    expect(wishlistPersonalRes.status).toBe(201);
    const wishlistPersonal = ((await wishlistPersonalRes.json()) as ApiResponse<GearItem>).data;
    expect(wishlistPersonal.payerSharePercent).toBe(100);
    expect(wishlistPersonal.purchasedAt).toBeNull();

    // 3. PATCH WISHLIST -> OWNED avec payeur Hugo -> auto purchasedAt
    const boughtRes = await apiRequest(`/api/v1/gear-items/${wishlistPersonal.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        status: 'OWNED',
        paidByUserId: hugoId,
        shareMode: 'CUSTOM',
        payerSharePercent: 75,
      }),
    });
    expect(boughtRes.status).toBe(200);
    const bought = ((await boughtRes.json()) as ApiResponse<GearItem>).data;
    expect(bought.status).toBe('OWNED');
    expect(bought.paidByUser?.name).toBe('Hugo');
    expect(bought.shareMode).toBe('CUSTOM');
    expect(bought.payerSharePercent).toBe(75);
    expect(bought.purchasedAt).toMatch(ISO_UTC_REGEX);

    // 4. PATCH passage CUSTOM -> SPLIT_50_50 force payerSharePercent=50 et OWNED -> WISHLIST remet purchasedAt=null
    const backToWishlistRes = await apiRequest(`/api/v1/gear-items/${bought.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        status: 'WISHLIST',
        shareMode: 'SPLIT_50_50',
        payerSharePercent: 80,
      }),
    });
    expect(backToWishlistRes.status).toBe(200);
    const backToWishlist = ((await backToWishlistRes.json()) as ApiResponse<GearItem>).data;
    expect(backToWishlist.payerSharePercent).toBe(50);
    expect(backToWishlist.purchasedAt).toBeNull();
  });

  it('calcule la balance Duo exacte en centimes sans flottants (cas impairs 101 cts, CUSTOM, PERSONAL, wishlist/sold ignorés, somme=0)', async () => {
    // 1. Item impair 101 cts payé par Alex en SPLIT_50_50 -> Alex share = 51, Hugo share = 50 -> Hugo doit 50 à Alex
    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Adaptateur 101 cts',
        status: 'OWNED',
        priceCents: 101,
        paidByUserId: alexId,
        shareMode: 'SPLIT_50_50',
      }),
    });

    const summaryOddRes = await apiRequest('/api/v1/gear-items/summary', {
      headers: { cookie: authCookie },
    });
    expect(summaryOddRes.status).toBe(200);
    const summaryOdd = ((await summaryOddRes.json()) as ApiResponse<GearBudgetSummary>).data;
    expect(summaryOdd.ownedTotalCents).toBe(101);
    expect(summaryOdd.settlement?.fromUser.id).toBe(hugoId);
    expect(summaryOdd.settlement?.toUser.id).toBe(alexId);
    expect(summaryOdd.settlement?.amountCents).toBe(50);
    expect(summaryOdd.memberBalances).toEqual([
      expect.objectContaining({
        user: expect.objectContaining({ id: alexId }),
        paidCents: 101,
        shareCents: 51,
        netBalanceCents: 50,
      }),
      expect.objectContaining({
        user: expect.objectContaining({ id: hugoId }),
        paidCents: 0,
        shareCents: 50,
        netBalanceCents: -50,
      }),
    ]);
    expect(summaryOdd.memberBalances.reduce((sum, m) => sum + m.netBalanceCents, 0)).toBe(0);

    // 1b. Item 99 cts payé par Alex en PERSONAL avec payerSharePercent=10 -> forcé à 100%, aucun impact sur settlement
    const personal99Res = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Sangle perso 99 cts',
        status: 'OWNED',
        priceCents: 99,
        paidByUserId: alexId,
        shareMode: 'PERSONAL',
        payerSharePercent: 10,
      }),
    });
    expect(personal99Res.status).toBe(201);
    const personal99 = ((await personal99Res.json()) as ApiResponse<GearItem>).data;
    expect(personal99.payerSharePercent).toBe(100);

    const summaryAfterPersonal99Res = await apiRequest('/api/v1/gear-items/summary', {
      headers: { cookie: authCookie },
    });
    const summaryAfterPersonal99 =
      ((await summaryAfterPersonal99Res.json()) as ApiResponse<GearBudgetSummary>).data;
    expect(summaryAfterPersonal99.ownedTotalCents).toBe(200);
    expect(summaryAfterPersonal99.settlement?.amountCents).toBe(50);
    expect(summaryAfterPersonal99.memberBalances).toEqual([
      expect.objectContaining({
        user: expect.objectContaining({ id: alexId }),
        paidCents: 200,
        shareCents: 150,
        netBalanceCents: 50,
      }),
      expect.objectContaining({
        user: expect.objectContaining({ id: hugoId }),
        paidCents: 0,
        shareCents: 50,
        netBalanceCents: -50,
      }),
    ]);

    // 2. Item PERSONAL payé par Hugo (5000 cts) + WISHLIST + SOLD + sans payeur -> ignorés du settlement
    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Sac perso Hugo',
        status: 'OWNED',
        priceCents: 5000,
        paidByUserId: hugoId,
        shareMode: 'PERSONAL',
      }),
    });
    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Drone souhaité',
        status: 'WISHLIST',
        priceCents: 40000,
        paidByUserId: alexId,
        shareMode: 'SPLIT_50_50',
      }),
    });
    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Ancien trépied vendu',
        status: 'SOLD',
        priceCents: 15000,
        paidByUserId: alexId,
        shareMode: 'SPLIT_50_50',
      }),
    });
    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Câble cadeau sans payeur',
        status: 'OWNED',
        priceCents: 2000,
        paidByUserId: null,
      }),
    });

    // 3. Item CUSTOM payé par Hugo (200 cts, 75% pour Hugo -> Hugo 150, Alex 50) -> équilibre parfait !
    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Filtre ND',
        status: 'OWNED',
        priceCents: 200,
        paidByUserId: hugoId,
        shareMode: 'CUSTOM',
        payerSharePercent: 75,
      }),
    });

    const summaryBalancedRes = await apiRequest('/api/v1/gear-items/summary', {
      headers: { cookie: authCookie },
    });
    const summaryBalanced =
      ((await summaryBalancedRes.json()) as ApiResponse<GearBudgetSummary>).data;
    expect(summaryBalanced.ownedTotalCents).toBe(101 + 99 + 5000 + 2000 + 200);
    expect(summaryBalanced.wishlistTotalCents).toBe(40000);
    expect(summaryBalanced.soldTotalCents).toBe(15000);
    expect(summaryBalanced.ownedCount).toBe(5);
    expect(summaryBalanced.wishlistCount).toBe(1);
    expect(summaryBalanced.soldCount).toBe(1);
    expect(summaryBalanced.settlement).toBeNull();
    expect(summaryBalanced.memberBalances.every((m) => m.netBalanceCents === 0)).toBe(true);

    // 4. Item payé par Hugo en SPLIT_50_50 (1000 cts) -> Alex doit 500 cts à Hugo (settlement inversé)
    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Batterie externe',
        status: 'OWNED',
        priceCents: 1000,
        paidByUserId: hugoId,
        shareMode: 'SPLIT_50_50',
      }),
    });

    const summaryReverseRes = await apiRequest('/api/v1/gear-items/summary', {
      headers: { cookie: authCookie },
    });
    const summaryReverse = ((await summaryReverseRes.json()) as ApiResponse<GearBudgetSummary>).data;
    expect(summaryReverse.settlement?.fromUser.id).toBe(alexId);
    expect(summaryReverse.settlement?.toUser.id).toBe(hugoId);
    expect(summaryReverse.settlement?.amountCents).toBe(500);
  });

  it('filtre et trie GET /api/v1/gear-items (OWNED -> WISHLIST -> SOLD, search, unassigned) et nettoie shoot_gear_checks.gear_item_id lors du DELETE', async () => {
    const ownedRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Caméra Sony 100% piste',
        category: 'CAMERA',
        status: 'OWNED',
        priceCents: 109900,
        paidByUserId: alexId,
      }),
    });
    const owned = ((await ownedRes.json()) as ApiResponse<GearItem>).data;

    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Micro Wish',
        category: 'AUDIO',
        status: 'WISHLIST',
        priceCents: 20000,
      }),
    });
    await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Vieux Trépied Vendu',
        category: 'TRIPOD',
        status: 'SOLD',
        priceCents: 5000,
        paidByUserId: hugoId,
      }),
    });

    // Tri par statut via gear_items_sorted : OWNED puis WISHLIST puis SOLD
    const listAllRes = await apiRequest('/api/v1/gear-items', {
      headers: { cookie: authCookie },
    });
    const listAll = (await listAllRes.json()) as ApiListResponse<GearItem>;
    expect(listAll.data.map((i) => i.status)).toEqual(['OWNED', 'WISHLIST', 'SOLD']);

    // Filtre paidByUserId=unassigned
    const unassignedRes = await apiRequest('/api/v1/gear-items?paidByUserId=unassigned', {
      headers: { cookie: authCookie },
    });
    const unassigned = (await unassignedRes.json()) as ApiListResponse<GearItem>;
    expect(unassigned.data.map((i) => i.name)).toEqual(['Micro Wish']);

    // Filtre search avec caractère '%' échappé
    const searchRes = await apiRequest(
      `/api/v1/gear-items?search=${encodeURIComponent('100%')}`,
      { headers: { cookie: authCookie } },
    );
    const searchBody = (await searchRes.json()) as ApiListResponse<GearItem>;
    expect(searchBody.data.map((i) => i.id)).toEqual([owned.id]);

    // Liaison avec ShootGearCheck puis suppression du GearItem -> gearItemId passe à null
    const sessionRes = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Séance piste avec matos',
        scheduledAt: '2026-12-20T17:00:00Z',
      }),
    });
    expect(sessionRes.status).toBe(201);
    const session = ((await sessionRes.json()) as ApiResponse<ShootSessionDetail>).data;

    const checkRes = await apiRequest(`/api/v1/shoot-sessions/${session.id}/gear-checks`, {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        label: owned.name,
        gearItemId: owned.id,
        isChecked: true,
      }),
    });
    expect(checkRes.status).toBe(201);
    const createdCheck = ((await checkRes.json()) as ApiResponse<ShootGearCheck>).data;
    expect(createdCheck.gearItemId).toBe(owned.id);

    const deleteGearRes = await apiRequest(`/api/v1/gear-items/${owned.id}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(deleteGearRes.status).toBe(204);

    const detailAfterDeleteRes = await apiRequest(`/api/v1/shoot-sessions/${session.id}`, {
      headers: { cookie: authCookie },
    });
    const detailAfterDelete =
      ((await detailAfterDeleteRes.json()) as ApiResponse<ShootSessionDetail>).data;
    expect(detailAfterDelete.gearChecks).toHaveLength(1);
    expect(detailAfterDelete.gearChecks[0]?.label).toBe(owned.name);
    expect(detailAfterDelete.gearChecks[0]?.gearItemId).toBeNull();
    expect(detailAfterDelete.gearChecks[0]?.isChecked).toBe(true);
  });

  it('gère le cas < 2 membres dans getSummary sans settlement et avec netBalanceCents = 0', async () => {
    const soloUser: UserSummary = {
      id: alexId,
      email: 'alex@socialmanager.local',
      name: 'Alex',
      role: 'FOUNDER',
      avatarColor: '#FF5A1F',
    };

    const mockGearRepo: Pick<GearItemRepository, 'findAllForSummary'> = {
      async findAllForSummary() {
        return [
          {
            id: randomUUID(),
            status: 'OWNED',
            priceCents: 12000,
            paidByUserId: alexId,
            shareMode: 'SPLIT_50_50',
            payerSharePercent: 50,
          },
        ];
      },
    };
    const mockUserRepo: Pick<UserRepository, 'findAllSummaries'> = {
      async findAllSummaries() {
        return [soloUser];
      },
    };

    const soloService = createGearService({
      gearItemRepository: mockGearRepo as GearItemRepository,
      userRepository: mockUserRepo as UserRepository,
    });

    const summary = await soloService.getSummary();
    expect(summary.settlement).toBeNull();
    expect(summary.memberBalances).toEqual([
      {
        user: soloUser,
        paidCents: 12000,
        shareCents: 12000,
        netBalanceCents: 0,
      },
    ]);
  });

  it('rejette un cookie forgé (401) et valide tous les champs Zod invalides avec details par champ (400)', async () => {
    // Arrange & Act : cookie falsifié
    const forgedRes = await apiRequest('/api/v1/gear-items/summary', {
      headers: { cookie: `${TEST_AUTH_COOKIE_NAME}=forged-token-value` },
    });
    expect(forgedRes.status).toBe(401);
    expect(((await forgedRes.json()) as ApiErrorResponse).error.code).toBe('UNAUTHORIZED');

    // Act : champs invalides multiples dans POST
    const multiInvalidRes = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: '   ',
        priceCents: 100_000_001,
        payerSharePercent: -1,
        purchaseUrl: 'ftp://files.local/gear',
        purchasedAt: 'not-an-iso-date',
        paidByUserId: 'not-a-uuid',
      }),
    });

    // Assert
    expect(multiInvalidRes.status).toBe(400);
    const multiBody = (await multiInvalidRes.json()) as ApiErrorResponse;
    expect(multiBody.error.code).toBe('VALIDATION_ERROR');
    expect(multiBody.error.details.map((d) => d.field)).toEqual(
      expect.arrayContaining([
        'name',
        'priceCents',
        'payerSharePercent',
        'purchaseUrl',
        'purchasedAt',
        'paidByUserId',
      ]),
    );
  });

  it('gère les filtres combinés, la pagination, la suppression de champs optionnels via PATCH et l’arrondi CUSTOM 33%/0%', async () => {
    // Arrange : 3 items variés
    const item1Res = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Bague adaptation',
        category: 'ACCESSORY',
        status: 'OWNED',
        priceCents: 103,
        paidByUserId: alexId,
        shareMode: 'CUSTOM',
        payerSharePercent: 33,
        purchaseUrl: 'https://example.com/bague',
        notes: 'Note spéciale piste',
      }),
    });
    expect(item1Res.status).toBe(201);
    const item1 = ((await item1Res.json()) as ApiResponse<GearItem>).data;

    const item2Res = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Réflecteur 5-en-1',
        category: 'LIGHTING',
        status: 'OWNED',
        priceCents: 100,
        paidByUserId: hugoId,
        shareMode: 'CUSTOM',
        payerSharePercent: 0,
      }),
    });
    expect(item2Res.status).toBe(201);

    const item3Res = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Clamp bureau',
        category: 'ACCESSORY',
        status: 'WISHLIST',
        priceCents: 2500,
        shareMode: 'CUSTOM',
      }),
    });
    expect(item3Res.status).toBe(201);
    const item3 = ((await item3Res.json()) as ApiResponse<GearItem>).data;
    expect(item3.payerSharePercent).toBe(50);

    // Assert : balance CUSTOM
    const summaryRes = await apiRequest('/api/v1/gear-items/summary', {
      headers: { cookie: authCookie },
    });
    const summary = ((await summaryRes.json()) as ApiResponse<GearBudgetSummary>).data;
    expect(summary.settlement?.fromUser.id).toBe(alexId);
    expect(summary.settlement?.toUser.id).toBe(hugoId);
    expect(summary.settlement?.amountCents).toBe(31);

    // Act : filtre category + paidByUserId=<uuid> + search sur notes
    const filteredRes = await apiRequest(
      `/api/v1/gear-items?category=ACCESSORY&paidByUserId=${alexId}&search=sp%C3%A9ciale`,
      { headers: { cookie: authCookie } },
    );
    const filtered = (await filteredRes.json()) as ApiListResponse<GearItem>;
    expect(filtered.data.map((i) => i.id)).toEqual([item1.id]);

    // Act : pagination page=2&limit=2
    const page2Res = await apiRequest('/api/v1/gear-items?page=2&limit=2', {
      headers: { cookie: authCookie },
    });
    const page2 = (await page2Res.json()) as ApiListResponse<GearItem>;
    expect(page2.meta).toEqual({ total: 3, page: 2, limit: 2 });
    expect(page2.data).toHaveLength(1);

    // Act : PATCH clearing optional fields + 404 unknown paidByUserId
    const badPayerPatch = await apiRequest(`/api/v1/gear-items/${item1.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ paidByUserId: randomUUID() }),
    });
    expect(badPayerPatch.status).toBe(404);

    const clearFieldsRes = await apiRequest(`/api/v1/gear-items/${item1.id}`, {
      method: 'PATCH',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        status: 'SOLD',
        purchaseUrl: '',
        notes: '',
        paidByUserId: '',
      }),
    });
    expect(clearFieldsRes.status).toBe(200);
    const cleared = ((await clearFieldsRes.json()) as ApiResponse<GearItem>).data;
    expect(cleared.status).toBe('SOLD');
    expect(cleared.purchasedAt).toMatch(ISO_UTC_REGEX);
    expect(cleared.purchaseUrl).toBeNull();
    expect(cleared.notes).toBeNull();
    expect(cleared.paidByUserId).toBeNull();
    expect(cleared.paidByUser).toBeNull();
  });

  it('met gear_item_id = NULL sur toutes les séances liées lors du DELETE sans altérer les autres équipements liés', async () => {
    const g1Res = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Micro à supprimer',
        status: 'OWNED',
        priceCents: 20000,
        paidByUserId: alexId,
      }),
    });
    const g2Res = await apiRequest('/api/v1/gear-items', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'Trépied conservé',
        status: 'OWNED',
        priceCents: 10000,
        paidByUserId: hugoId,
      }),
    });
    const s1Res = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Séance 1', scheduledAt: '2026-12-21T10:00:00Z' }),
    });
    const s2Res = await apiRequest('/api/v1/shoot-sessions', {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Séance 2', scheduledAt: '2026-12-22T10:00:00Z' }),
    });

    expect(g1Res.status).toBe(201);
    expect(g2Res.status).toBe(201);
    expect(s1Res.status).toBe(201);
    expect(s2Res.status).toBe(201);

    const g1 = ((await g1Res.json()) as ApiResponse<GearItem>).data;
    const g2 = ((await g2Res.json()) as ApiResponse<GearItem>).data;
    const s1 = ((await s1Res.json()) as ApiResponse<ShootSessionDetail>).data;
    const s2 = ((await s2Res.json()) as ApiResponse<ShootSessionDetail>).data;

    const c1Res = await apiRequest(`/api/v1/shoot-sessions/${s1.id}/gear-checks`, {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ label: g1.name, gearItemId: g1.id, isChecked: true }),
    });
    const c2Res = await apiRequest(`/api/v1/shoot-sessions/${s1.id}/gear-checks`, {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ label: g2.name, gearItemId: g2.id, isChecked: false }),
    });
    const c3Res = await apiRequest(`/api/v1/shoot-sessions/${s2.id}/gear-checks`, {
      method: 'POST',
      headers: { cookie: authCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ label: g1.name, gearItemId: g1.id, isChecked: false }),
    });
    expect(c1Res.status).toBe(201);
    expect(c2Res.status).toBe(201);
    expect(c3Res.status).toBe(201);

    // Act
    const delRes = await apiRequest(`/api/v1/gear-items/${g1.id}`, {
      method: 'DELETE',
      headers: { cookie: authCookie },
    });
    expect(delRes.status).toBe(204);

    // Assert : checks liés à g1 ont gearItemId = null ; check lié à g2 intact ; summary mis à jour
    const [d1Res, d2Res, summaryAfterRes] = await Promise.all([
      apiRequest(`/api/v1/shoot-sessions/${s1.id}`, { headers: { cookie: authCookie } }),
      apiRequest(`/api/v1/shoot-sessions/${s2.id}`, { headers: { cookie: authCookie } }),
      apiRequest('/api/v1/gear-items/summary', { headers: { cookie: authCookie } }),
    ]);

    const d1 = ((await d1Res.json()) as ApiResponse<ShootSessionDetail>).data;
    const d2 = ((await d2Res.json()) as ApiResponse<ShootSessionDetail>).data;
    const summaryAfter = ((await summaryAfterRes.json()) as ApiResponse<GearBudgetSummary>).data;

    expect(d1.gearChecks).toHaveLength(2);
    expect(d1.gearChecks[0]?.gearItemId).toBeNull();
    expect(d1.gearChecks[0]?.isChecked).toBe(true);
    expect(d1.gearChecks[1]?.gearItemId).toBe(g2.id);

    expect(d2.gearChecks).toHaveLength(1);
    expect(d2.gearChecks[0]?.gearItemId).toBeNull();
    expect(d2.gearChecks[0]?.label).toBe(g1.name);

    expect(summaryAfter.ownedTotalCents).toBe(10000);
    expect(summaryAfter.ownedCount).toBe(1);
  });
});
