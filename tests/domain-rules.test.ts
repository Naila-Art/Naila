import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_PRICING,
  NAMES_LIMIT,
  hasNamedGuests,
  isSelfServe,
  packageFeatures,
  parsePricing,
  priceOf,
  withDefaults,
} from "../src/lib/pricing";
import { guestKey, normalizePhone, parseCsv, parseSheet, toCsv } from "../src/lib/guests";
import { normalizeSlug, slugProblem } from "../src/lib/slug";
import { SAMPLES, isSampleSlug, sampleLink } from "../src/lib/samples";
import { fillPersonalText, formatArabicNumber } from "../src/lib/text";
import { hasTrackableReferrer } from "../src/lib/storefront-analytics";
import { mediaPath, sniff } from "../src/lib/media";

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("pricing & package feature matrix matches product rules", () => {
  assert.equal(isSelfServe(1), true);
  assert.equal(isSelfServe(2), true);
  assert.equal(isSelfServe(3), true);
  assert.equal(isSelfServe(4), false);

  assert.equal(hasNamedGuests(1), false);
  assert.equal(hasNamedGuests(2), false);
  assert.equal(hasNamedGuests(3), true);
  assert.equal(hasNamedGuests(4), true);

  // Package 1: base music & maps, no wishes/rsvp/customMusic/named guests unless music addon added.
  assert.deepEqual(packageFeatures(1), {
    wishes: false,
    music: true,
    customMusic: false,
    maps: true,
    rsvp: false,
    namesLimit: 0,
  });
  assert.equal(packageFeatures(1, { customMusic: true }).customMusic, true);
  assert.equal(priceOf(DEFAULT_PRICING, 1), 300);
  assert.equal(priceOf(DEFAULT_PRICING, 1, { customMusic: true }), 400);

  // Package 2: wishes + rsvp + customMusic, no named guests.
  assert.deepEqual(packageFeatures(2), {
    wishes: true,
    music: true,
    customMusic: true,
    maps: true,
    rsvp: true,
    namesLimit: 0,
  });
  // Packages 3-4: all features + named guests up to NAMES_LIMIT.
  assert.equal(packageFeatures(3).namesLimit, NAMES_LIMIT);
  assert.equal(packageFeatures(4).namesLimit, NAMES_LIMIT);

  // Legacy wording migration ("معزوم" -> "ضيف") + parsePricing round-trip.
  const migrated = withDefaults({
    packages: DEFAULT_PRICING.packages.map((p) =>
      p.id === 2 ? { ...p, points: ["المعازيم يبعتوا تهاني"] } : p,
    ),
  });
  assert.equal(migrated.packages[1].points[0], "الضيوف يبعتوا تهاني");
  assert.equal(parsePricing(DEFAULT_PRICING).ok, true);
});

test("guest import/export rules: headers, headerless column layouts, Egyptian phone normalization, dedup, CSV BOM & formula neutralization", () => {
  // Phone normalization: Egyptian leading 0, Excel-dropped 0, Arabic-Indic digits, invalid rejected.
  assert.equal(normalizePhone("01001234567"), "+201001234567");
  assert.equal(normalizePhone(1001234567), "+201001234567");
  assert.equal(normalizePhone("٠١٢٣٤٥٦٧٨٩٠"), "+201234567890");
  assert.equal(normalizePhone("01900000000"), null); // invalid Egyptian operator prefix
  assert.equal(normalizePhone("abc"), null);

  // Arabic & English headers
  const withArHeaders = parseSheet([
    ["اللقب", "الاسم", "رقم الموبايل", "رسالة خاصة"],
    ["أستاذ", "كريم", "01001234567", "مستنيينك"],
    ["مدام", "نور", "01001234567", ""], // shared phone with different name -> NOT a duplicate
    ["أستاذ", "كريم", "01001234567", ""], // same title + name + phone -> duplicate
  ]);
  assert.equal(withArHeaders.length, 3);
  assert.equal(withArHeaders[0].phone, "+201001234567");
  assert.equal(withArHeaders[0].message, "مستنيينك");
  assert.equal(withArHeaders[1].duplicate, undefined);
  assert.equal(withArHeaders[2].duplicate, true);
  assert.notEqual(guestKey(withArHeaders[0]), guestKey(withArHeaders[1]));

  // Headerless layouts: 4, 3, 2 columns
  const fourCol = parseSheet([["دكتور", "طارق", "1001234567", "أهلاً"]]);
  assert.equal(fourCol[0].title, "دكتور");
  assert.equal(fourCol[0].name, "طارق");
  assert.equal(fourCol[0].message, "أهلاً");

  const threeCol = parseSheet([["Mr.", "Karim", "01112345678"]]);
  assert.equal(threeCol[0].title, "Mr.");
  assert.equal(threeCol[0].name, "Karim");

  const twoCol = parseSheet([["Salma", "01512345678"]]);
  assert.equal(twoCol[0].title, undefined);
  assert.equal(twoCol[0].name, "Salma");
  assert.equal(twoCol[0].phone, "+201512345678");

  // Preserves exact 1-based Excel row numbers when blank rows are interspersed
  const withBlanks = parseSheet([
    ["", ""],
    ["الاسم", "الموبايل"],
    ["", ""],
    ["أحمد", "01001234567"],
    ["", ""],
    ["سارة", "01112345678"],
  ]);
  assert.deepEqual(
    withBlanks.map((g) => ({ row: g.row, name: g.name })),
    [
      { row: 4, name: "أحمد" },
      { row: 6, name: "سارة" },
    ],
  );

  // CSV parser handles BOM + semicolons
  assert.deepEqual(parseCsv("\uFEFFname;phone\r\nOmar;01001234567"), [
    ["name", "phone"],
    ["Omar", "01001234567"],
  ]);

  // CSV export: UTF-8 BOM + formula injection neutralized while keeping +20 phone untouched
  const csv = toCsv([
    ["=CMD()", "+201001234567", "-1+1", "@SUM(A1)", "+EVIL()"],
  ]);
  assert.equal(csv.startsWith("\uFEFF"), true);
  assert.equal(csv.slice(1), "'=CMD(),+201001234567,'-1+1,'@SUM(A1),'+EVIL()");
});

test("slug, samples, and bilingual text helpers enforce product invariants", () => {
  assert.equal(normalizeSlug("  Omar & Salma  "), "omar-&-salma");
  assert.equal(slugProblem("omar-salma"), null);
  assert.equal(slugProblem("ab"), "slug_short");
  assert.equal(slugProblem("admin"), "slug_reserved");
  assert.equal(slugProblem("sample-9"), "slug_reserved");

  assert.deepEqual(
    SAMPLES.map((s) => s.packageId),
    [1, 2, 3, 4],
  );
  assert.equal(isSampleSlug("sample-1"), true);
  assert.equal(sampleLink(1), "/i/sample-1");
  assert.match(sampleLink(3), /^\/i\/sample-3\/.+$/);
  assert.match(sampleLink(4), /^\/i\/sample-4\/.+$/);

  assert.equal(fillPersonalText("Welcome {title} {name}", { name: "Karim" }), "Welcome Karim");
  assert.equal(fillPersonalText("يا {اللقب} {الاسم}", { title: "أستاذ", name: "محمود" }), "يا أستاذ محمود");
  assert.equal(formatArabicNumber(1000), "١٠٠٠");
  assert.equal(formatArabicNumber(10000), "١٠\u202f٠٠٠");
});

test("storefront analytics stay strictly isolated from private routes and referrers", () => {
  // Referrer filtering
  assert.equal(hasTrackableReferrer("", "naila.mavoid.com"), true);
  assert.equal(hasTrackableReferrer("https://instagram.com/p/123", "naila.mavoid.com"), true);
  assert.equal(hasTrackableReferrer("https://naila.mavoid.com/", "naila.mavoid.com"), true);
  assert.equal(hasTrackableReferrer("https://naila.mavoid.com/ar/t/alhambra", "naila.mavoid.com"), true);
  assert.equal(hasTrackableReferrer("https://naila.mavoid.com/samples", "naila.mavoid.com"), true);
  // Private same-origin referrers must be blocked
  assert.equal(hasTrackableReferrer("https://naila.mavoid.com/i/omar-salma/tok", "naila.mavoid.com"), false);
  assert.equal(hasTrackableReferrer("https://naila.mavoid.com/c/secret123", "naila.mavoid.com"), false);
  assert.equal(hasTrackableReferrer("https://naila.mavoid.com/order/secret123", "naila.mavoid.com"), false);
  assert.equal(hasTrackableReferrer("https://naila.mavoid.com/admin/orders", "naila.mavoid.com"), false);
  assert.equal(hasTrackableReferrer("https://naila.mavoid.com/create", "naila.mavoid.com"), false);

  // Separate root layouts enforce full document reload across tracked/untracked boundary
  assert.equal(fs.existsSync(path.join(ROOT, "src/app/layout.tsx")), false);
  assert.equal(fs.existsSync(path.join(ROOT, "src/app/(storefront)/layout.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "src/app/(untracked)/layout.tsx")), true);
  const untrackedLayout = read("src/app/(untracked)/layout.tsx");
  assert.doesNotMatch(untrackedLayout, /Clarity|GoogleTag|MetaConsent|MetaPixel/);
});

test("db/schema.sql defines every Collection in src/lib/db.ts, and media sniff/path checks hold", () => {
  const dbSrc = read("src/lib/db.ts");
  const schema = read("db/schema.sql");
  const collectionsMatch = dbSrc.match(/const COLLECTIONS: readonly Collection\[\] = \[([\s\S]*?)\];/);
  assert.ok(collectionsMatch, "Could not locate COLLECTIONS array in src/lib/db.ts");
  const collections = Array.from(collectionsMatch[1].matchAll(/"([a-z_]+)"/g), (m) => m[1]);
  assert.ok(collections.length >= 10);
  for (const col of collections) {
    assert.ok(schema.includes(`'${col}'`), `db/schema.sql is missing collection table '${col}'`);
  }

  // Magic-byte sniffing (never trust file extension)
  assert.equal(sniff(new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32, 0])), "mp4");
  assert.equal(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), "jpg");
  assert.equal(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png");
  assert.equal(sniff(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])), "webp");
  assert.equal(sniff(new Uint8Array([0x49, 0x44, 0x33, 0x03])), "mp3");
  assert.equal(sniff(new Uint8Array([0x3c, 0x73, 0x76, 0x67, 0x3e])), null);

  // Local media path traversal protection
  assert.equal(mediaPath(["..", "store.json"]), null);
  assert.equal(mediaPath(["templates", "tpl_0123456789", "opening.mp4"]) !== null, true);
});
