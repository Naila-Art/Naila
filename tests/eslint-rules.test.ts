import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import nailaPlugin from "../eslint-rules/naila.mjs";

const ROOT = process.cwd();
const requireFromRepo = createRequire(path.join(ROOT, "package.json"));
const { Linter } = requireFromRepo("eslint");

const linter = new Linter({ configType: "flat" });
const config = [
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    plugins: { naila: nailaPlugin },
    rules: {
      "naila/no-direct-db-import": "error",
      "naila/storefront-analytics-boundary": "error",
      "naila/no-stale-admin-key-route": "error",
    },
  },
];

function lint(code: string, relFile: string) {
  return linter.verify(code, config, { filename: path.join(ROOT, relFile) });
}

test("naila/no-direct-db-import allows src/lib/* and blocks routes & components", () => {
  assert.deepEqual(lint('import { db } from "./db"; export const x = db;', "src/lib/store.ts"), []);
  const apiErrors = lint('import { db } from "@/lib/db"; export const x = db;', "src/app/api/orders/route.ts");
  assert.equal(apiErrors.length, 1);
  assert.equal(apiErrors[0].ruleId, "naila/no-direct-db-import");

  const compErrors = lint('import { db } from "@/lib/db"; export const x = db;', "src/components/store/Builder.tsx");
  assert.equal(compErrors.length, 1);
  assert.equal(compErrors[0].ruleId, "naila/no-direct-db-import");
});

test("naila/storefront-analytics-boundary allows (storefront) and blocks (untracked) routes", () => {
  assert.deepEqual(
    lint(
      'import StorefrontClarity from "@/components/store/StorefrontClarity"; export default StorefrontClarity;',
      "src/app/(storefront)/layout.tsx",
    ),
    [],
  );

  const untrackedErrors = lint(
    'import StorefrontClarity from "@/components/store/StorefrontClarity"; export default StorefrontClarity;',
    "src/app/(untracked)/i/[slug]/page.tsx",
  );
  assert.equal(untrackedErrors.length, 1);
  assert.equal(untrackedErrors[0].ruleId, "naila/storefront-analytics-boundary");
});

test("naila/no-stale-admin-key-route allows /admin/* and blocks /admin/{key} & /admin/[key]", () => {
  assert.deepEqual(lint('export const url = "/admin/pricing";', "src/components/admin/PricingAdmin.tsx"), []);

  const curly = lint('export const url = "/admin/{key}/pricing";', "src/components/admin/PricingAdmin.tsx");
  assert.equal(curly.length, 1);
  assert.equal(curly[0].ruleId, "naila/no-stale-admin-key-route");

  const bracket = lint('export const url = `/admin/[key]/orders`;', "src/components/admin/AdminOrders.tsx");
  assert.equal(bracket.length, 1);
  assert.equal(bracket[0].ruleId, "naila/no-stale-admin-key-route");
});
