import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { t } from "../src/lib/i18n";
import {
  validateCopyString,
  validatePromptPack,
  ZERO_TEXT_BAN_LINE,
} from "../src/lib/template-validation";

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("i18n strings have ar/en parity and obey copy rules (no emoji, no exclamation marks)", () => {
  const ar = t("ar");
  const en = t("en");
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());

  const failures: string[] = [];
  for (const [lang, dict] of [
    ["ar", ar],
    ["en", en],
  ] as const) {
    for (const [key, value] of Object.entries(dict)) {
      failures.push(...validateCopyString(`i18n.${lang}.${key}`, value));
    }
  }
  assert.deepEqual(failures, [], `i18n copy violations:\n${failures.join("\n")}`);
});

test("invitation letter places Location strictly after Countdown, RSVP, and Wishes in every family", () => {
  for (const file of [
    "src/components/families/DoorsInvitation.tsx",
    "src/components/Invitation.tsx",
  ]) {
    const src = read(file);
    const articleStart = src.indexOf("<article");
    const articleEnd = src.indexOf("</article>", articleStart);
    assert.ok(articleStart !== -1 && articleEnd !== -1, `${file}: missing <article> letter`);
    const letter = src.slice(articleStart, articleEnd);

    const countdownIdx = letter.indexOf("s.countdown");
    const rsvpIdx = letter.indexOf("s.rsvpTitle");
    const wishesIdx = letter.indexOf("s.wishesTitle");
    const locationIdx = letter.indexOf("s.location");

    assert.ok(countdownIdx !== -1, `${file}: missing countdown section`);
    assert.ok(rsvpIdx !== -1, `${file}: missing RSVP section`);
    assert.ok(wishesIdx !== -1, `${file}: missing wishes section`);
    assert.ok(locationIdx !== -1, `${file}: missing location section`);
    assert.ok(
      countdownIdx < rsvpIdx && rsvpIdx < wishesIdx && wishesIdx < locationIdx,
      `${file}: expected section order countdown < rsvp < wishes < location`,
    );

    const afterLocation = letter.slice(locationIdx);
    assert.equal(
      afterLocation.indexOf("<section"),
      -1,
      `${file}: Location must be the final <section> inside the letter`,
    );
  }
});

test("open-tracking POST runs inside tap handler and reduced motion + VIDEO_MAX_MS fallback exist", () => {
  for (const file of [
    "src/components/families/DoorsInvitation.tsx",
    "src/components/Invitation.tsx",
  ]) {
    const src = read(file);
    assert.match(src, /const VIDEO_MAX_MS\s*=\s*\d+/, `${file}: missing VIDEO_MAX_MS safety fallback`);
    const openFnIdx = src.indexOf("const open =");
    const openFetchIdx = src.indexOf("/open`");
    assert.ok(openFnIdx !== -1 && openFetchIdx > openFnIdx, `${file}: open-tracking POST must run inside open()`);
  }
  const doorsSrc = read("src/components/families/DoorsInvitation.tsx");
  assert.match(doorsSrc, /prefers-reduced-motion:\s*reduce/, "DoorsInvitation must honor prefers-reduced-motion");
});

test("doors.module.css pairs SVG transform-origin with transform-box: fill-box", () => {
  const css = read("src/components/families/doors.module.css");
  for (const selector of [".medallionStar", ".ringPulse"]) {
    const match = css.match(new RegExp(`\\${selector}\\s*\\{([^}]*)\\}`));
    assert.ok(match, `doors.module.css: missing ${selector} rule`);
    const body = match[1];
    assert.match(body, /transform-origin\s*:/, `${selector}: expected transform-origin`);
    assert.match(
      body,
      /transform-box\s*:\s*fill-box/,
      `${selector}: SVG transforms with transform-origin MUST set transform-box: fill-box or they orbit off-center`,
    );
  }
});

test("doors.module.css resets letter-spacing: 0 in Arabic for every tracked uppercase label", () => {
  const css = read("src/components/families/doors.module.css");
  const ruleRe = /([^{}@]+)\{([^{}]+)\}/g;
  const trackedClasses = new Set<string>();

  for (const match of css.matchAll(ruleRe)) {
    const selector = match[1].trim();
    const body = match[2];
    if (selector.includes('data-lang="ar"')) continue;
    if (/text-transform\s*:\s*uppercase/.test(body) && /letter-spacing\s*:\s*0?\.[1-9]/.test(body)) {
      for (const cls of selector.match(/\.[a-zA-Z0-9_-]+/g) ?? []) {
        if (cls !== ".page") trackedClasses.add(cls);
      }
    }
  }

  assert.ok(trackedClasses.size > 0, "expected tracked uppercase classes in doors.module.css");
  const missingOverrides: string[] = [];
  for (const cls of trackedClasses) {
    const arRuleRe = new RegExp(`\\[data-lang="ar"\\][^\\{]*\\${cls}\\b[^\\{]*\\{([^}]*)\\}`, "g");
    const matches = Array.from(css.matchAll(arRuleRe));
    if (!matches.some((m) => /letter-spacing\s*:\s*0\b/.test(m[1]))) {
      missingOverrides.push(cls);
    }
  }
  assert.deepEqual(
    missingOverrides,
    [],
    `Tracked uppercase classes missing [data-lang="ar"] letter-spacing: 0 override: ${missingOverrides.join(", ")}`,
  );
});

test("reduced-motion media queries and self-hosted + Google fonts match disk and site-document.tsx", () => {
  const globals = read("src/app/globals.css");
  const doorsCss = read("src/components/families/doors.module.css");
  const doc = read("src/app/site-document.tsx");

  assert.match(globals, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(doorsCss, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);

  // Every local .woff2 declared in globals.css or preloaded in site-document.tsx must exist on disk.
  const fontUrls = new Set([
    ...Array.from(globals.matchAll(/url\("(\/fonts\/[^"]+\.woff2)"\)/g), (m) => m[1]),
    ...Array.from(doc.matchAll(/href="(\/fonts\/[^"]+\.woff2)"/g), (m) => m[1]),
  ]);
  assert.ok(fontUrls.size >= 4, "expected self-hosted Libre Caslon Condensed woff2 fonts");
  for (const url of fontUrls) {
    assert.ok(fs.existsSync(path.join(ROOT, "public", url.slice(1))), `Missing font file: public${url}`);
  }

  // Every Google font referenced in globals.css / doors.module.css must be requested in site-document.tsx.
  for (const family of ["Amiri", "Noto+Kufi+Arabic", "Instrument+Sans", "Aref+Ruqaa"]) {
    assert.ok(doc.includes(family), `site-document.tsx must load Google Font family "${family}"`);
  }
});

test("validatePromptPack accepts valid Alhambra prompts and catches every non-negotiable violation", () => {
  const valid = {
    startPrompt: `Strict 9:16 vertical mobile composition with dead-center architectural symmetry, photographed on a 50mm cinema prime lens at f/2.8. Monumental closed double doors of aged cedarwood, leaving a calm, uncluttered shadowed wood centerpiece with clean negative space for a tap-to-open overlay. ${ZERO_TEXT_BAN_LINE}`,
    endPrompt: `Strict 9:16 vertical mobile composition matching the exact 50mm camera axis, carved stucco arch framing, and twilight lighting. The cedarwood double doors stand fully swung inward along both edges, leaving the calm central sky and glassy water reflection completely clear and uncluttered for web typography. ${ZERO_TEXT_BAN_LINE}`,
    motionPrompt:
      "Single continuous cinematic take from start frame to end frame. 0.0s to 1.0s: Poised stillness. 1.0s to 4.0s: Without any hands visible, the doors swing inward. 4.0s to 5.6s: The camera settles into serene stillness. Audio: Soft muted heavy-wood creak; no speech, no music. Strictly no text, no letters, no numbers, no hands, no sudden cuts.",
  };
  assert.deepEqual(validatePromptPack(valid), []);

  // Missing zero-text ban line
  assert.ok(
    validatePromptPack({ ...valid, startPrompt: valid.startPrompt.replace(ZERO_TEXT_BAN_LINE, "") }).length > 0,
  );
  // Naming Veo
  assert.ok(
    validatePromptPack({ ...valid, motionPrompt: `Veo 3.1 shot. ${valid.motionPrompt}` }).some((e) =>
      e.includes("Veo"),
    ),
  );
  // Depicting a couple / hands
  assert.ok(
    validatePromptPack({ ...valid, endPrompt: `A bride and groom stand in the arch. ${valid.endPrompt}` }).some((e) =>
      e.includes("bride"),
    ),
  );
  // Missing no speech / no music in Audio
  assert.ok(
    validatePromptPack({
      ...valid,
      motionPrompt: valid.motionPrompt.replace("no speech, no music", "soft romantic violin"),
    }).some((e) => e.includes("no speech")),
  );
});
