import type { ApiListResponse, ApiResponse } from '#shared/types/api';
import type { ContentItem } from '#shared/types/editorial';
import type { GearItem } from '#shared/types/gear';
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

export function useRushes() {
  const api = useApi();

  async function fetchSessions(
    query: Partial<ShootSessionListQuery> = {},
  ): Promise<ApiListResponse<ShootSession>> {
    return api.get<ApiListResponse<ShootSession>>('/shoot-sessions', {
      status: query.status || undefined,
      page: query.page ?? 1,
      limit: query.limit ?? 50,
    });
  }

  async function fetchSessionDetail(id: string): Promise<ShootSessionDetail> {
    const response = await api.get<ApiResponse<ShootSessionDetail>>(`/shoot-sessions/${id}`);
    return response.data;
  }

  async function fetchContentOptions(): Promise<ContentItem[]> {
    const response = await api.get<ApiListResponse<ContentItem>>('/content-items', {
      page: 1,
      limit: 100,
    });
    return response.data;
  }

  async function fetchOwnedGearOptions(): Promise<GearItem[]> {
    const response = await api.get<ApiListResponse<GearItem>>('/gear-items', {
      status: 'OWNED',
      page: 1,
      limit: 100,
    });
    return response.data;
  }

  async function createSession(input: CreateShootSessionInput): Promise<ShootSessionDetail> {
    const response = await api.post<ApiResponse<ShootSessionDetail>, CreateShootSessionInput>(
      '/shoot-sessions',
      input,
    );
    return response.data;
  }

  async function updateSession(
    id: string,
    input: UpdateShootSessionInput,
  ): Promise<ShootSessionDetail> {
    const response = await api.patch<ApiResponse<ShootSessionDetail>, UpdateShootSessionInput>(
      `/shoot-sessions/${id}`,
      input,
    );
    return response.data;
  }

  async function deleteSession(id: string): Promise<void> {
    await api.del<void>(`/shoot-sessions/${id}`);
  }

  async function createShot(sessionId: string, input: CreateShotItemInput): Promise<ShotItem> {
    const response = await api.post<ApiResponse<ShotItem>, CreateShotItemInput>(
      `/shoot-sessions/${sessionId}/shots`,
      input,
    );
    return response.data;
  }

  async function updateShot(
    sessionId: string,
    shotId: string,
    input: UpdateShotItemInput,
  ): Promise<ShotItem> {
    const response = await api.patch<ApiResponse<ShotItem>, UpdateShotItemInput>(
      `/shoot-sessions/${sessionId}/shots/${shotId}`,
      input,
    );
    return response.data;
  }

  async function deleteShot(sessionId: string, shotId: string): Promise<void> {
    await api.del<void>(`/shoot-sessions/${sessionId}/shots/${shotId}`);
  }

  async function createGearCheck(
    sessionId: string,
    input: CreateShootGearCheckInput,
  ): Promise<ShootGearCheck> {
    const response = await api.post<ApiResponse<ShootGearCheck>, CreateShootGearCheckInput>(
      `/shoot-sessions/${sessionId}/gear-checks`,
      input,
    );
    return response.data;
  }

  async function updateGearCheck(
    sessionId: string,
    checkId: string,
    input: UpdateShootGearCheckInput,
  ): Promise<ShootGearCheck> {
    const response = await api.patch<ApiResponse<ShootGearCheck>, UpdateShootGearCheckInput>(
      `/shoot-sessions/${sessionId}/gear-checks/${checkId}`,
      input,
    );
    return response.data;
  }

  async function deleteGearCheck(sessionId: string, checkId: string): Promise<void> {
    await api.del<void>(`/shoot-sessions/${sessionId}/gear-checks/${checkId}`);
  }

  return {
    fetchSessions,
    fetchSessionDetail,
    fetchContentOptions,
    fetchOwnedGearOptions,
    createSession,
    updateSession,
    deleteSession,
    createShot,
    updateShot,
    deleteShot,
    createGearCheck,
    updateGearCheck,
    deleteGearCheck,
  };
}
