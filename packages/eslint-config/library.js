import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import { base } from "./base.js";

/** Shared React/TS libraries (iris, hephaestus, themis, nike). */
export default [
  ...base,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  reactHooks.configs.flat.recommended,
];
