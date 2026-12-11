import type { ApiListResponse, ApiResponse } from '#shared/types/api';
import type {
  CreateGoalInput,
  CreateMetricSnapshotInput,
  Goal,
  GoalListQuery,
  MetricSnapshot,
  MetricSnapshotListQuery,
  MetricSnapshotsOverview,
  UpdateGoalInput,
} from '#shared/types/goals';

export function useGoals() {
  const api = useApi();

  async function fetchGoals(query: Partial<GoalListQuery> = {}): Promise<ApiListResponse<Goal>> {
    return api.get<ApiListResponse<Goal>>('/goals', {
      status: query.status || undefined,
      platform: query.platform || undefined,
      metricType: query.metricType || undefined,
      page: query.page ?? 1,
      limit: query.limit ?? 50,
    });
  }

  async function createGoal(input: CreateGoalInput): Promise<Goal> {
    const response = await api.post<ApiResponse<Goal>, CreateGoalInput>('/goals', input);
    return response.data;
  }

  async function updateGoal(id: string, input: UpdateGoalInput): Promise<Goal> {
    const response = await api.patch<ApiResponse<Goal>, UpdateGoalInput>(`/goals/${id}`, input);
    return response.data;
  }

  async function deleteGoal(id: string): Promise<void> {
    await api.del<void>(`/goals/${id}`);
  }

  async function fetchSnapshots(
    query: Partial<MetricSnapshotListQuery> = {},
  ): Promise<ApiListResponse<MetricSnapshot>> {
    return api.get<ApiListResponse<MetricSnapshot>>('/metric-snapshots', {
      platform: query.platform || undefined,
      page: query.page ?? 1,
      limit: query.limit ?? 50,
    });
  }

  async function fetchSnapshotsOverview(): Promise<MetricSnapshotsOverview> {
    const response = await api.get<ApiResponse<MetricSnapshotsOverview>>(
      '/metric-snapshots/overview',
    );
    return response.data;
  }

  async function createSnapshot(input: CreateMetricSnapshotInput): Promise<MetricSnapshot> {
    const response = await api.post<ApiResponse<MetricSnapshot>, CreateMetricSnapshotInput>(
      '/metric-snapshots',
      input,
    );
    return response.data;
  }

  async function deleteSnapshot(id: string): Promise<void> {
    await api.del<void>(`/metric-snapshots/${id}`);
  }

  return {
    fetchGoals,
    createGoal,
    updateGoal,
    deleteGoal,
    fetchSnapshots,
    fetchSnapshotsOverview,
    createSnapshot,
    deleteSnapshot,
  };
}
