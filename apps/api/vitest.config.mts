import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// SWC émet les métadonnées de décorateurs dont l'injection de dépendances Nest a besoin.
export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    environment: "node",
  },
});
