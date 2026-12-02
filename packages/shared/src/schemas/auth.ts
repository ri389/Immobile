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
