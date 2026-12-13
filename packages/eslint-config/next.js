import nextPlugin from "@next/eslint-plugin-next";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import { base } from "./base.js";

/** Next.js apps (hermes, hades): browser + node globals, Next core-web-vitals, hooks rules. */
export default [
  ...base,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    plugins: { "@next/next": nextPlugin },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs["core-web-vitals"].rules,
    },
  },
  reactHooks.configs.flat.recommended,
];
