import { randomUUID } from 'node:crypto';
import type { PaginationMeta } from '#shared/types/api';
import type {
  CreateGearItemInput,
  GearBudgetSummary,
  GearItem,
  GearItemListQuery,
  GearMemberBalance,
  GearSettlement,
  GearShareMode,
  UpdateGearItemInput,
} from '#shared/types/gear';
import type {
  GearItemRepository,
  GearItemUpdatePatch,
} from '../repositories/gear-item.repository';
import type { UserRepository } from '../repositories/user.repository';
import { notFoundError } from '../utils/api-error';

export interface GearServiceDeps {
  gearItemRepository: GearItemRepository;
  userRepository: UserRepository;
  now?: () => Date;
}

export interface ListGearItemsResult {
  items: GearItem[];
  meta: PaginationMeta;
}

export function resolveEffectiveSharePercent(
  shareMode: GearShareMode,
  payerSharePercent: number,
): number {
  if (shareMode === 'SPLIT_50_50') {
    return 50;
  }
  if (shareMode === 'PERSONAL') {
    return 100;
  }
  return payerSharePercent;
}

export function createGearService(deps: GearServiceDeps) {
  const gearRepo = deps.gearItemRepository;
  const usersRepo = deps.userRepository;
  const getNow = deps.now ?? (() => new Date());

  return {
    async listGearItems(query: GearItemListQuery): Promise<ListGearItemsResult> {
      const { items, total } = await gearRepo.list(query);
      return {
        items,
        meta: {
          total,
          page: query.page,
          limit: query.limit,
        },
      };
    },

    async getSummary(): Promise<GearBudgetSummary> {
      const [allItems, duoMembers] = await Promise.all([
        gearRepo.findAllForSummary(),
        usersRepo.findAllSummaries(),
      ]);

      let ownedTotalCents = 0;
      let wishlistTotalCents = 0;
      let soldTotalCents = 0;
      let ownedCount = 0;
      let wishlistCount = 0;
      let soldCount = 0;

      for (const item of allItems) {
        if (item.status === 'OWNED') {
          ownedTotalCents += item.priceCents;
          ownedCount += 1;
        } else if (item.status === 'WISHLIST') {
          wishlistTotalCents += item.priceCents;
          wishlistCount += 1;
        } else if (item.status === 'SOLD') {
          soldTotalCents += item.priceCents;
          soldCount += 1;
        }
      }

      const memberBalances: GearMemberBalance[] = duoMembers.map((user) => ({
        user,
        paidCents: 0,
        shareCents: 0,
        netBalanceCents: 0,
      }));
      const balanceByUserId = new Map<string, GearMemberBalance>(
        memberBalances.map((balance) => [balance.user.id, balance]),
      );

      let settlement: GearSettlement | null = null;

      if (memberBalances.length === 2) {
        const [m0, m1] = memberBalances;
        if (m0 && m1) {
          for (const item of allItems) {
            if (item.status !== 'OWNED' || item.paidByUserId === null) {
              continue;
            }
            const payerBalance = balanceByUserId.get(item.paidByUserId);
            if (!payerBalance) {
              continue;
            }
            const otherBalance = payerBalance === m0 ? m1 : m0;
            const priceCents = item.priceCents;
            const effectivePercent = resolveEffectiveSharePercent(
              item.shareMode,
              item.payerSharePercent,
            );
            const payerShare = Math.round((priceCents * effectivePercent) / 100);
            const otherShare = priceCents - payerShare;

            payerBalance.paidCents += priceCents;
            payerBalance.shareCents += payerShare;
            otherBalance.shareCents += otherShare;
          }

          m0.netBalanceCents = m0.paidCents - m0.shareCents;
          m1.netBalanceCents = m1.paidCents - m1.shareCents;

          if (m0.netBalanceCents > 0) {
            settlement = {
              fromUser: m1.user,
              toUser: m0.user,
              amountCents: m0.netBalanceCents,
            };
          } else if (m0.netBalanceCents < 0) {
            settlement = {
              fromUser: m0.user,
              toUser: m1.user,
              amountCents: m1.netBalanceCents,
            };
          }
        }
      } else {
        for (const item of allItems) {
          if (item.status !== 'OWNED' || item.paidByUserId === null) {
            continue;
          }
          const payerBalance = balanceByUserId.get(item.paidByUserId);
          if (payerBalance) {
            payerBalance.paidCents += item.priceCents;
          }
        }
        for (const balance of memberBalances) {
          balance.shareCents = balance.paidCents;
          balance.netBalanceCents = 0;
        }
      }

      return {
        ownedTotalCents,
        wishlistTotalCents,
        soldTotalCents,
        ownedCount,
        wishlistCount,
        soldCount,
        memberBalances,
        settlement,
      };
    },

    async createGearItem(input: CreateGearItemInput): Promise<GearItem> {
      if (typeof input.paidByUserId === 'string') {
        const payer = await usersRepo.findById(input.paidByUserId);
        if (!payer) {
          throw notFoundError('Payeur introuvable.');
        }
      }

      const nowIso = getNow().toISOString();
      const payerSharePercent = resolveEffectiveSharePercent(
        input.shareMode,
        input.payerSharePercent,
      );
      const purchasedAt =
        input.status === 'OWNED'
          ? (input.purchasedAt ?? nowIso)
          : (input.purchasedAt ?? null);

      return gearRepo.create({
        id: randomUUID(),
        name: input.name,
        category: input.category,
        status: input.status,
        priceCents: input.priceCents,
        purchaseUrl: input.purchaseUrl ?? null,
        purchasedAt,
        paidByUserId: input.paidByUserId ?? null,
        shareMode: input.shareMode,
        payerSharePercent,
        notes: input.notes ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    },

    async updateGearItem(id: string, input: UpdateGearItemInput): Promise<GearItem> {
      const existing = await gearRepo.findById(id);
      if (!existing) {
        throw notFoundError('Équipement introuvable.');
      }

      if (typeof input.paidByUserId === 'string') {
        const payer = await usersRepo.findById(input.paidByUserId);
        if (!payer) {
          throw notFoundError('Payeur introuvable.');
        }
      }

      const nowIso = getNow().toISOString();
      const nextShareMode = input.shareMode ?? existing.shareMode;
      const nextPayerSharePercent = resolveEffectiveSharePercent(
        nextShareMode,
        input.payerSharePercent ?? existing.payerSharePercent,
      );

      let nextPurchasedAt: string | null | undefined = input.purchasedAt;
      if (input.status === 'OWNED') {
        if (
          (input.purchasedAt === undefined || input.purchasedAt === null) &&
          !existing.purchasedAt
        ) {
          nextPurchasedAt = nowIso;
        }
      } else if (input.status === 'WISHLIST') {
        if (input.purchasedAt === undefined) {
          nextPurchasedAt = null;
        }
      }

      const patch: GearItemUpdatePatch = {
        payerSharePercent: nextPayerSharePercent,
        updatedAt: nowIso,
      };

      if (input.name !== undefined) {
        patch.name = input.name;
      }
      if (input.category !== undefined) {
        patch.category = input.category;
      }
      if (input.status !== undefined) {
        patch.status = input.status;
      }
      if (input.priceCents !== undefined) {
        patch.priceCents = input.priceCents;
      }
      if (input.purchaseUrl !== undefined) {
        patch.purchaseUrl = input.purchaseUrl;
      }
      if (nextPurchasedAt !== undefined) {
        patch.purchasedAt = nextPurchasedAt;
      }
      if (input.paidByUserId !== undefined) {
        patch.paidByUserId = input.paidByUserId;
      }
      if (input.shareMode !== undefined) {
        patch.shareMode = input.shareMode;
      }
      if (input.notes !== undefined) {
        patch.notes = input.notes;
      }

      const updated = await gearRepo.update(id, patch);
      if (!updated) {
        throw notFoundError('Équipement introuvable.');
      }
      return updated;
    },

    async deleteGearItem(id: string): Promise<void> {
      const deleted = await gearRepo.deleteById(id);
      if (!deleted) {
        throw notFoundError('Équipement introuvable.');
      }
    },
  };
}

export type GearService = ReturnType<typeof createGearService>;
