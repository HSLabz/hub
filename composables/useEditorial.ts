import type { ApiListResponse, ApiResponse } from '#shared/types/api';
import type {
  ContentItem,
  ContentItemDetail,
  ContentItemListQuery,
  CreateContentItemInput,
  UpdateContentItemInput,
} from '#shared/types/editorial';

export function useEditorial() {
  const api = useApi();

  async function fetchList(
    query: Partial<ContentItemListQuery> = {},
  ): Promise<ApiListResponse<ContentItem>> {
    return api.get<ApiListResponse<ContentItem>>('/content-items', {
      status: query.status || undefined,
      pillar: query.pillar || undefined,
      format: query.format || undefined,
      assigneeId: query.assigneeId || undefined,
      search: query.search?.trim() ? query.search.trim() : undefined,
      page: query.page ?? 1,
      limit: query.limit ?? 100,
    });
  }

  async function fetchDetail(id: string): Promise<ContentItemDetail> {
    const response = await api.get<ApiResponse<ContentItemDetail>>(`/content-items/${id}`);
    return response.data;
  }

  async function createItem(input: CreateContentItemInput): Promise<ContentItem> {
    const response = await api.post<ApiResponse<ContentItem>, CreateContentItemInput>(
      '/content-items',
      input,
    );
    return response.data;
  }

  async function updateItem(id: string, input: UpdateContentItemInput): Promise<ContentItem> {
    const response = await api.patch<ApiResponse<ContentItem>, UpdateContentItemInput>(
      `/content-items/${id}`,
      input,
    );
    return response.data;
  }

  async function deleteItem(id: string): Promise<void> {
    await api.del<void>(`/content-items/${id}`);
  }

  return {
    fetchList,
    fetchDetail,
    createItem,
    updateItem,
    deleteItem,
  };
}
