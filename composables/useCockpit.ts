import type { ApiResponse } from '#shared/types/api';
import type { CockpitSummary } from '#shared/types/cockpit';

export function useCockpit() {
  const api = useApi();

  async function fetchCockpit(): Promise<CockpitSummary> {
    const response = await api.get<ApiResponse<CockpitSummary>>('/cockpit');
    return response.data;
  }

  return {
    fetchCockpit,
  };
}
