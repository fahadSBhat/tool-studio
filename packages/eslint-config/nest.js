import globals from "globals";
import { base } from "./base.js";

/** NestJS (apps/athena): Node globals, Drizzle-friendly, tests may use console-free helpers. */
export default [
  ...base,
  { languageOptions: { globals: { ...globals.node } } },
  {
    files: ["**/scripts/**", "**/*.main.ts"],
    rules: { "no-console": "off" },
  },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/interface-name-prefix": "off",
    },
  },
];
