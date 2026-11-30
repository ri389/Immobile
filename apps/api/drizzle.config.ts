import { defineConfig } from "drizzle-kit";

try {
  process.loadEnvFile();
} catch {
  // Pas de fichier .env : les variables viennent de l'environnement.
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/database/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://immobile:immobile@localhost:5432/immobile",
  },
  strict: true,
  verbose: true,
});
