import type { ApiResponse } from '#shared/types/api';
import type { AuthUser, LoginInput, LoginResponseData } from '#shared/types/auth';
import { normalizeApiError } from '~/utils/api-error';

export function useAuth() {
  const user = useState<AuthUser | null>('sm_auth_user', () => null);
  const initialized = useState<boolean>('sm_auth_initialized', () => false);
  const isAuthenticated = computed<boolean>(() => user.value !== null);
  const api = useApi();

  async function fetchCurrentUser(force = false): Promise<AuthUser | null> {
    if (initialized.value && !force) {
      return user.value;
    }

    try {
      const response = await api.get<ApiResponse<LoginResponseData>>('/auth/me');
      user.value = response.data.user;
      initialized.value = true;
      return user.value;
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (normalized.statusCode !== 401 && import.meta.dev) {
        console.warn('[useAuth] fetchCurrentUser error:', normalized.message);
      }
      user.value = null;
      initialized.value = true;
      return null;
    }
  }

  async function login(input: LoginInput): Promise<AuthUser> {
    const response = await api.post<ApiResponse<LoginResponseData>, LoginInput>(
      '/auth/login',
      input,
    );
    user.value = response.data.user;
    initialized.value = true;
    return response.data.user;
  }

  async function logout(): Promise<void> {
    try {
      await api.post<void>('/auth/logout');
    } catch (error: unknown) {
      const normalized = normalizeApiError(error);
      if (import.meta.dev) {
        console.warn('[useAuth] logout error:', normalized.message);
      }
    } finally {
      user.value = null;
      initialized.value = true;
      clearNuxtData();
    }

    await navigateTo('/login');
  }

  return {
    user: readonly(user),
    initialized: readonly(initialized),
    isAuthenticated,
    fetchCurrentUser,
    login,
    logout,
  };
}
