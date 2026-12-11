import { PUBLICATION_PLATFORMS, PUBLICATION_SLOT_STATUSES } from '#shared/types/calendar';
import type { Database } from '#shared/types/database';
import { METRIC_PLATFORMS, type MetricPlatform } from '#shared/types/goals';
import {
  CONTENT_FORMATS,
  CONTENT_PILLARS,
  CONTENT_PRIORITIES,
  CONTENT_STATUSES,
  type ContentFormat,
  type ContentItem,
  type ContentItemDetail,
  type ContentItemListQuery,
  type ContentLinkedShot,
  type ContentLinkedSlot,
  type ContentPillar,
  type ContentPriority,
  type ContentStatus,
} from '#shared/types/editorial';
import { SHOOT_SESSION_STATUSES, SHOT_STATUSES, SHOT_TYPES } from '#shared/types/rushes';
import type { AppSupabaseClient } from '../utils/supabase';
import {
  escapePostgrestIlike,
  fetchUserSummariesMap,
  throwIfPostgrestError,
  toDomainEnum,
  toIsoUtc,
  toIsoUtcNullable,
} from './shared';

type ContentItemRow = Database['public']['Tables']['content_items']['Row'];
type ContentItemUpdateRow = Database['public']['Tables']['content_items']['Update'];

export interface NewContentItemRecord {
  id: string;
  title: string;
  pillar: ContentPillar;
  format: ContentFormat;
  status: ContentStatus;
  priority: ContentPriority;
  targetPlatforms: MetricPlatform[];
  hook: string | null;
  scriptNotes: string | null;
  rushLink: string | null;
  assigneeId: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export type ContentItemUpdatePatch = Partial<
  Omit<NewContentItemRecord, 'id' | 'createdById' | 'createdAt'>
>;

export interface ContentShotStatusCounts {
  todo: number;
  shot: number;
  retake: number;
}

export interface ContentItemRepository {
  existsById(id: string): Promise<boolean>;
  findExistingIds(ids: string[]): Promise<Set<string>>;
  list(query: ContentItemListQuery): Promise<{ items: ContentItem[]; total: number }>;
  listPendingForAssignee(assigneeId: string, limit: number): Promise<ContentItem[]>;
  countActive(): Promise<number>;
  getShotStatusCounts(contentItemId: string): Promise<ContentShotStatusCounts>;
  findById(id: string): Promise<ContentItem | null>;
  findDetailById(id: string): Promise<ContentItemDetail | null>;
  create(input: NewContentItemRecord): Promise<ContentItem>;
  update(id: string, patch: ContentItemUpdatePatch): Promise<ContentItem | null>;
  deleteById(id: string): Promise<boolean>;
}

async function hydrateContentItems(
  supabase: AppSupabaseClient,
  rows: ContentItemRow[],
): Promise<ContentItem[]> {
  if (rows.length === 0) {
    return [];
  }

  const itemIds = rows.map((row) => row.id);
  const userIds: Array<string | null> = [];
  for (const row of rows) {
    userIds.push(row.assignee_id, row.created_by_id);
  }

  const [usersMap, slotsRes, shotsRes] = await Promise.all([
    fetchUserSummariesMap(supabase, userIds),
    supabase.from('publication_slots').select('content_item_id').in('content_item_id', itemIds),
    supabase.from('shot_items').select('content_item_id').in('content_item_id', itemIds),
  ]);

  throwIfPostgrestError(slotsRes.error);
  throwIfPostgrestError(shotsRes.error);

  const slotsCountMap = new Map<string, number>();
  for (const entry of slotsRes.data ?? []) {
    slotsCountMap.set(entry.content_item_id, (slotsCountMap.get(entry.content_item_id) ?? 0) + 1);
  }

  const shotsCountMap = new Map<string, number>();
  for (const entry of shotsRes.data ?? []) {
    if (entry.content_item_id) {
      shotsCountMap.set(entry.content_item_id, (shotsCountMap.get(entry.content_item_id) ?? 0) + 1);
    }
  }

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    pillar: toDomainEnum(row.pillar, CONTENT_PILLARS, 'content_items.pillar'),
    format: toDomainEnum(row.format, CONTENT_FORMATS, 'content_items.format'),
    status: toDomainEnum(row.status, CONTENT_STATUSES, 'content_items.status'),
    priority: toDomainEnum(row.priority, CONTENT_PRIORITIES, 'content_items.priority'),
    targetPlatforms: (row.target_platforms ?? []).map((platform) =>
      toDomainEnum(platform, METRIC_PLATFORMS, 'content_items.target_platforms'),
    ),
    hook: row.hook,
    scriptNotes: row.script_notes,
    rushLink: row.rush_link,
    assigneeId: row.assignee_id,
    assignee: row.assignee_id ? (usersMap.get(row.assignee_id) ?? null) : null,
    createdById: row.created_by_id,
    createdBy: usersMap.get(row.created_by_id) ?? null,
    slotsCount: slotsCountMap.get(row.id) ?? 0,
    shotsCount: shotsCountMap.get(row.id) ?? 0,
    createdAt: toIsoUtc(row.created_at),
    updatedAt: toIsoUtc(row.updated_at),
  }));
}

export function createContentItemRepository(supabase: AppSupabaseClient): ContentItemRepository {
  return {
    async existsById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('content_items')
        .select('id')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      return Boolean(data);
    },

    async findExistingIds(ids: string[]): Promise<Set<string>> {
      const uniqueIds = Array.from(new Set(ids));
      if (uniqueIds.length === 0) {
        return new Set();
      }

      const { data, error } = await supabase
        .from('content_items')
        .select('id')
        .in('id', uniqueIds);

      throwIfPostgrestError(error);
      return new Set((data ?? []).map((row) => row.id));
    },

    async list(query: ContentItemListQuery): Promise<{ items: ContentItem[]; total: number }> {
      const offset = (query.page - 1) * query.limit;

      let builder = supabase.from('content_items').select('*', { count: 'exact' });

      if (query.status) {
        builder = builder.eq('status', query.status);
      }
      if (query.pillar) {
        builder = builder.eq('pillar', query.pillar);
      }
      if (query.format) {
        builder = builder.eq('format', query.format);
      }
      if (query.assigneeId === 'unassigned') {
        builder = builder.is('assignee_id', null);
      } else if (query.assigneeId) {
        builder = builder.eq('assignee_id', query.assigneeId);
      }
      if (query.search) {
        const escaped = escapePostgrestIlike(query.search.trim());
        const pattern = `"%${escaped}%"`;
        builder = builder.or(
          `title.ilike.${pattern},hook.ilike.${pattern},script_notes.ilike.${pattern}`,
        );
      }

      const { data, count, error } = await builder
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false })
        .range(offset, offset + query.limit - 1);

      throwIfPostgrestError(error);

      const items = await hydrateContentItems(supabase, data ?? []);
      return {
        items,
        total: count ?? 0,
      };
    },

    async listPendingForAssignee(assigneeId: string, limit: number): Promise<ContentItem[]> {
      const { data, error } = await supabase
        .from('content_items')
        .select('*')
        .eq('assignee_id', assigneeId)
        .neq('status', 'PUBLISHED')
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(limit);

      throwIfPostgrestError(error);
      return hydrateContentItems(supabase, data ?? []);
    },

    async countActive(): Promise<number> {
      const { count, error } = await supabase
        .from('content_items')
        .select('id', { count: 'exact', head: true })
        .neq('status', 'PUBLISHED');

      throwIfPostgrestError(error);
      return count ?? 0;
    },

    async getShotStatusCounts(contentItemId: string): Promise<ContentShotStatusCounts> {
      const { data, error } = await supabase
        .from('shot_items')
        .select('status')
        .eq('content_item_id', contentItemId);

      throwIfPostgrestError(error);

      const counts: ContentShotStatusCounts = { todo: 0, shot: 0, retake: 0 };
      for (const row of data ?? []) {
        if (row.status === 'TODO') {
          counts.todo += 1;
        } else if (row.status === 'SHOT') {
          counts.shot += 1;
        } else if (row.status === 'RETAKE') {
          counts.retake += 1;
        }
      }
      return counts;
    },

    async findById(id: string): Promise<ContentItem | null> {
      const { data, error } = await supabase
        .from('content_items')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!data) {
        return null;
      }

      const [hydrated] = await hydrateContentItems(supabase, [data]);
      return hydrated ?? null;
    },

    async findDetailById(id: string): Promise<ContentItemDetail | null> {
      const { data: row, error } = await supabase
        .from('content_items')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!row) {
        return null;
      }

      const [hydratedItems, slotsRes, shotsRes] = await Promise.all([
        hydrateContentItems(supabase, [row]),
        supabase
          .from('publication_slots')
          .select('id, platform, scheduled_at, status, published_url, published_at')
          .eq('content_item_id', id)
          .order('scheduled_at', { ascending: true })
          .order('created_at', { ascending: true }),
        supabase
          .from('shot_items')
          .select(
            'id, shoot_session_id, description, shot_type, status, sort_order, shoot_sessions!inner(title, scheduled_at, status)',
          )
          .eq('content_item_id', id),
      ]);

      throwIfPostgrestError(slotsRes.error);
      throwIfPostgrestError(shotsRes.error);

      const baseItem = hydratedItems[0];
      if (!baseItem) {
        return null;
      }

      const linkedSlots: ContentLinkedSlot[] = (slotsRes.data ?? []).map((slot) => ({
        id: slot.id,
        platform: toDomainEnum(slot.platform, PUBLICATION_PLATFORMS, 'publication_slots.platform'),
        scheduledAt: toIsoUtc(slot.scheduled_at),
        status: toDomainEnum(slot.status, PUBLICATION_SLOT_STATUSES, 'publication_slots.status'),
        publishedUrl: slot.published_url,
        publishedAt: toIsoUtcNullable(slot.published_at),
      }));

      const sortableShots: Array<ContentLinkedShot & { sortOrder: number }> = [];
      for (const shot of shotsRes.data ?? []) {
        const joinedSession = Array.isArray(shot.shoot_sessions)
          ? shot.shoot_sessions[0]
          : shot.shoot_sessions;
        if (!joinedSession) {
          continue;
        }
        sortableShots.push({
          id: shot.id,
          shootSessionId: shot.shoot_session_id,
          shootSessionTitle: joinedSession.title,
          shootSessionScheduledAt: toIsoUtc(joinedSession.scheduled_at),
          shootSessionStatus: toDomainEnum(
            joinedSession.status,
            SHOOT_SESSION_STATUSES,
            'shoot_sessions.status',
          ),
          description: shot.description,
          shotType: toDomainEnum(shot.shot_type, SHOT_TYPES, 'shot_items.shot_type'),
          status: toDomainEnum(shot.status, SHOT_STATUSES, 'shot_items.status'),
          sortOrder: shot.sort_order,
        });
      }

      sortableShots.sort(
        (a, b) =>
          Date.parse(b.shootSessionScheduledAt) - Date.parse(a.shootSessionScheduledAt) ||
          a.sortOrder - b.sortOrder,
      );

      const linkedShots: ContentLinkedShot[] = sortableShots.map(({ sortOrder: _order, ...rest }) => rest);

      return {
        ...baseItem,
        publicationSlots: linkedSlots,
        linkedShots,
      };
    },

    async create(input: NewContentItemRecord): Promise<ContentItem> {
      const { data: created, error } = await supabase
        .from('content_items')
        .insert({
          id: input.id,
          title: input.title,
          pillar: input.pillar,
          format: input.format,
          status: input.status,
          priority: input.priority,
          target_platforms: input.targetPlatforms,
          hook: input.hook,
          script_notes: input.scriptNotes,
          rush_link: input.rushLink,
          assignee_id: input.assigneeId,
          created_by_id: input.createdById,
          created_at: input.createdAt,
          updated_at: input.updatedAt,
        })
        .select('*')
        .single();

      throwIfPostgrestError(error);
      if (!created) {
        throw new Error('Failed to insert content item record.');
      }

      const [hydrated] = await hydrateContentItems(supabase, [created]);
      if (!hydrated) {
        throw new Error('Failed to hydrate created content item record.');
      }
      return hydrated;
    },

    async update(id: string, patch: ContentItemUpdatePatch): Promise<ContentItem | null> {
      const updatePayload: ContentItemUpdateRow = {};
      if (patch.title !== undefined) updatePayload.title = patch.title;
      if (patch.pillar !== undefined) updatePayload.pillar = patch.pillar;
      if (patch.format !== undefined) updatePayload.format = patch.format;
      if (patch.status !== undefined) updatePayload.status = patch.status;
      if (patch.priority !== undefined) updatePayload.priority = patch.priority;
      if (patch.targetPlatforms !== undefined) updatePayload.target_platforms = patch.targetPlatforms;
      if (patch.hook !== undefined) updatePayload.hook = patch.hook;
      if (patch.scriptNotes !== undefined) updatePayload.script_notes = patch.scriptNotes;
      if (patch.rushLink !== undefined) updatePayload.rush_link = patch.rushLink;
      if (patch.assigneeId !== undefined) updatePayload.assignee_id = patch.assigneeId;
      if (patch.updatedAt !== undefined) updatePayload.updated_at = patch.updatedAt;

      const { data: updated, error } = await supabase
        .from('content_items')
        .update(updatePayload)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!updated) {
        return null;
      }

      const [hydrated] = await hydrateContentItems(supabase, [updated]);
      return hydrated ?? null;
    },

    async deleteById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('content_items')
        .delete()
        .eq('id', id)
        .select('id');

      throwIfPostgrestError(error);
      return (data?.length ?? 0) > 0;
    },
  };
}
