import { randomUUID } from 'node:crypto';
import type { PaginationMeta } from '#shared/types/api';
import type {
  CreatePublicationSlotInput,
  PublicationSlot,
  PublicationSlotListQuery,
  UpdatePublicationSlotInput,
} from '#shared/types/calendar';
import type { ContentItemRepository } from '../repositories/content-item.repository';
import type {
  PublicationSlotRepository,
  PublicationSlotUpdatePatch,
} from '../repositories/publication-slot.repository';
import { notFoundError } from '../utils/api-error';

export interface CalendarServiceDeps {
  publicationSlotRepository: PublicationSlotRepository;
  contentItemRepository: ContentItemRepository;
  now?: () => Date;
}

export interface ListPublicationSlotsResult {
  items: PublicationSlot[];
  meta: PaginationMeta;
}

export function createCalendarService(deps: CalendarServiceDeps) {
  const slotRepo = deps.publicationSlotRepository;
  const contentRepo = deps.contentItemRepository;
  const getNow = deps.now ?? (() => new Date());

  return {
    async listPublicationSlots(
      query: PublicationSlotListQuery,
    ): Promise<ListPublicationSlotsResult> {
      const { items, total } = await slotRepo.list(query);
      return {
        items,
        meta: {
          total,
          page: query.page,
          limit: query.limit,
        },
      };
    },

    async createPublicationSlot(input: CreatePublicationSlotInput): Promise<PublicationSlot> {
      const contentExists = await contentRepo.existsById(input.contentItemId);
      if (!contentExists) {
        throw notFoundError('Vidéo liée introuvable.');
      }

      const nowIso = getNow().toISOString();
      const publishedAt =
        input.status === 'PUBLISHED' ? (input.publishedAt ?? nowIso) : (input.publishedAt ?? null);

      return slotRepo.create({
        id: randomUUID(),
        contentItemId: input.contentItemId,
        platform: input.platform,
        scheduledAt: input.scheduledAt,
        status: input.status,
        caption: input.caption ?? null,
        publishedUrl: input.publishedUrl ?? null,
        publishedAt,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    },

    async updatePublicationSlot(
      id: string,
      input: UpdatePublicationSlotInput,
    ): Promise<PublicationSlot> {
      const existing = await slotRepo.findById(id);
      if (!existing) {
        throw notFoundError('Créneau de publication introuvable.');
      }

      if (input.contentItemId !== undefined) {
        const contentExists = await contentRepo.existsById(input.contentItemId);
        if (!contentExists) {
          throw notFoundError('Vidéo liée introuvable.');
        }
      }

      const nowIso = getNow().toISOString();
      let nextPublishedAt: string | null | undefined = input.publishedAt;

      if (input.status === 'PUBLISHED') {
        if (
          (input.publishedAt === undefined || input.publishedAt === null) &&
          !existing.publishedAt
        ) {
          nextPublishedAt = nowIso;
        }
      } else if (input.status === 'PLANNED' || input.status === 'SKIPPED') {
        if (input.publishedAt === undefined) {
          nextPublishedAt = null;
        }
      }

      const patch: PublicationSlotUpdatePatch = {
        updatedAt: nowIso,
      };

      if (input.contentItemId !== undefined) {
        patch.contentItemId = input.contentItemId;
      }
      if (input.platform !== undefined) {
        patch.platform = input.platform;
      }
      if (input.scheduledAt !== undefined) {
        patch.scheduledAt = input.scheduledAt;
      }
      if (input.status !== undefined) {
        patch.status = input.status;
      }
      if (input.caption !== undefined) {
        patch.caption = input.caption;
      }
      if (input.publishedUrl !== undefined) {
        patch.publishedUrl = input.publishedUrl;
      }
      if (nextPublishedAt !== undefined) {
        patch.publishedAt = nextPublishedAt;
      }

      const updated = await slotRepo.update(id, patch);
      if (!updated) {
        throw notFoundError('Créneau de publication introuvable.');
      }
      return updated;
    },

    async deletePublicationSlot(id: string): Promise<void> {
      const deleted = await slotRepo.deleteById(id);
      if (!deleted) {
        throw notFoundError('Créneau de publication introuvable.');
      }
    },
  };
}

export type CalendarService = ReturnType<typeof createCalendarService>;
