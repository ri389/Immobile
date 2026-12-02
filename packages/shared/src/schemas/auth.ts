import { z } from "zod";
import { DEFAULT_LOCALE, LOCALES } from "../constants";

/** RG-AUT-01 : au moins 10 caractères, sans exigence de caractères spéciaux. */
export const PASSWORD_MIN_LENGTH = 10;
/** Plafond qui protège le serveur du hachage de textes démesurés. */
export const PASSWORD_MAX_LENGTH = 128;
export const DISPLAY_NAME_MAX_LENGTH = 60;

/** Version des CGU et de la politique de confidentialité acceptée à l'inscription (section 17.3). */
export const LEGAL_DOCUMENTS_VERSION = "2026-12";

/** E-mail normalisé en minuscules (RG-AUT-03). */
export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const passwordSchema = z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH);

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(DISPLAY_NAME_MAX_LENGTH),
  locale: z.enum(LOCALES).default(DEFAULT_LOCALE),
  /** Case non précochée : l'acceptation doit être explicite. */
  acceptTerms: z.literal(true),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(20).max(200),
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

export const resendVerificationSchema = z.object({
  email: emailSchema,
});
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  /** Pas de longueur minimale ici : un ancien mot de passe plus court doit pouvoir être refusé proprement. */
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  remember: z.boolean().default(false),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Utilisateur connecté, tel que renvoyé par l'API au site. */
export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  locale: "fr" | "en";
  roles: string[];
}

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/** Jeton reçu par e-mail (lien de réinitialisation). */
export const resetTokenSchema = z.object({
  token: z.string().trim().min(20).max(200),
});
export type ResetTokenInput = z.infer<typeof resetTokenSchema>;

export const resetPasswordSchema = resetTokenSchema.extend({
  password: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** Appareil connecté, tel que l'API le renvoie au titulaire du compte (section 7.1, point 5). */
export interface DeviceSession {
  id: string;
  /** Vrai pour l'appareil qui fait la requête. */
  current: boolean;
  userAgent: string | null;
  ip: string | null;
  /** Dates ISO : connexion, dernière activité connue (dernier renouvellement), expiration. */
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  remember: boolean;
}
