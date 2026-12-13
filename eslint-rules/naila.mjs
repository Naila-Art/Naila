import path from "node:path";

const ANALYTICS_IMPORTS = new Set([
  "StorefrontClarity",
  "StorefrontGoogleTag",
  "StorefrontMetaPixel",
  "MetaConsent",
  "storefront-analytics",
  "meta-consent",
]);

function normalize(filename) {
  return filename.split(path.sep).join("/");
}

/**
 * Project-specific architectural ESLint rules replacing unstructured prose in README.md and design.md.
 */
const nailaPlugin = {
  meta: { name: "naila" },
  rules: {
    /**
     * Enforces that all database access routes through src/lib/store.ts -> src/lib/db.ts.
     */
    "no-direct-db-import": {
      meta: {
        type: "problem",
        docs: { description: "Only src/lib/store.ts may import src/lib/db.ts directly." },
        schema: [],
      },
      create(context) {
        const file = normalize(context.filename);
        if (
          file.includes("/src/lib/") ||
          file.includes("/scripts/") ||
          file.includes("/tests/")
        ) {
          return {};
        }
        return {
          ImportDeclaration(node) {
            const src = node.source.value;
            if (typeof src === "string" && /(^@\/lib\/db$|\/lib\/db$|\.?\.\/db$)/.test(src)) {
              context.report({
                node,
                message:
                  'Do not import db directly from routes or components; route data access through "@/lib/store".',
              });
            }
          },
        };
      },
    },

    /**
     * Enforces that storefront analytics/pixel components stay isolated to src/app/(storefront)/
     * and never leak into private invitation, order, client, or admin layouts/pages.
     */
    "storefront-analytics-boundary": {
      meta: {
        type: "problem",
        docs: { description: "Storefront analytics components may only be imported in (storefront) routes." },
        schema: [],
      },
      create(context) {
        const file = normalize(context.filename);
        if (
          file.includes("/src/app/(storefront)/") ||
          file.includes("/src/app/api/marketing/") ||
          file.includes("/src/app/(untracked)/privacy/") ||
          file.includes("/src/components/store/") ||
          file.includes("/src/lib/") ||
          file.includes("/tests/")
        ) {
          return {};
        }
        return {
          ImportDeclaration(node) {
            const src = node.source.value;
            if (typeof src !== "string") return;
            const base = src.split("/").pop()?.replace(/\.(tsx?|mjs|js)$/, "");
            if (base && ANALYTICS_IMPORTS.has(base)) {
              context.report({
                node,
                message: `Storefront analytics module "${src}" must not be imported outside (storefront) routes — private links must stay untracked.`,
              });
            }
          },
        };
      },
    },

    /**
     * Prevents regression to the retired /admin/{key} or /admin/[key] URL pattern.
     */
    "no-stale-admin-key-route": {
      meta: {
        type: "problem",
        docs: { description: "Disallow retired legacy keyed admin URL strings." },
        schema: [],
      },
      create(context) {
        const file = normalize(context.filename);
        if (file.includes("/eslint-rules/") || file.includes("/tests/")) return {};
        const check = (node, text) => {
          if (typeof text === "string" && /\/admin\/[\[{]key[\]}]/.test(text)) {
            context.report({
              node,
              message: "Retired keyed admin route pattern: admin routes now live directly under /admin/* with session auth.",
            });
          }
        };
        return {
          Literal(node) {
            check(node, node.value);
          },
          TemplateElement(node) {
            check(node, node.value.raw);
          },
        };
      },
    },
  },
};

export default nailaPlugin;
