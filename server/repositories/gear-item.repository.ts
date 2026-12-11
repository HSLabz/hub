import type { Database } from '#shared/types/database';
import {
  GEAR_CATEGORIES,
  GEAR_SHARE_MODES,
  GEAR_STATUSES,
  type GearCategory,
  type GearItem,
  type GearItemListQuery,
  type GearShareMode,
  type GearStatus,
} from '#shared/types/gear';
import type { AppSupabaseClient } from '../utils/supabase';
import {
  escapePostgrestIlike,
  fetchUserSummariesMap,
  requireViewField,
  throwIfPostgrestError,
  toDomainEnum,
  toIsoUtc,
  toIsoUtcNullable,
} from './shared';

type GearItemRow = Database['public']['Tables']['gear_items']['Row'];
type GearItemSortedRow = Database['public']['Views']['gear_items_sorted']['Row'];
type GearItemUpdateRow = Database['public']['Tables']['gear_items']['Update'];

export interface NewGearItemRecord {
  id: string;
  name: string;
  category: GearCategory;
  status: GearStatus;
  priceCents: number;
  purchaseUrl: string | null;
  purchasedAt: string | null;
  paidByUserId: string | null;
  shareMode: GearShareMode;
  payerSharePercent: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export type GearItemUpdatePatch = Partial<Omit<NewGearItemRecord, 'id' | 'createdAt'>>;

export interface GearItemSummaryRow {
  id: string;
  status: GearStatus;
  priceCents: number;
  paidByUserId: string | null;
  shareMode: GearShareMode;
  payerSharePercent: number;
}

export interface GearItemRepository {
  list(query: GearItemListQuery): Promise<{ items: GearItem[]; total: number }>;
  findAllForSummary(): Promise<GearItemSummaryRow[]>;
  findById(id: string): Promise<GearItem | null>;
  create(input: NewGearItemRecord): Promise<GearItem>;
  update(id: string, patch: GearItemUpdatePatch): Promise<GearItem | null>;
  deleteById(id: string): Promise<boolean>;
}

function normalizeGearSortedRow(row: GearItemSortedRow): GearItemRow {
  return {
    id: requireViewField(row.id, 'gear_items_sorted.id'),
    name: requireViewField(row.name, 'gear_items_sorted.name'),
    category: requireViewField(row.category, 'gear_items_sorted.category'),
    status: requireViewField(row.status, 'gear_items_sorted.status'),
    price_cents: requireViewField(row.price_cents, 'gear_items_sorted.price_cents'),
    purchase_url: row.purchase_url,
    purchased_at: row.purchased_at,
    paid_by_user_id: row.paid_by_user_id,
    share_mode: requireViewField(row.share_mode, 'gear_items_sorted.share_mode'),
    payer_share_percent: requireViewField(
      row.payer_share_percent,
      'gear_items_sorted.payer_share_percent',
    ),
    notes: row.notes,
    created_at: requireViewField(row.created_at, 'gear_items_sorted.created_at'),
    updated_at: requireViewField(row.updated_at, 'gear_items_sorted.updated_at'),
  };
}

async function hydrateGearItems(
  supabase: AppSupabaseClient,
  rows: GearItemRow[],
): Promise<GearItem[]> {
  if (rows.length === 0) {
    return [];
  }

  const usersMap = await fetchUserSummariesMap(
    supabase,
    rows.map((row) => row.paid_by_user_id),
  );

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    category: toDomainEnum(row.category, GEAR_CATEGORIES, 'gear_items.category'),
    status: toDomainEnum(row.status, GEAR_STATUSES, 'gear_items.status'),
    priceCents: row.price_cents,
    purchaseUrl: row.purchase_url,
    purchasedAt: toIsoUtcNullable(row.purchased_at),
    paidByUserId: row.paid_by_user_id,
    paidByUser: row.paid_by_user_id ? (usersMap.get(row.paid_by_user_id) ?? null) : null,
    shareMode: toDomainEnum(row.share_mode, GEAR_SHARE_MODES, 'gear_items.share_mode'),
    payerSharePercent: row.payer_share_percent,
    notes: row.notes,
    createdAt: toIsoUtc(row.created_at),
    updatedAt: toIsoUtc(row.updated_at),
  }));
}

export function createGearItemRepository(supabase: AppSupabaseClient): GearItemRepository {
  return {
    async list(query: GearItemListQuery): Promise<{ items: GearItem[]; total: number }> {
      const offset = (query.page - 1) * query.limit;

      let builder = supabase.from('gear_items_sorted').select('*', { count: 'exact' });

      if (query.status) {
        builder = builder.eq('status', query.status);
      }
      if (query.category) {
        builder = builder.eq('category', query.category);
      }
      if (query.paidByUserId === 'unassigned') {
        builder = builder.is('paid_by_user_id', null);
      } else if (query.paidByUserId) {
        builder = builder.eq('paid_by_user_id', query.paidByUserId);
      }
      if (query.search) {
        const escaped = escapePostgrestIlike(query.search.trim());
        const pattern = `"%${escaped}%"`;
        builder = builder.or(`name.ilike.${pattern},notes.ilike.${pattern}`);
      }

      const { data, count, error } = await builder
        .order('status_rank', { ascending: true })
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false })
        .range(offset, offset + query.limit - 1);

      throwIfPostgrestError(error);

      const normalizedRows = (data ?? []).map(normalizeGearSortedRow);
      const items = await hydrateGearItems(supabase, normalizedRows);
      return {
        items,
        total: count ?? 0,
      };
    },

    async findAllForSummary(): Promise<GearItemSummaryRow[]> {
      const { data, error } = await supabase
        .from('gear_items')
        .select('id, status, price_cents, paid_by_user_id, share_mode, payer_share_percent');

      throwIfPostgrestError(error);

      return (data ?? []).map((row) => ({
        id: row.id,
        status: toDomainEnum(row.status, GEAR_STATUSES, 'gear_items.status'),
        priceCents: row.price_cents,
        paidByUserId: row.paid_by_user_id,
        shareMode: toDomainEnum(row.share_mode, GEAR_SHARE_MODES, 'gear_items.share_mode'),
        payerSharePercent: row.payer_share_percent,
      }));
    },

    async findById(id: string): Promise<GearItem | null> {
      const { data, error } = await supabase
        .from('gear_items')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!data) {
        return null;
      }

      const [hydrated] = await hydrateGearItems(supabase, [data]);
      return hydrated ?? null;
    },

    async create(input: NewGearItemRecord): Promise<GearItem> {
      const { data: created, error } = await supabase
        .from('gear_items')
        .insert({
          id: input.id,
          name: input.name,
          category: input.category,
          status: input.status,
          price_cents: input.priceCents,
          purchase_url: input.purchaseUrl,
          purchased_at: input.purchasedAt,
          paid_by_user_id: input.paidByUserId,
          share_mode: input.shareMode,
          payer_share_percent: input.payerSharePercent,
          notes: input.notes,
          created_at: input.createdAt,
          updated_at: input.updatedAt,
        })
        .select('*')
        .single();

      throwIfPostgrestError(error);
      if (!created) {
        throw new Error('Failed to insert gear item record.');
      }

      const [hydrated] = await hydrateGearItems(supabase, [created]);
      if (!hydrated) {
        throw new Error('Failed to hydrate created gear item record.');
      }
      return hydrated;
    },

    async update(id: string, patch: GearItemUpdatePatch): Promise<GearItem | null> {
      const updatePayload: GearItemUpdateRow = {};
      if (patch.name !== undefined) updatePayload.name = patch.name;
      if (patch.category !== undefined) updatePayload.category = patch.category;
      if (patch.status !== undefined) updatePayload.status = patch.status;
      if (patch.priceCents !== undefined) updatePayload.price_cents = patch.priceCents;
      if (patch.purchaseUrl !== undefined) updatePayload.purchase_url = patch.purchaseUrl;
      if (patch.purchasedAt !== undefined) updatePayload.purchased_at = patch.purchasedAt;
      if (patch.paidByUserId !== undefined) updatePayload.paid_by_user_id = patch.paidByUserId;
      if (patch.shareMode !== undefined) updatePayload.share_mode = patch.shareMode;
      if (patch.payerSharePercent !== undefined) {
        updatePayload.payer_share_percent = patch.payerSharePercent;
      }
      if (patch.notes !== undefined) updatePayload.notes = patch.notes;
      if (patch.updatedAt !== undefined) updatePayload.updated_at = patch.updatedAt;

      const { data: updated, error } = await supabase
        .from('gear_items')
        .update(updatePayload)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!updated) {
        return null;
      }

      const [hydrated] = await hydrateGearItems(supabase, [updated]);
      return hydrated ?? null;
    },

    async deleteById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('gear_items')
        .delete()
        .eq('id', id)
        .select('id');

      throwIfPostgrestError(error);
      return (data?.length ?? 0) > 0;
    },
  };
}
