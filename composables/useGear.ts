import type { ApiListResponse, ApiResponse } from '#shared/types/api';
import type {
  CreateGearItemInput,
  GearBudgetSummary,
  GearItem,
  GearItemListQuery,
  UpdateGearItemInput,
} from '#shared/types/gear';

export function useGear() {
  const api = useApi();

  async function fetchItems(
    query: Partial<GearItemListQuery> = {},
  ): Promise<ApiListResponse<GearItem>> {
    return api.get<ApiListResponse<GearItem>>('/gear-items', {
      status: query.status || undefined,
      category: query.category || undefined,
      paidByUserId: query.paidByUserId || undefined,
      search: query.search?.trim() ? query.search.trim() : undefined,
      page: query.page ?? 1,
      limit: query.limit ?? 50,
    });
  }

  async function fetchSummary(): Promise<GearBudgetSummary> {
    const response = await api.get<ApiResponse<GearBudgetSummary>>('/gear-items/summary');
    return response.data;
  }

  async function createItem(input: CreateGearItemInput): Promise<GearItem> {
    const response = await api.post<ApiResponse<GearItem>, CreateGearItemInput>(
      '/gear-items',
      input,
    );
    return response.data;
  }

  async function updateItem(id: string, input: UpdateGearItemInput): Promise<GearItem> {
    const response = await api.patch<ApiResponse<GearItem>, UpdateGearItemInput>(
      `/gear-items/${id}`,
      input,
    );
    return response.data;
  }

  async function deleteItem(id: string): Promise<void> {
    await api.del<void>(`/gear-items/${id}`);
  }

  return {
    fetchItems,
    fetchSummary,
    createItem,
    updateItem,
    deleteItem,
  };
}
