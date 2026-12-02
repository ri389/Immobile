import { z } from "zod";

const booleanFromString = z
  .enum(["true", "false", "1", "0"])
  .transform((value) => value === "true" || value === "1");

/** Variables d'environnement validées au démarrage : l'API refuse de démarrer si elles sont invalides. */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    WEB_ORIGIN: z.url().default("http://localhost:3000"),
    DATABASE_URL: z
      .string()
      .regex(/^postgres(ql)?:\/\//, "DATABASE_URL doit être une URL PostgreSQL."),
    SWAGGER_ENABLED: booleanFromString.default(true),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(120),
    THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
    /** « console » affiche les e-mails dans le terminal ; « brevo » les envoie réellement. */
    MAIL_TRANSPORT: z.enum(["console", "brevo"]).default("console"),
    BREVO_API_KEY: z.string().min(1).optional(),
    MAIL_FROM_EMAIL: z.email().default("no-reply@immobile.bj"),
    MAIL_FROM_NAME: z.string().min(1).max(70).default("ImmoBile"),
    /** Durée de validité du lien de confirmation d'adresse, en heures. */
    EMAIL_VERIFY_TTL_HOURS: z.coerce.number().int().positive().default(24),
  })
  .refine((env) => env.MAIL_TRANSPORT !== "brevo" || env.BREVO_API_KEY, {
    path: ["BREVO_API_KEY"],
    message: "obligatoire quand MAIL_TRANSPORT=brevo.",
  });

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
