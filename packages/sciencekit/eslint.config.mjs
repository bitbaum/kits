// Flat config (ESLint 9). Recommended presets only: library code with a strict
// floor ("lint runs and can fail").
import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: ["dist/**", "node_modules/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ["test/**/*.js", "scripts/**/*.{js,mjs}"],
    languageOptions: { globals: { ...globals.node, ...globals.nodeBuiltin } },
  },
);
