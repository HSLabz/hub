import { z } from 'zod';

export type UserRole = 'FOUNDER';

export interface UserSummary {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatarColor: string;
}

export interface AuthUser extends UserSummary {
  createdAt: string;
  updatedAt: string;
}

export interface LoginResponseData {
  user: AuthUser;
}

export const loginInputSchema = z.object({
  email: z
    .string({ required_error: "L'email est requis" })
    .trim()
    .min(1, "L'email est requis")
    .email("Format d'email invalide")
    .toLowerCase(),
  password: z
    .string({ required_error: 'Le mot de passe est requis' })
    .min(1, 'Le mot de passe est requis')
    .max(128, 'Le mot de passe ne doit pas dépasser 128 caractères'),
});

export type LoginInput = z.infer<typeof loginInputSchema>;
