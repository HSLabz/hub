import type { PaginationMeta } from '#shared/types/api';
import type { UserSummary } from '#shared/types/auth';
import type { UserRepository } from '../repositories/user.repository';

export interface UserServiceDeps {
  userRepository: UserRepository;
}

export interface ListUsersResult {
  items: UserSummary[];
  meta: PaginationMeta;
}

export function createUserService(deps: UserServiceDeps) {
  const { userRepository } = deps;

  return {
    async listUsers(): Promise<ListUsersResult> {
      const items = await userRepository.findAllSummaries();
      return {
        items,
        meta: {
          total: items.length,
          page: 1,
          limit: 20,
        },
      };
    },
  };
}

export type UserService = ReturnType<typeof createUserService>;
