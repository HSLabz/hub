import {
  PUBLICATION_PLATFORMS,
  PUBLICATION_SLOT_STATUSES,
  type PlatformGroup,
  type PublicationPlatform,
  type PublicationSlot,
  type PublicationSlotListQuery,
  type PublicationSlotStatus,
} from '#shared/types/calendar';
import type { Database } from '#shared/types/database';
import { CONTENT_STATUSES, type ContentStatus } from '#shared/types/editorial';
import type { AppSupabaseClient } from '../utils/supabase';
import {
  fetchContentSummariesMap,
  throwIfPostgrestError,
  toDomainEnum,
  toIsoUtc,
  toIsoUtcNullable,
} from './shared';

type PublicationSlotRow = Database['public']['Tables']['publication_slots']['Row'];
type PublicationSlotUpdateRow = Database['public']['Tables']['publication_slots']['Update'];

export interface NewPublicationSlotRecord {
  id: string;
  contentItemId: string;
  platform: PublicationPlatform;
  scheduledAt: string;
  status: PublicationSlotStatus;
  caption: string | null;
  publishedUrl: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PublicationSlotUpdatePatch = Partial<
  Omit<NewPublicationSlotRecord, 'id' | 'createdAt'>
>;

export interface PublishedWeekCounts {
  total: number;
  byGroup: Record<PlatformGroup, number>;
}

export interface NextPlannedSlotWithContent {
  id: string;
  contentItemId: string;
  contentTitle: string;
  contentStatus: ContentStatus;
  hook: string | null;
  scriptNotes: string | null;
  platform: PublicationPlatform;
  scheduledAt: string;
  caption: string | null;
}

export interface PublicationSlotRepository {
  list(query: PublicationSlotListQuery): Promise<{ items: PublicationSlot[]; total: number }>;
  listUpcomingPlanned(fromIso: string, toIso: string, limit: number): Promise<PublicationSlot[]>;
  findNextPlannedWithContent(
    fromIso: string,
    enabledPlatformGroups?: ReadonlyArray<PlatformGroup>,
  ): Promise<NextPlannedSlotWithContent | null>;
  countPublishedInRange(
    fromIso: string,
    toIso: string,
    enabledPlatformGroups?: ReadonlyArray<PlatformGroup>,
  ): Promise<number>;
  countPublishedInRangeByPlatformGroup(
    fromIso: string,
    toIso: string,
  ): Promise<PublishedWeekCounts>;
  findById(id: string): Promise<PublicationSlot | null>;
  create(input: NewPublicationSlotRecord): Promise<PublicationSlot>;
  update(id: string, patch: PublicationSlotUpdatePatch): Promise<PublicationSlot | null>;
  deleteById(id: string): Promise<boolean>;
}

const PLATFORM_GROUP_MAP: Record<PlatformGroup, PublicationPlatform[]> = {
  INSTAGRAM: ['INSTAGRAM_REEL', 'INSTAGRAM_POST'],
  TIKTOK: ['TIKTOK'],
  YOUTUBE: ['YOUTUBE_SHORT', 'YOUTUBE_LONG'],
};

function expandPlatformGroups(
  platformGroups: ReadonlyArray<PlatformGroup>,
): PublicationPlatform[] {
  const platforms: PublicationPlatform[] = [];
  for (const group of platformGroups) {
    platforms.push(...PLATFORM_GROUP_MAP[group]);
  }
  return platforms;
}

async function hydratePublicationSlots(
  supabase: AppSupabaseClient,
  rows: PublicationSlotRow[],
): Promise<PublicationSlot[]> {
  if (rows.length === 0) {
    return [];
  }

  const contentMap = await fetchContentSummariesMap(
    supabase,
    rows.map((row) => row.content_item_id),
  );

  return rows.map((row) => {
    const contentItem = contentMap.get(row.content_item_id);
    if (!contentItem) {
      throw new Error(
        `Missing linked content item ${row.content_item_id} for publication slot ${row.id}.`,
      );
    }

    return {
      id: row.id,
      contentItemId: row.content_item_id,
      contentItem,
      platform: toDomainEnum(row.platform, PUBLICATION_PLATFORMS, 'publication_slots.platform'),
      scheduledAt: toIsoUtc(row.scheduled_at),
      status: toDomainEnum(row.status, PUBLICATION_SLOT_STATUSES, 'publication_slots.status'),
      caption: row.caption,
      publishedUrl: row.published_url,
      publishedAt: toIsoUtcNullable(row.published_at),
      createdAt: toIsoUtc(row.created_at),
      updatedAt: toIsoUtc(row.updated_at),
    };
  });
}

export function createPublicationSlotRepository(
  supabase: AppSupabaseClient,
): PublicationSlotRepository {
  return {
    async list(
      query: PublicationSlotListQuery,
    ): Promise<{ items: PublicationSlot[]; total: number }> {
      const offset = (query.page - 1) * query.limit;

      let builder = supabase.from('publication_slots').select('*', { count: 'exact' });

      if (query.from) {
        builder = builder.gte('scheduled_at', query.from);
      }
      if (query.to) {
        builder = builder.lte('scheduled_at', query.to);
      }
      if (query.platform) {
        builder = builder.eq('platform', query.platform);
      }
      if (query.platformGroup) {
        builder = builder.in('platform', PLATFORM_GROUP_MAP[query.platformGroup]);
      }
      if (query.status) {
        builder = builder.eq('status', query.status);
      }
      if (query.contentItemId) {
        builder = builder.eq('content_item_id', query.contentItemId);
      }

      const { data, count, error } = await builder
        .order('scheduled_at', { ascending: true })
        .order('created_at', { ascending: true })
        .range(offset, offset + query.limit - 1);

      throwIfPostgrestError(error);

      const items = await hydratePublicationSlots(supabase, data ?? []);
      return {
        items,
        total: count ?? 0,
      };
    },

    async listUpcomingPlanned(
      fromIso: string,
      toIso: string,
      limit: number,
    ): Promise<PublicationSlot[]> {
      const { data, error } = await supabase
        .from('publication_slots')
        .select('*')
        .eq('status', 'PLANNED')
        .gte('scheduled_at', fromIso)
        .lte('scheduled_at', toIso)
        .order('scheduled_at', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(limit);

      throwIfPostgrestError(error);
      return hydratePublicationSlots(supabase, data ?? []);
    },

    async findNextPlannedWithContent(
      fromIso: string,
      enabledPlatformGroups?: ReadonlyArray<PlatformGroup>,
    ): Promise<NextPlannedSlotWithContent | null> {
      const allowedPlatforms = enabledPlatformGroups
        ? expandPlatformGroups(enabledPlatformGroups)
        : undefined;
      if (allowedPlatforms && allowedPlatforms.length === 0) {
        return null;
      }

      let builder = supabase
        .from('publication_slots')
        .select(
          'id, content_item_id, platform, scheduled_at, caption, content_items!inner(title, status, hook, script_notes)',
        )
        .eq('status', 'PLANNED')
        .gte('scheduled_at', fromIso);

      if (allowedPlatforms) {
        builder = builder.in('platform', allowedPlatforms);
      }

      const { data, error } = await builder
        .order('scheduled_at', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(1)
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!data) {
        return null;
      }

      const joinedContent = Array.isArray(data.content_items)
        ? data.content_items[0]
        : data.content_items;

      if (!joinedContent) {
        return null;
      }

      return {
        id: data.id,
        contentItemId: data.content_item_id,
        contentTitle: joinedContent.title,
        contentStatus: toDomainEnum(
          joinedContent.status,
          CONTENT_STATUSES,
          'content_items.status',
        ),
        hook: joinedContent.hook,
        scriptNotes: joinedContent.script_notes,
        platform: toDomainEnum(data.platform, PUBLICATION_PLATFORMS, 'publication_slots.platform'),
        scheduledAt: toIsoUtc(data.scheduled_at),
        caption: data.caption,
      };
    },

    async countPublishedInRange(
      fromIso: string,
      toIso: string,
      enabledPlatformGroups?: ReadonlyArray<PlatformGroup>,
    ): Promise<number> {
      const allowedPlatforms = enabledPlatformGroups
        ? expandPlatformGroups(enabledPlatformGroups)
        : undefined;
      if (allowedPlatforms && allowedPlatforms.length === 0) {
        return 0;
      }

      let builder = supabase
        .from('publication_slots')
        .select('published_at, scheduled_at')
        .eq('status', 'PUBLISHED');

      if (allowedPlatforms) {
        builder = builder.in('platform', allowedPlatforms);
      }

      const { data, error } = await builder;
      throwIfPostgrestError(error);

      const fromMs = Date.parse(fromIso);
      const toMs = Date.parse(toIso);

      let total = 0;
      for (const row of data ?? []) {
        const effectiveMs = Date.parse(row.published_at ?? row.scheduled_at);
        if (effectiveMs >= fromMs && effectiveMs <= toMs) {
          total += 1;
        }
      }
      return total;
    },

    async countPublishedInRangeByPlatformGroup(
      fromIso: string,
      toIso: string,
    ): Promise<PublishedWeekCounts> {
      const { data, error } = await supabase
        .from('publication_slots')
        .select('platform, published_at, scheduled_at')
        .eq('status', 'PUBLISHED');

      throwIfPostgrestError(error);

      const fromMs = Date.parse(fromIso);
      const toMs = Date.parse(toIso);

      const byGroup: Record<PlatformGroup, number> = {
        INSTAGRAM: 0,
        TIKTOK: 0,
        YOUTUBE: 0,
      };
      let total = 0;

      for (const row of data ?? []) {
        const effectiveMs = Date.parse(row.published_at ?? row.scheduled_at);
        if (effectiveMs < fromMs || effectiveMs > toMs) {
          continue;
        }

        total += 1;
        if (row.platform === 'INSTAGRAM_REEL' || row.platform === 'INSTAGRAM_POST') {
          byGroup.INSTAGRAM += 1;
        } else if (row.platform === 'TIKTOK') {
          byGroup.TIKTOK += 1;
        } else if (row.platform === 'YOUTUBE_SHORT' || row.platform === 'YOUTUBE_LONG') {
          byGroup.YOUTUBE += 1;
        }
      }

      return { total, byGroup };
    },

    async findById(id: string): Promise<PublicationSlot | null> {
      const { data, error } = await supabase
        .from('publication_slots')
        .select('*')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!data) {
        return null;
      }

      const [hydrated] = await hydratePublicationSlots(supabase, [data]);
      return hydrated ?? null;
    },

    async create(input: NewPublicationSlotRecord): Promise<PublicationSlot> {
      const { data: created, error } = await supabase
        .from('publication_slots')
        .insert({
          id: input.id,
          content_item_id: input.contentItemId,
          platform: input.platform,
          scheduled_at: input.scheduledAt,
          status: input.status,
          caption: input.caption,
          published_url: input.publishedUrl,
          published_at: input.publishedAt,
          created_at: input.createdAt,
          updated_at: input.updatedAt,
        })
        .select('*')
        .single();

      throwIfPostgrestError(error);
      if (!created) {
        throw new Error('Failed to insert publication slot record.');
      }

      const [hydrated] = await hydratePublicationSlots(supabase, [created]);
      if (!hydrated) {
        throw new Error('Failed to hydrate created publication slot record.');
      }
      return hydrated;
    },

    async update(
      id: string,
      patch: PublicationSlotUpdatePatch,
    ): Promise<PublicationSlot | null> {
      const updatePayload: PublicationSlotUpdateRow = {};
      if (patch.contentItemId !== undefined) updatePayload.content_item_id = patch.contentItemId;
      if (patch.platform !== undefined) updatePayload.platform = patch.platform;
      if (patch.scheduledAt !== undefined) updatePayload.scheduled_at = patch.scheduledAt;
      if (patch.status !== undefined) updatePayload.status = patch.status;
      if (patch.caption !== undefined) updatePayload.caption = patch.caption;
      if (patch.publishedUrl !== undefined) updatePayload.published_url = patch.publishedUrl;
      if (patch.publishedAt !== undefined) updatePayload.published_at = patch.publishedAt;
      if (patch.updatedAt !== undefined) updatePayload.updated_at = patch.updatedAt;

      const { data: updated, error } = await supabase
        .from('publication_slots')
        .update(updatePayload)
        .eq('id', id)
        .select('*')
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!updated) {
        return null;
      }

      const [hydrated] = await hydratePublicationSlots(supabase, [updated]);
      return hydrated ?? null;
    },

    async deleteById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('publication_slots')
        .delete()
        .eq('id', id)
        .select('id');

      throwIfPostgrestError(error);
      return (data?.length ?? 0) > 0;
    },
  };
}
