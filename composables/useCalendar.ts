import type { ApiListResponse, ApiResponse } from '#shared/types/api';
import type {
  CreatePublicationSlotInput,
  PublicationSlot,
  PublicationSlotListQuery,
  UpdatePublicationSlotInput,
} from '#shared/types/calendar';
import type { ContentItem } from '#shared/types/editorial';

export function useCalendar() {
  const api = useApi();

  async function fetchSlots(
    query: Partial<PublicationSlotListQuery> = {},
  ): Promise<ApiListResponse<PublicationSlot>> {
    return api.get<ApiListResponse<PublicationSlot>>('/publication-slots', {
      from: query.from || undefined,
      to: query.to || undefined,
      platform: query.platform || undefined,
      platformGroup: query.platformGroup || undefined,
      status: query.status || undefined,
      contentItemId: query.contentItemId || undefined,
      page: query.page ?? 1,
      limit: query.limit ?? 200,
    });
  }

  async function fetchContentOptions(): Promise<ContentItem[]> {
    const response = await api.get<ApiListResponse<ContentItem>>('/content-items', {
      page: 1,
      limit: 100,
    });
    return response.data;
  }

  async function createSlot(input: CreatePublicationSlotInput): Promise<PublicationSlot> {
    const response = await api.post<ApiResponse<PublicationSlot>, CreatePublicationSlotInput>(
      '/publication-slots',
      input,
    );
    return response.data;
  }

  async function updateSlot(
    id: string,
    input: UpdatePublicationSlotInput,
  ): Promise<PublicationSlot> {
    const response = await api.patch<ApiResponse<PublicationSlot>, UpdatePublicationSlotInput>(
      `/publication-slots/${id}`,
      input,
    );
    return response.data;
  }

  async function deleteSlot(id: string): Promise<void> {
    await api.del<void>(`/publication-slots/${id}`);
  }

  return {
    fetchSlots,
    fetchContentOptions,
    createSlot,
    updateSlot,
    deleteSlot,
  };
}
