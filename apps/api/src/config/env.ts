import { z } from "zod";

const booleanFromString = z
  .enum(["true", "false", "1", "0"])
  .transform((value) => value === "true" || value === "1");

/** Variables d'environnement validées au démarrage : l'API refuse de démarrer si elles sont invalides. */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z.url().default("http://localhost:3001"),
    DATABASE_URL: z
      .string()
      .regex(/^postgres(ql)?:\/\//, "DATABASE_URL doit être une URL PostgreSQL."),
    /** Documentation OpenAPI à /api/docs : active par défaut, sauf en production. */
    SWAGGER_ENABLED: booleanFromString.optional(),
    /**
     * Nombre de proxys de confiance devant l'API (hébergeur, Nginx, Cloudflare…).
     * Sans lui, toutes les requêtes semblent venir du proxy : limites de débit et comptage des vues faussés.
     * « loopback » : proxys sur la même machine (tunnel Cloudflare puis site Next.js qui relaie /api).
     */
    TRUST_PROXY: z
      .union([z.enum(["loopback"]), z.coerce.number().int().min(0).max(5)])
      .default(0),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),
    THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
    /** Adresse publique de l'API, pour les liens signés vers les fichiers privés. */
    API_PUBLIC_URL: z.url().default("http://localhost:4000/api/v1"),
    /** Dossier des fichiers en local (développement) : sous-dossiers public/ et private/. */
    STORAGE_DIR: z.string().min(1).default("storage"),
    /** Adresse publique des photos (en local, servies par l'API sous /media). */
    PUBLIC_MEDIA_URL: z.url().default("http://localhost:4000/media"),
    /** « console » affiche les e-mails dans le terminal ; « brevo » les envoie réellement. */
    MAIL_TRANSPORT: z.enum(["console", "brevo"]).default("console"),
    BREVO_API_KEY: z.string().min(1).optional(),
    MAIL_FROM_EMAIL: z.email().default("no-reply@immobile.bj"),
    MAIL_FROM_NAME: z.string().min(1).max(70).default("Immobile"),
    /** Boîte de l'équipe qui reçoit les messages du formulaire de contact. */
    CONTACT_INBOX_EMAIL: z.email().default("contact@immobile.bj"),
    /** Durée de validité du lien de confirmation d'adresse, en heures. */
    EMAIL_VERIFY_TTL_HOURS: z.coerce.number().int().positive().default(24),
    /** Durée de validité du lien de réinitialisation du mot de passe, en minutes (section 7.1 : 1 h). */
    RESET_PASSWORD_TTL_MINUTES: z.coerce.number().int().positive().default(60),
    /**
     * Secret de signature des jetons d'accès (32 caractères minimum).
     * Obligatoire en production ; en développement, une valeur fixe sert par défaut.
     */
    AUTH_SECRET: z.string().min(32).optional(),
    /** Durée de vie du jeton d'accès, en minutes (section 17.1 : 15 minutes). */
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
    /** Durée d'une session « Se souvenir de moi », en jours. */
    SESSION_REMEMBER_DAYS: z.coerce.number().int().positive().default(30),
    /** Durée d'une session sans « Se souvenir de moi », en heures. */
    SESSION_SHORT_HOURS: z.coerce.number().int().positive().default(12),
    /** Domaine des cookies (ex. « .immobile.bj » si le site et l'API sont sur deux sous-domaines). */
    COOKIE_DOMAIN: z.string().min(1).optional(),
  })
  .refine((env) => env.MAIL_TRANSPORT !== "brevo" || env.BREVO_API_KEY, {
    path: ["BREVO_API_KEY"],
    message: "obligatoire quand MAIL_TRANSPORT=brevo.",
  })
  .refine((env) => env.NODE_ENV !== "production" || env.AUTH_SECRET, {
    path: ["AUTH_SECRET"],
    message: "obligatoire en production (32 caractères minimum).",
  })
  // En production, la console afficherait les liens de connexion dans les journaux au lieu de les envoyer.
  .refine((env) => env.NODE_ENV !== "production" || env.MAIL_TRANSPORT === "brevo", {
    path: ["MAIL_TRANSPORT"],
    message: "doit valoir « brevo » en production.",
  })
  .transform((env) => ({ ...env, SWAGGER_ENABLED: env.SWAGGER_ENABLED ?? env.NODE_ENV !== "production" }));

/** Secret de développement : ne protège rien, il évite seulement d'en configurer un en local. */
export const DEV_AUTH_SECRET = "immobile-dev-secret-ne-pas-utiliser-en-production";

export function authSecret(env: Env): string {
  return env.AUTH_SECRET ?? DEV_AUTH_SECRET;
}

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  // Une variable laissée vide (« CLE= ») compte comme absente : sa valeur par défaut s'applique.
  const filled = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
  const result = envSchema.safeParse(filled);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(racine)"} : ${issue.message}`)
      .join("\n");
    throw new Error(`Configuration invalide :\n${details}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Charge le fichier .env s'il existe, puis valide l'environnement (une seule fois). */
export function loadEnv(): Env {
  if (!cached) {
    try {
      process.loadEnvFile();
    } catch {
      // Pas de fichier .env : les variables viennent de l'environnement.
    }
    cached = parseEnv(process.env);
  }
  return cached;
}

export const ENV = Symbol("ENV");
