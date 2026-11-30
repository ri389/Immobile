import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  globalIgnores(["dist/**", "drizzle/**"]),
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // Les classes Nest vides (modules) sont un motif normal du framework.
      "@typescript-eslint/no-extraneous-class": "off",
    },
  },
]);
