import type { AuthUser, LoginInput } from '#shared/types/auth';
import type { UserRepository } from '../repositories/user.repository';
import { forbiddenError, unauthorizedError } from '../utils/api-error';
import type { AppSupabaseClient } from '../utils/supabase';

export interface AuthServiceDeps {
  supabase: AppSupabaseClient;
  userRepository: UserRepository;
}

export interface LoginResult {
  user: AuthUser;
}

export function createAuthService(deps: AuthServiceDeps) {
  const { supabase, userRepository } = deps;

  return {
    async login(input: LoginInput): Promise<LoginResult> {
      const normalizedEmail = input.email.trim().toLowerCase();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password: input.password,
      });

      if (error || !data.user) {
        throw unauthorizedError('Email ou mot de passe invalide.');
      }

      const profile = await userRepository.findById(data.user.id);
      if (!profile) {
        await supabase.auth.signOut();
        throw forbiddenError('Accès refusé : profil co-fondateur introuvable.');
      }

      return {
        user: profile,
      };
    },

    async logout(): Promise<void> {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.warn('[Auth Service] Supabase signOut returned an error:', error.message);
      }
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
