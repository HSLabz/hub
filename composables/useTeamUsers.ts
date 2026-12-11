import type { ApiListResponse } from '#shared/types/api';
import type { UserSummary } from '#shared/types/auth';

export function useTeamUsers() {
  const users = useState<UserSummary[]>('sm_team_users', () => []);
  const initialized = useState<boolean>('sm_team_users_initialized', () => false);
  const api = useApi();

  async function fetchUsers(force = false): Promise<UserSummary[]> {
    if (initialized.value && !force && users.value.length > 0) {
      return users.value;
    }

    const response = await api.get<ApiListResponse<UserSummary>>('/users');
    users.value = response.data;
    initialized.value = true;
    return users.value;
  }

  return {
    users: readonly(users),
    initialized: readonly(initialized),
    fetchUsers,
  };
}
