import { randomUUID } from 'node:crypto';
import type { PaginationMeta } from '#shared/types/api';
import type {
  ContentItem,
  ContentItemDetail,
  ContentItemListQuery,
  CreateContentItemInput,
  UpdateContentItemInput,
} from '#shared/types/editorial';
import type {
  ContentItemRepository,
  ContentItemUpdatePatch,
} from '../repositories/content-item.repository';
import type { UserRepository } from '../repositories/user.repository';
import { notFoundError } from '../utils/api-error';

export interface EditorialServiceDeps {
  contentItemRepository: ContentItemRepository;
  userRepository: UserRepository;
  now?: () => Date;
}

export interface ListContentItemsResult {
  items: ContentItem[];
  meta: PaginationMeta;
}

export function createEditorialService(deps: EditorialServiceDeps) {
  const contentRepo = deps.contentItemRepository;
  const usersRepo = deps.userRepository;
  const getNow = deps.now ?? (() => new Date());

  return {
    async listContentItems(query: ContentItemListQuery): Promise<ListContentItemsResult> {
      const { items, total } = await contentRepo.list(query);
      return {
        items,
        meta: {
          total,
          page: query.page,
          limit: query.limit,
        },
      };
    },

    async getContentItemById(id: string): Promise<ContentItemDetail> {
      const detail = await contentRepo.findDetailById(id);
      if (!detail) {
        throw notFoundError('Vidéo introuvable.');
      }
      return detail;
    },

    async createContentItem(
      input: CreateContentItemInput,
      currentUserId: string,
    ): Promise<ContentItem> {
      if (typeof input.assigneeId === 'string') {
        const assignee = await usersRepo.findById(input.assigneeId);
        if (!assignee) {
          throw notFoundError('Utilisateur assigné introuvable.');
        }
      }

      const nowIso = getNow().toISOString();

      return contentRepo.create({
        id: randomUUID(),
        title: input.title,
        pillar: input.pillar,
        format: input.format,
        status: input.status,
        priority: input.priority,
        targetPlatforms: input.targetPlatforms,
        hook: input.hook ?? null,
        scriptNotes: input.scriptNotes ?? null,
        rushLink: input.rushLink ?? null,
        assigneeId: input.assigneeId ?? null,
        createdById: currentUserId,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    },

    async updateContentItem(id: string, input: UpdateContentItemInput): Promise<ContentItem> {
      const existing = await contentRepo.findById(id);
      if (!existing) {
        throw notFoundError('Vidéo introuvable.');
      }

      if (typeof input.assigneeId === 'string') {
        const assignee = await usersRepo.findById(input.assigneeId);
        if (!assignee) {
          throw notFoundError('Utilisateur assigné introuvable.');
        }
      }

      const patch: ContentItemUpdatePatch = {
        updatedAt: getNow().toISOString(),
      };

      if (input.title !== undefined) {
        patch.title = input.title;
      }
      if (input.pillar !== undefined) {
        patch.pillar = input.pillar;
      }
      if (input.format !== undefined) {
        patch.format = input.format;
      }
      if (input.status !== undefined) {
        patch.status = input.status;
      }
      if (input.priority !== undefined) {
        patch.priority = input.priority;
      }
      if (input.targetPlatforms !== undefined) {
        patch.targetPlatforms = input.targetPlatforms;
      }
      if (input.hook !== undefined) {
        patch.hook = input.hook;
      }
      if (input.scriptNotes !== undefined) {
        patch.scriptNotes = input.scriptNotes;
      }
      if (input.rushLink !== undefined) {
        patch.rushLink = input.rushLink;
      }
      if (input.assigneeId !== undefined) {
        patch.assigneeId = input.assigneeId;
      }

      const updated = await contentRepo.update(id, patch);
      if (!updated) {
        throw notFoundError('Vidéo introuvable.');
      }
      return updated;
    },

    async deleteContentItem(id: string): Promise<void> {
      const deleted = await contentRepo.deleteById(id);
      if (!deleted) {
        throw notFoundError('Vidéo introuvable.');
      }
    },
  };
}

export type EditorialService = ReturnType<typeof createEditorialService>;
