import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";
import nailaPlugin from "./eslint-rules/naila.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    plugins: { naila: nailaPlugin },
    rules: {
      "naila/no-direct-db-import": "error",
      "naila/storefront-analytics-boundary": "error",
      "naila/no-stale-admin-key-route": "error",
    },
  },
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".next-*/**",
      ".vercel/**",
      ".impeccable/**",
      ".eslintcache",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "gflow-test/**",
      "recordings/**",
      "Video References - ignore/**",
      "public/**",
      "data/**",
      "proof/**",
    ],
  },
];

export default eslintConfig;
