import { randomUUID } from 'node:crypto';
import type { PaginationMeta } from '#shared/types/api';
import type {
  CreateShootGearCheckInput,
  CreateShootSessionInput,
  CreateShotItemInput,
  ShootGearCheck,
  ShootSession,
  ShootSessionDetail,
  ShootSessionListQuery,
  ShotItem,
  UpdateShootGearCheckInput,
  UpdateShootSessionInput,
  UpdateShotItemInput,
} from '#shared/types/rushes';
import type { ContentItemRepository } from '../repositories/content-item.repository';
import type { GearItemRepository } from '../repositories/gear-item.repository';
import type {
  ShootGearCheckUpdatePatch,
  ShootSessionRepository,
  ShootSessionUpdatePatch,
  ShotItemUpdatePatch,
} from '../repositories/shoot-session.repository';
import { notFoundError } from '../utils/api-error';

export interface RushesServiceDeps {
  shootSessionRepository: ShootSessionRepository;
  contentItemRepository: ContentItemRepository;
  gearItemRepository: GearItemRepository;
  now?: () => Date;
}

export interface ListShootSessionsResult {
  items: ShootSession[];
  meta: PaginationMeta;
}

export function createRushesService(deps: RushesServiceDeps) {
  const sessionRepo = deps.shootSessionRepository;
  const contentRepo = deps.contentItemRepository;
  const gearRepo = deps.gearItemRepository;
  const getNow = deps.now ?? (() => new Date());

  async function ensureContentItemExists(contentItemId: string): Promise<void> {
    const exists = await contentRepo.existsById(contentItemId);
    if (!exists) {
      throw notFoundError('Vidéo liée introuvable.');
    }
  }

  async function ensureGearItemExists(gearItemId: string): Promise<void> {
    const gear = await gearRepo.findById(gearItemId);
    if (!gear) {
      throw notFoundError('Équipement lié introuvable.');
    }
  }

  async function ensureSessionExists(sessionId: string): Promise<void> {
    const exists = await sessionRepo.existsById(sessionId);
    if (!exists) {
      throw notFoundError('Séance de tournage introuvable.');
    }
  }

  return {
    async listShootSessions(query: ShootSessionListQuery): Promise<ListShootSessionsResult> {
      const { items, total } = await sessionRepo.list(query);
      return {
        items,
        meta: {
          total,
          page: query.page,
          limit: query.limit,
        },
      };
    },

    async getShootSessionById(id: string): Promise<ShootSessionDetail> {
      const detail = await sessionRepo.findDetailById(id);
      if (!detail) {
        throw notFoundError('Séance de tournage introuvable.');
      }
      return detail;
    },

    async createShootSession(
      input: CreateShootSessionInput,
      currentUserId: string,
    ): Promise<ShootSessionDetail> {
      const shotsInput = input.shots ?? [];
      const gearChecksInput = input.gearChecks ?? [];

      const referencedContentIds = Array.from(
        new Set(
          shotsInput
            .map((shot) => shot.contentItemId)
            .filter((id): id is string => typeof id === 'string'),
        ),
      );

      if (referencedContentIds.length > 0) {
        const existingIds = await contentRepo.findExistingIds(referencedContentIds);
        for (const contentId of referencedContentIds) {
          if (!existingIds.has(contentId)) {
            throw notFoundError('Vidéo liée à un plan introuvable.');
          }
        }
      }

      const referencedGearIds = Array.from(
        new Set(
          gearChecksInput
            .map((check) => check.gearItemId)
            .filter((id): id is string => typeof id === 'string'),
        ),
      );

      if (referencedGearIds.length > 0) {
        await Promise.all(referencedGearIds.map((gearId) => ensureGearItemExists(gearId)));
      }

      const sessionId = randomUUID();
      const nowIso = getNow().toISOString();

      return sessionRepo.createWithChildren(
        {
          id: sessionId,
          title: input.title,
          scheduledAt: input.scheduledAt,
          location: input.location ?? null,
          weatherNotes: input.weatherNotes ?? null,
          status: input.status,
          createdById: currentUserId,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        shotsInput.map((shot, index) => ({
          id: randomUUID(),
          shootSessionId: sessionId,
          contentItemId: shot.contentItemId ?? null,
          description: shot.description,
          shotType: shot.shotType,
          durationSeconds: shot.durationSeconds ?? null,
          status: shot.status,
          storageRef: shot.storageRef ?? null,
          sortOrder: shot.sortOrder ?? index,
          createdAt: nowIso,
          updatedAt: nowIso,
        })),
        gearChecksInput.map((check, index) => ({
          id: randomUUID(),
          shootSessionId: sessionId,
          label: check.label,
          gearItemId: check.gearItemId ?? null,
          isChecked: check.isChecked,
          sortOrder: check.sortOrder ?? index,
          createdAt: nowIso,
          updatedAt: nowIso,
        })),
      );
    },

    async updateShootSession(
      id: string,
      input: UpdateShootSessionInput,
    ): Promise<ShootSessionDetail> {
      const patch: ShootSessionUpdatePatch = {
        updatedAt: getNow().toISOString(),
      };

      if (input.title !== undefined) {
        patch.title = input.title;
      }
      if (input.scheduledAt !== undefined) {
        patch.scheduledAt = input.scheduledAt;
      }
      if (input.location !== undefined) {
        patch.location = input.location;
      }
      if (input.weatherNotes !== undefined) {
        patch.weatherNotes = input.weatherNotes;
      }
      if (input.status !== undefined) {
        patch.status = input.status;
      }

      const updated = await sessionRepo.update(id, patch);
      if (!updated) {
        throw notFoundError('Séance de tournage introuvable.');
      }
      return updated;
    },

    async deleteShootSession(id: string): Promise<void> {
      const deleted = await sessionRepo.deleteById(id);
      if (!deleted) {
        throw notFoundError('Séance de tournage introuvable.');
      }
    },

    async addShotToSession(sessionId: string, input: CreateShotItemInput): Promise<ShotItem> {
      await ensureSessionExists(sessionId);

      if (typeof input.contentItemId === 'string') {
        await ensureContentItemExists(input.contentItemId);
      }

      const nowIso = getNow().toISOString();

      return sessionRepo.createShot({
        id: randomUUID(),
        shootSessionId: sessionId,
        contentItemId: input.contentItemId ?? null,
        description: input.description,
        shotType: input.shotType,
        durationSeconds: input.durationSeconds ?? null,
        status: input.status,
        storageRef: input.storageRef ?? null,
        sortOrder: input.sortOrder,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    },

    async updateShotInSession(
      sessionId: string,
      shotId: string,
      input: UpdateShotItemInput,
    ): Promise<ShotItem> {
      await ensureSessionExists(sessionId);

      if (typeof input.contentItemId === 'string') {
        await ensureContentItemExists(input.contentItemId);
      }

      const patch: ShotItemUpdatePatch = {
        updatedAt: getNow().toISOString(),
      };

      if (input.contentItemId !== undefined) {
        patch.contentItemId = input.contentItemId;
      }
      if (input.description !== undefined) {
        patch.description = input.description;
      }
      if (input.shotType !== undefined) {
        patch.shotType = input.shotType;
      }
      if (input.durationSeconds !== undefined) {
        patch.durationSeconds = input.durationSeconds;
      }
      if (input.status !== undefined) {
        patch.status = input.status;
      }
      if (input.storageRef !== undefined) {
        patch.storageRef = input.storageRef;
      }
      if (input.sortOrder !== undefined) {
        patch.sortOrder = input.sortOrder;
      }

      const updated = await sessionRepo.updateShotInSession(sessionId, shotId, patch);
      if (!updated) {
        throw notFoundError('Plan de tournage introuvable dans cette séance.');
      }
      return updated;
    },

    async deleteShotFromSession(sessionId: string, shotId: string): Promise<void> {
      await ensureSessionExists(sessionId);
      const deleted = await sessionRepo.deleteShotInSession(sessionId, shotId);
      if (!deleted) {
        throw notFoundError('Plan de tournage introuvable dans cette séance.');
      }
    },

    async addGearCheckToSession(
      sessionId: string,
      input: CreateShootGearCheckInput,
    ): Promise<ShootGearCheck> {
      await ensureSessionExists(sessionId);

      if (typeof input.gearItemId === 'string') {
        await ensureGearItemExists(input.gearItemId);
      }

      const nowIso = getNow().toISOString();

      return sessionRepo.createGearCheck({
        id: randomUUID(),
        shootSessionId: sessionId,
        label: input.label,
        gearItemId: input.gearItemId ?? null,
        isChecked: input.isChecked,
        sortOrder: input.sortOrder,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    },

    async updateGearCheckInSession(
      sessionId: string,
      checkId: string,
      input: UpdateShootGearCheckInput,
    ): Promise<ShootGearCheck> {
      await ensureSessionExists(sessionId);

      if (typeof input.gearItemId === 'string') {
        await ensureGearItemExists(input.gearItemId);
      }

      const patch: ShootGearCheckUpdatePatch = {
        updatedAt: getNow().toISOString(),
      };

      if (input.label !== undefined) {
        patch.label = input.label;
      }
      if (input.gearItemId !== undefined) {
        patch.gearItemId = input.gearItemId;
      }
      if (input.isChecked !== undefined) {
        patch.isChecked = input.isChecked;
      }
      if (input.sortOrder !== undefined) {
        patch.sortOrder = input.sortOrder;
      }

      const updated = await sessionRepo.updateGearCheckInSession(sessionId, checkId, patch);
      if (!updated) {
        throw notFoundError('Élément matériel introuvable dans cette séance.');
      }
      return updated;
    },

    async deleteGearCheckFromSession(sessionId: string, checkId: string): Promise<void> {
      await ensureSessionExists(sessionId);
      const deleted = await sessionRepo.deleteGearCheckInSession(sessionId, checkId);
      if (!deleted) {
        throw notFoundError('Élément matériel introuvable dans cette séance.');
      }
    },
  };
}

export type RushesService = ReturnType<typeof createRushesService>;
