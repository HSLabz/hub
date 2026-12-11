import { describe, expect, it } from 'vitest';
import { createUserRepository } from '../../server/repositories/user.repository';
import { createAuthService } from '../../server/services/auth.service';
import { createUserService } from '../../server/services/user.service';
import { AppError } from '../../server/utils/api-error';
import { createInMemorySupabaseStore } from '../mocks/supabase-in-memory';

describe('authService & userService integration', () => {
  function setupContext() {
    const store = createInMemorySupabaseStore();
    const { alex, hugo } = store.seedFounders();
    const supabase = store.createSessionClient();
    const userRepo = createUserRepository(supabase);
    const authService = createAuthService({
      supabase,
      userRepository: userRepo,
    });
    const userService = createUserService({ userRepository: userRepo });

    return {
      store,
      supabase,
      alex,
      hugo,
      authService,
      userService,
    };
  }

  it('connecte un co-fondateur valide, normalise l’email, émet un token de session et résout l’utilisateur', async () => {
    // Arrange
    const { store, supabase, authService } = setupContext();

    // Act
    const loginResult = await authService.login({
      email: 'ALEX@socialmanager.local',
      password: 'TrackStudio2026!',
    });
    const { data: userData, error: userError } = await supabase.auth.getUser();
    const sessions = store.listAuthSessions();

    // Assert
    expect(loginResult.user.email).toBe('alex@socialmanager.local');
    expect('passwordHash' in loginResult.user).toBe(false);
    expect(userError).toBeNull();
    expect(userData.user?.id).toBe(loginResult.user.id);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]?.token).toBe(supabase.getSessionToken());
  });

  it('rejette un email inconnu ou un mot de passe erroné avec 401 UNAUTHORIZED', async () => {
    // Arrange
    const { authService } = setupContext();

    // Act & Assert
    await expect(
      authService.login({
        email: 'inconnu@socialmanager.local',
        password: 'TrackStudio2026!',
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
    } satisfies Partial<AppError>);

    await expect(
      authService.login({
        email: 'hugo@socialmanager.local',
        password: 'MauvaisPassword',
      }),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'UNAUTHORIZED',
    } satisfies Partial<AppError>);
  });

  it('rejette un utilisateur auth.users sans profil public.profiles avec 403 FORBIDDEN et révoque sa session', async () => {
    // Arrange
    const { store, supabase, authService } = setupContext();
    store.createAuthUserWithoutProfile({
      email: 'intrus@socialmanager.local',
      password: 'TrackStudio2026!',
      name: 'Intrus',
    });

    // Act & Assert
    await expect(
      authService.login({
        email: 'intrus@socialmanager.local',
        password: 'TrackStudio2026!',
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'Accès refusé : profil co-fondateur introuvable.',
    } satisfies Partial<AppError>);

    expect(supabase.getSessionToken()).toBeNull();
    expect(store.listAuthSessions()).toHaveLength(0);
  });

  it('rejette une session expirée lors de supabase.auth.getUser()', async () => {
    // Arrange
    const { store, hugo } = setupContext();
    const expiredToken = store.createAuthSession(hugo.id, {
      expiresAtMs: Date.now() - 1000,
    });
    const expiredClient = store.createSessionClient(expiredToken);

    // Act
    const { data, error } = await expiredClient.auth.getUser();

    // Assert
    expect(data.user).toBeNull();
    expect(error).not.toBeNull();
  });

  it('révoque la session à la déconnexion de manière idempotente', async () => {
    // Arrange
    const { store, supabase, authService } = setupContext();
    await authService.login({
      email: 'alex@socialmanager.local',
      password: 'TrackStudio2026!',
    });
    expect(store.listAuthSessions()).toHaveLength(1);

    // Act
    await authService.logout();
    await authService.logout();
    const { data } = await supabase.auth.getUser();

    // Assert
    expect(supabase.getSessionToken()).toBeNull();
    expect(store.listAuthSessions()).toHaveLength(0);
    expect(data.user).toBeNull();
  });

  it('retourne la liste des utilisateurs du duo sans passwordHash', async () => {
    // Arrange
    const { authService, userService } = setupContext();
    await authService.login({
      email: 'alex@socialmanager.local',
      password: 'TrackStudio2026!',
    });

    // Act
    const result = await userService.listUsers();

    // Assert
    expect(result.items).toHaveLength(2);
    expect(result.meta).toEqual({ total: 2, page: 1, limit: 20 });
    for (const item of result.items) {
      expect('passwordHash' in item).toBe(false);
    }
  });
});
