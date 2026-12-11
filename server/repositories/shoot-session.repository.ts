import type { Database } from '#shared/types/database';
import {
  SHOOT_SESSION_STATUSES,
  SHOT_STATUSES,
  SHOT_TYPES,
  type GearCheckCounts,
  type ShootGearCheck,
  type ShootSession,
  type ShootSessionDetail,
  type ShootSessionListQuery,
  type ShootSessionStatus,
  type ShotCounts,
  type ShotItem,
  type ShotStatus,
  type ShotType,
} from '#shared/types/rushes';
import type { AppSupabaseClient } from '../utils/supabase';
import {
  fetchContentSummariesMap,
  throwIfPostgrestError,
  toDomainEnum,
  toIsoUtc,
} from './shared';

type ShootSessionRow = Database['public']['Tables']['shoot_sessions']['Row'];
type ShootSessionUpdateRow = Database['public']['Tables']['shoot_sessions']['Update'];
type ShotItemRow = Database['public']['Tables']['shot_items']['Row'];
type ShotItemUpdateRow = Database['public']['Tables']['shot_items']['Update'];
type ShootGearCheckRow = Database['public']['Tables']['shoot_gear_checks']['Row'];
type ShootGearCheckUpdateRow = Database['public']['Tables']['shoot_gear_checks']['Update'];

export interface NewShootSessionRecord {
  id: string;
  title: string;
  scheduledAt: string;
  location: string | null;
  weatherNotes: string | null;
  status: ShootSessionStatus;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewShotItemRecord {
  id: string;
  shootSessionId: string;
  contentItemId: string | null;
  description: string;
  shotType: ShotType;
  durationSeconds: number | null;
  status: ShotStatus;
  storageRef: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface NewShootGearCheckRecord {
  id: string;
  shootSessionId: string;
  label: string;
  gearItemId: string | null;
  isChecked: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type ShootSessionUpdatePatch = Partial<
  Omit<NewShootSessionRecord, 'id' | 'createdById' | 'createdAt'>
>;

export type ShotItemUpdatePatch = Partial<
  Omit<NewShotItemRecord, 'id' | 'shootSessionId' | 'createdAt'>
>;

export type ShootGearCheckUpdatePatch = Partial<
  Omit<NewShootGearCheckRecord, 'id' | 'shootSessionId' | 'createdAt'>
>;

export interface ShootSessionRepository {
  existsById(id: string): Promise<boolean>;
  list(query: ShootSessionListQuery): Promise<{ items: ShootSession[]; total: number }>;
  findNextPlanned(fromIso: string): Promise<ShootSession | null>;
  countPlanned(): Promise<number>;
  findDetailById(id: string): Promise<ShootSessionDetail | null>;
  createWithChildren(
    sessionInput: NewShootSessionRecord,
    shotsInput: NewShotItemRecord[],
    gearChecksInput: NewShootGearCheckRecord[],
  ): Promise<ShootSessionDetail>;
  update(id: string, patch: ShootSessionUpdatePatch): Promise<ShootSessionDetail | null>;
  deleteById(id: string): Promise<boolean>;
  createShot(
    input: Omit<NewShotItemRecord, 'sortOrder'> & { sortOrder?: number },
  ): Promise<ShotItem>;
  updateShotInSession(
    shootSessionId: string,
    shotId: string,
    patch: ShotItemUpdatePatch,
  ): Promise<ShotItem | null>;
  deleteShotInSession(shootSessionId: string, shotId: string): Promise<boolean>;
  createGearCheck(
    input: Omit<NewShootGearCheckRecord, 'sortOrder'> & { sortOrder?: number },
  ): Promise<ShootGearCheck>;
  updateGearCheckInSession(
    shootSessionId: string,
    checkId: string,
    patch: ShootGearCheckUpdatePatch,
  ): Promise<ShootGearCheck | null>;
  deleteGearCheckInSession(shootSessionId: string, checkId: string): Promise<boolean>;
}

function emptyShotCounts(): ShotCounts {
  return { total: 0, todo: 0, shot: 0, retake: 0 };
}

function emptyGearCheckCounts(): GearCheckCounts {
  return { total: 0, checked: 0 };
}

function toGearCheckDto(row: ShootGearCheckRow): ShootGearCheck {
  return {
    id: row.id,
    shootSessionId: row.shoot_session_id,
    label: row.label,
    gearItemId: row.gear_item_id,
    isChecked: Boolean(row.is_checked),
    sortOrder: row.sort_order,
    createdAt: toIsoUtc(row.created_at),
    updatedAt: toIsoUtc(row.updated_at),
  };
}

async function hydrateShotItems(
  supabase: AppSupabaseClient,
  rows: ShotItemRow[],
): Promise<ShotItem[]> {
  if (rows.length === 0) {
    return [];
  }

  const contentMap = await fetchContentSummariesMap(
    supabase,
    rows.map((row) => row.content_item_id),
  );

  return rows.map((row) => ({
    id: row.id,
    shootSessionId: row.shoot_session_id,
    contentItemId: row.content_item_id,
    contentItem: row.content_item_id ? (contentMap.get(row.content_item_id) ?? null) : null,
    description: row.description,
    shotType: toDomainEnum(row.shot_type, SHOT_TYPES, 'shot_items.shot_type'),
    durationSeconds: row.duration_seconds,
    status: toDomainEnum(row.status, SHOT_STATUSES, 'shot_items.status'),
    storageRef: row.storage_ref,
    sortOrder: row.sort_order,
    createdAt: toIsoUtc(row.created_at),
    updatedAt: toIsoUtc(row.updated_at),
  }));
}

function computeShotCountsFromRows(shots: ReadonlyArray<Pick<ShotItemRow, 'status'>>): ShotCounts {
  const counts = emptyShotCounts();
  for (const shot of shots) {
    counts.total += 1;
    if (shot.status === 'TODO') {
      counts.todo += 1;
    } else if (shot.status === 'SHOT') {
      counts.shot += 1;
    } else if (shot.status === 'RETAKE') {
      counts.retake += 1;
    }
  }
  return counts;
}

function computeGearCheckCountsFromRows(
  checks: ReadonlyArray<Pick<ShootGearCheckRow, 'is_checked'>>,
): GearCheckCounts {
  const counts = emptyGearCheckCounts();
  for (const check of checks) {
    counts.total += 1;
    if (check.is_checked) {
      counts.checked += 1;
    }
  }
  return counts;
}

async function hydrateShootSessions(
  supabase: AppSupabaseClient,
  rows: ShootSessionRow[],
): Promise<ShootSession[]> {
  if (rows.length === 0) {
    return [];
  }

  const sessionIds = rows.map((row) => row.id);

  const [shotsRes, gearRes] = await Promise.all([
    supabase
      .from('shot_items')
      .select('shoot_session_id, status')
      .in('shoot_session_id', sessionIds),
    supabase
      .from('shoot_gear_checks')
      .select('shoot_session_id, is_checked')
      .in('shoot_session_id', sessionIds),
  ]);

  throwIfPostgrestError(shotsRes.error);
  throwIfPostgrestError(gearRes.error);

  const shotCountsMap = new Map<string, ShotCounts>();
  for (const shot of shotsRes.data ?? []) {
    const current = shotCountsMap.get(shot.shoot_session_id) ?? emptyShotCounts();
    current.total += 1;
    if (shot.status === 'TODO') {
      current.todo += 1;
    } else if (shot.status === 'SHOT') {
      current.shot += 1;
    } else if (shot.status === 'RETAKE') {
      current.retake += 1;
    }
    shotCountsMap.set(shot.shoot_session_id, current);
  }

  const gearCountsMap = new Map<string, GearCheckCounts>();
  for (const check of gearRes.data ?? []) {
    const current = gearCountsMap.get(check.shoot_session_id) ?? emptyGearCheckCounts();
    current.total += 1;
    if (check.is_checked) {
      current.checked += 1;
    }
    gearCountsMap.set(check.shoot_session_id, current);
  }

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    scheduledAt: toIsoUtc(row.scheduled_at),
    location: row.location,
    weatherNotes: row.weather_notes,
    status: toDomainEnum(row.status, SHOOT_SESSION_STATUSES, 'shoot_sessions.status'),
    createdById: row.created_by_id,
    shotCounts: shotCountsMap.get(row.id) ?? emptyShotCounts(),
    gearCheckCounts: gearCountsMap.get(row.id) ?? emptyGearCheckCounts(),
    createdAt: toIsoUtc(row.created_at),
    updatedAt: toIsoUtc(row.updated_at),
  }));
}

async function fetchDetailWithClient(
  supabase: AppSupabaseClient,
  id: string,
): Promise<ShootSessionDetail | null> {
  const { data: sessionRow, error: sessionError } = await supabase
    .from('shoot_sessions')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  throwIfPostgrestError(sessionError);
  if (!sessionRow) {
    return null;
  }

  const [shotsRes, gearRes] = await Promise.all([
    supabase
      .from('shot_items')
      .select('*')
      .eq('shoot_session_id', id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('shoot_gear_checks')
      .select('*')
      .eq('shoot_session_id', id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  throwIfPostgrestError(shotsRes.error);
  throwIfPostgrestError(gearRes.error);

  const shotRows = shotsRes.data ?? [];
  const gearCheckRows = gearRes.data ?? [];

  const shots = await hydrateShotItems(supabase, shotRows);
  const gearChecks = gearCheckRows.map(toGearCheckDto);

  return {
    id: sessionRow.id,
    title: sessionRow.title,
    scheduledAt: toIsoUtc(sessionRow.scheduled_at),
    location: sessionRow.location,
    weatherNotes: sessionRow.weather_notes,
    status: toDomainEnum(sessionRow.status, SHOOT_SESSION_STATUSES, 'shoot_sessions.status'),
    createdById: sessionRow.created_by_id,
    shotCounts: computeShotCountsFromRows(shotRows),
    gearCheckCounts: computeGearCheckCountsFromRows(gearCheckRows),
    createdAt: toIsoUtc(sessionRow.created_at),
    updatedAt: toIsoUtc(sessionRow.updated_at),
    shots,
    gearChecks,
  };
}

export function createShootSessionRepository(
  supabase: AppSupabaseClient,
): ShootSessionRepository {
  return {
    async existsById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('shoot_sessions')
        .select('id')
        .eq('id', id)
        .maybeSingle();

      throwIfPostgrestError(error);
      return Boolean(data);
    },

    async list(query: ShootSessionListQuery): Promise<{ items: ShootSession[]; total: number }> {
      const offset = (query.page - 1) * query.limit;

      let builder = supabase.from('shoot_sessions').select('*', { count: 'exact' });
      if (query.status) {
        builder = builder.eq('status', query.status);
      }

      const { data, count, error } = await builder
        .order('scheduled_at', { ascending: false })
        .order('created_at', { ascending: false })
        .range(offset, offset + query.limit - 1);

      throwIfPostgrestError(error);

      const items = await hydrateShootSessions(supabase, data ?? []);
      return {
        items,
        total: count ?? 0,
      };
    },

    async findNextPlanned(fromIso: string): Promise<ShootSession | null> {
      const { data, error } = await supabase
        .from('shoot_sessions')
        .select('*')
        .eq('status', 'PLANNED')
        .gte('scheduled_at', fromIso)
        .order('scheduled_at', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(1);

      throwIfPostgrestError(error);

      const rows = data ?? [];
      if (rows.length === 0) {
        return null;
      }

      const [hydrated] = await hydrateShootSessions(supabase, rows);
      return hydrated ?? null;
    },

    async countPlanned(): Promise<number> {
      const { count, error } = await supabase
        .from('shoot_sessions')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'PLANNED');

      throwIfPostgrestError(error);
      return count ?? 0;
    },

    async findDetailById(id: string): Promise<ShootSessionDetail | null> {
      return fetchDetailWithClient(supabase, id);
    },

    async createWithChildren(
      sessionInput: NewShootSessionRecord,
      shotsInput: NewShotItemRecord[],
      gearChecksInput: NewShootGearCheckRecord[],
    ): Promise<ShootSessionDetail> {
      const { data: createdSessionId, error } = await supabase.rpc(
        'create_shoot_session_with_children',
        {
          p_session: {
            id: sessionInput.id,
            title: sessionInput.title,
            scheduled_at: sessionInput.scheduledAt,
            location: sessionInput.location,
            weather_notes: sessionInput.weatherNotes,
            status: sessionInput.status,
            created_by_id: sessionInput.createdById,
            created_at: sessionInput.createdAt,
            updated_at: sessionInput.updatedAt,
          },
          p_shots: shotsInput.map((shot) => ({
            id: shot.id,
            content_item_id: shot.contentItemId,
            description: shot.description,
            shot_type: shot.shotType,
            duration_seconds: shot.durationSeconds,
            status: shot.status,
            storage_ref: shot.storageRef,
            sort_order: shot.sortOrder,
            created_at: shot.createdAt,
            updated_at: shot.updatedAt,
          })),
          p_gear_checks: gearChecksInput.map((check) => ({
            id: check.id,
            label: check.label,
            gear_item_id: check.gearItemId,
            is_checked: check.isChecked,
            sort_order: check.sortOrder,
            created_at: check.createdAt,
            updated_at: check.updatedAt,
          })),
        },
      );

      throwIfPostgrestError(error);

      const sessionId = createdSessionId ?? sessionInput.id;
      const detail = await fetchDetailWithClient(supabase, sessionId);
      if (!detail) {
        throw new Error('Failed to load created shoot session detail.');
      }
      return detail;
    },

    async update(id: string, patch: ShootSessionUpdatePatch): Promise<ShootSessionDetail | null> {
      const updatePayload: ShootSessionUpdateRow = {};
      if (patch.title !== undefined) updatePayload.title = patch.title;
      if (patch.scheduledAt !== undefined) updatePayload.scheduled_at = patch.scheduledAt;
      if (patch.location !== undefined) updatePayload.location = patch.location;
      if (patch.weatherNotes !== undefined) updatePayload.weather_notes = patch.weatherNotes;
      if (patch.status !== undefined) updatePayload.status = patch.status;
      if (patch.updatedAt !== undefined) updatePayload.updated_at = patch.updatedAt;

      const { data: updated, error } = await supabase
        .from('shoot_sessions')
        .update(updatePayload)
        .eq('id', id)
        .select('id')
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!updated) {
        return null;
      }

      return fetchDetailWithClient(supabase, id);
    },

    async deleteById(id: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('shoot_sessions')
        .delete()
        .eq('id', id)
        .select('id');

      throwIfPostgrestError(error);
      return (data?.length ?? 0) > 0;
    },

    async createShot(
      input: Omit<NewShotItemRecord, 'sortOrder'> & { sortOrder?: number },
    ): Promise<ShotItem> {
      const { data: created, error } = await supabase.rpc('create_shot_item', {
        p_shot: {
          id: input.id,
          shoot_session_id: input.shootSessionId,
          content_item_id: input.contentItemId,
          description: input.description,
          shot_type: input.shotType,
          duration_seconds: input.durationSeconds,
          status: input.status,
          storage_ref: input.storageRef,
          sort_order: input.sortOrder ?? null,
          created_at: input.createdAt,
          updated_at: input.updatedAt,
        },
      });

      throwIfPostgrestError(error);
      if (!created) {
        throw new Error('Failed to insert shot item record.');
      }

      const [hydrated] = await hydrateShotItems(supabase, [created]);
      if (!hydrated) {
        throw new Error('Failed to hydrate created shot item record.');
      }
      return hydrated;
    },

    async updateShotInSession(
      shootSessionId: string,
      shotId: string,
      patch: ShotItemUpdatePatch,
    ): Promise<ShotItem | null> {
      const updatePayload: ShotItemUpdateRow = {};
      if (patch.contentItemId !== undefined) updatePayload.content_item_id = patch.contentItemId;
      if (patch.description !== undefined) updatePayload.description = patch.description;
      if (patch.shotType !== undefined) updatePayload.shot_type = patch.shotType;
      if (patch.durationSeconds !== undefined) {
        updatePayload.duration_seconds = patch.durationSeconds;
      }
      if (patch.status !== undefined) updatePayload.status = patch.status;
      if (patch.storageRef !== undefined) updatePayload.storage_ref = patch.storageRef;
      if (patch.sortOrder !== undefined) updatePayload.sort_order = patch.sortOrder;
      if (patch.updatedAt !== undefined) updatePayload.updated_at = patch.updatedAt;

      const { data: updated, error } = await supabase
        .from('shot_items')
        .update(updatePayload)
        .eq('id', shotId)
        .eq('shoot_session_id', shootSessionId)
        .select('*')
        .maybeSingle();

      throwIfPostgrestError(error);
      if (!updated) {
        return null;
      }

      const [hydrated] = await hydrateShotItems(supabase, [updated]);
      return hydrated ?? null;
    },

    async deleteShotInSession(shootSessionId: string, shotId: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('shot_items')
        .delete()
        .eq('id', shotId)
        .eq('shoot_session_id', shootSessionId)
        .select('id');

      throwIfPostgrestError(error);
      return (data?.length ?? 0) > 0;
    },

    async createGearCheck(
      input: Omit<NewShootGearCheckRecord, 'sortOrder'> & { sortOrder?: number },
    ): Promise<ShootGearCheck> {
      const { data: created, error } = await supabase.rpc('create_shoot_gear_check', {
        p_check: {
          id: input.id,
          shoot_session_id: input.shootSessionId,
          label: input.label,
          gear_item_id: input.gearItemId,
          is_checked: input.isChecked,
          sort_order: input.sortOrder ?? null,
          created_at: input.createdAt,
          updated_at: input.updatedAt,
        },
      });

      throwIfPostgrestError(error);
      if (!created) {
        throw new Error('Failed to insert shoot gear check record.');
      }

      return toGearCheckDto(created);
    },

    async updateGearCheckInSession(
      shootSessionId: string,
      checkId: string,
      patch: ShootGearCheckUpdatePatch,
    ): Promise<ShootGearCheck | null> {
      const updatePayload: ShootGearCheckUpdateRow = {};
      if (patch.label !== undefined) updatePayload.label = patch.label;
      if (patch.gearItemId !== undefined) updatePayload.gear_item_id = patch.gearItemId;
      if (patch.isChecked !== undefined) updatePayload.is_checked = patch.isChecked;
      if (patch.sortOrder !== undefined) updatePayload.sort_order = patch.sortOrder;
      if (patch.updatedAt !== undefined) updatePayload.updated_at = patch.updatedAt;

      const { data: updated, error } = await supabase
        .from('shoot_gear_checks')
        .update(updatePayload)
        .eq('id', checkId)
        .eq('shoot_session_id', shootSessionId)
        .select('*')
        .maybeSingle();

      throwIfPostgrestError(error);
      return updated ? toGearCheckDto(updated) : null;
    },

    async deleteGearCheckInSession(shootSessionId: string, checkId: string): Promise<boolean> {
      const { data, error } = await supabase
        .from('shoot_gear_checks')
        .delete()
        .eq('id', checkId)
        .eq('shoot_session_id', shootSessionId)
        .select('id');

      throwIfPostgrestError(error);
      return (data?.length ?? 0) > 0;
    },
  };
}
