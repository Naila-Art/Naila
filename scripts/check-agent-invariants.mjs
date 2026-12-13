#!/usr/bin/env node
/**
 * Executable agent-invariant & doc-vs-code drift guard.
 * Run via: npm run verify:invariants
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const errors = [];
let checks = 0;

function check(condition, message) {
  checks += 1;
  if (!condition) errors.push(message);
}

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function walkFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Architecture & retirement guards
// ---------------------------------------------------------------------------
const RETIRED_PATHS = [
  "design.md",
  "src/app/layout.tsx",
  "supabase/schema.sql",
  ".claude/skills/invitation-template/references/build.md",
  ".claude/skills/invitation-template/references/motion-and-type.md",
  ".claude/skills/invitation-template/references/prompts.md",
  ".claude/skills/invitation-template/references/qa.md",
];
for (const rel of RETIRED_PATHS) {
  check(!fs.existsSync(path.join(ROOT, rel)), `retired artifact returned: ${rel}`);
}

for (const required of [
  "src/app/site-document.tsx",
  "src/app/(storefront)/layout.tsx",
  "src/app/(untracked)/layout.tsx",
  "db/schema.sql",
  "eslint-rules/naila.mjs",
]) {
  check(fs.existsSync(path.join(ROOT, required)), `required canonical file missing: ${required}`);
}

// ---------------------------------------------------------------------------
// 2. Cross-layer parity
// ---------------------------------------------------------------------------
const dbSrc = read("src/lib/db.ts");
const schemaSql = read("db/schema.sql");
const colMatch = dbSrc.match(/const COLLECTIONS: readonly Collection\[\] = \[([\s\S]*?)\];/);
check(Boolean(colMatch), "src/lib/db.ts missing COLLECTIONS array");
if (colMatch) {
  const collections = Array.from(colMatch[1].matchAll(/"([a-z_]+)"/g), (m) => m[1]);
  check(collections.length >= 10, `expected >= 10 DB collections, found ${collections.length}`);
  for (const col of collections) {
    check(schemaSql.includes(`'${col}'`), `db/schema.sql missing collection '${col}' from src/lib/db.ts`);
  }
}

const invitationSrc = read("src/components/Invitation.tsx");
check(
  invitationSrc.includes('"doors"') && invitationSrc.includes('"paper"'),
  "src/components/Invitation.tsx must route doors and paper families",
);

// ---------------------------------------------------------------------------
// 3. Security & write boundaries
// ---------------------------------------------------------------------------
const PUBLIC_ADMIN_ROUTES = new Set([
  "src/app/api/admin/login/route.ts",
  "src/app/api/admin/logout/route.ts",
  "src/app/api/admin/setup/route.ts",
]);
for (const full of walkFiles(path.join(ROOT, "src/app/api/admin"))) {
  if (!full.endsWith("/route.ts")) continue;
  const rel = path.relative(ROOT, full).split(path.sep).join("/");
  if (PUBLIC_ADMIN_ROUTES.has(rel)) continue;
  const src = fs.readFileSync(full, "utf8");
  check(/\brequireAdmin\s*\(/.test(src), `admin API route missing requireAdmin() guard: ${rel}`);
}

const untrackedLayout = read("src/app/(untracked)/layout.tsx");
check(
  !/(Clarity|GoogleTag|MetaConsent|MetaPixel)/.test(untrackedLayout),
  "src/app/(untracked)/layout.tsx must never load storefront analytics or pixels",
);

const paymobWebhook = read("src/app/api/payments/paymob/webhook/route.ts");
check(
  /\bverifyCallback\s*\(/.test(paymobWebhook),
  "Paymob webhook route must call verifyCallback() HMAC verification",
);

// ---------------------------------------------------------------------------
// 4. Migration / schema safety
// ---------------------------------------------------------------------------
check(
  /create table if not exists/i.test(schemaSql),
  "db/schema.sql must use idempotent CREATE TABLE IF NOT EXISTS",
);
check(
  !/\b(drop\s+table|truncate\s+table)\b/i.test(schemaSql),
  "db/schema.sql must never contain destructive DROP TABLE or TRUNCATE statements",
);

// ---------------------------------------------------------------------------
// 5. Doc-vs-code drift guard (byte budgets, duplicate H2s, path existence, banned stale terms)
// ---------------------------------------------------------------------------
const DOC_BUDGETS = {
  "README.md": 2600,
  ".claude/skills/invitation-template/SKILL.md": 3800,
  ".claude/skills/invitation-template/references/generation.md": 2800,
};

const BANNED_STALE_PATTERNS = [
  [/supabase\/schema\.sql/i, "retired supabase/schema.sql"],
  [/\bdata\/db\.json\b/i, "retired data/db.json"],
  [/\/admin\/[\[{]key[\]}]/i, "retired keyed admin route"],
  [/\bsrc\/app\/layout\.tsx\b/, "non-existent src/app/layout.tsx"],
  [/\bEl Messiri\b/, "unloaded font El Messiri"],
  [/No RSVP \(removed\)/i, "contradicted 'No RSVP (removed)' claim"],
  [/\bdesign\.md\b/, "deleted design.md"],
  [/references\/(build|motion-and-type|prompts|qa)\.md/, "deleted skill reference doc"],
];

const REPO_PATH_PREFIXES = /^(src\/|scripts\/|tests\/|eslint-rules\/|db\/|public\/|\.claude\/|\.githooks\/|vercel\.json$|r2-cors\.json$|\.env\.example$|package\.json$|eslint\.config\.mjs$)/;
const LOCAL_IGNORED_PREFIXES = /^(gflow-test\/|data\/|recordings\/|proof\/|\.env\.local$)/;

for (const [docRel, maxBytes] of Object.entries(DOC_BUDGETS)) {
  const full = path.join(ROOT, docRel);
  check(fs.existsSync(full), `tracked agent doc missing: ${docRel}`);
  if (!fs.existsSync(full)) continue;

  const content = fs.readFileSync(full, "utf8");
  const bytes = Buffer.byteLength(content, "utf8");
  check(bytes <= maxBytes, `${docRel} exceeds byte budget: ${bytes} B > ${maxBytes} B`);

  // No duplicate H2 headings
  const h2s = Array.from(content.matchAll(/^##\s+(.+)$/gm), (m) => m[1].trim().toLowerCase());
  const seenH2 = new Set();
  for (const h of h2s) {
    check(!seenH2.has(h), `${docRel} contains duplicate H2 heading: "## ${h}"`);
    seenH2.add(h);
  }

  // No retired/stale claims
  for (const [re, label] of BANNED_STALE_PATTERNS) {
    check(!re.test(content), `${docRel} mentions ${label}`);
  }

  // Every concrete backticked repo path must exist on disk
  for (const match of content.matchAll(/`([^`\n]+)`/g)) {
    const token = match[1].trim();
    if (!REPO_PATH_PREFIXES.test(token)) continue;
    if (LOCAL_IGNORED_PREFIXES.test(token)) continue;
    if (/[*<>{}…\s]/.test(token)) continue;
    const clean = token.replace(/\/$/, "");
    check(fs.existsSync(path.join(ROOT, clean)), `${docRel} cites missing repo path: \`${token}\``);
  }
}

// ---------------------------------------------------------------------------
// 6. Tracked Git hook presence & executable bits
// ---------------------------------------------------------------------------
for (const hook of [".githooks/commit-msg", ".githooks/pre-commit"]) {
  const full = path.join(ROOT, hook);
  const exists = fs.existsSync(full);
  check(exists, `tracked git hook missing: ${hook}`);
  if (exists) {
    const mode = fs.statSync(full).mode;
    check((mode & 0o111) !== 0, `tracked git hook is not executable (chmod +x): ${hook}`);
  }
}

if (errors.length > 0) {
  console.error(`Agent invariant check FAILED (${errors.length} issue${errors.length === 1 ? "" : "s"} across ${checks} checks):`);
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log(`Agent invariants OK (${checks} checks passed).`);
