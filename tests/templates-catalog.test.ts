import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { builtInTemplates, TEMPLATE_EDITORIAL_META } from "../src/lib/templates";
import { validateBuiltInTemplate, validateTemplateMeta } from "../src/lib/template-validation";

const ROOT = process.cwd();
const MAX_OPENING_VIDEO_BYTES = 2.5 * 1024 * 1024;

test("built-in template ids are unique", () => {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const tpl of builtInTemplates) {
    if (seen.has(tpl.id)) duplicates.push(tpl.id);
    seen.add(tpl.id);
  }
  assert.deepEqual(duplicates, [], `Duplicate template IDs: ${duplicates.join(", ")}`);
});

test("every built-in template passes schema, taxonomy, contrast, and scene invariants", () => {
  const failures: string[] = [];
  for (const tpl of builtInTemplates) {
    for (const err of validateBuiltInTemplate(tpl)) {
      failures.push(`${tpl.id}: ${err}`);
    }
  }
  assert.deepEqual(failures, [], `Template validation failures:\n${failures.join("\n")}`);
});

test("every built-in template has complete, clean bilingual editorial metadata", () => {
  const failures: string[] = [];
  for (const tpl of builtInTemplates) {
    for (const err of validateTemplateMeta(tpl.id, TEMPLATE_EDITORIAL_META[tpl.id])) {
      failures.push(err);
    }
  }
  assert.deepEqual(failures, [], `Editorial metadata failures:\n${failures.join("\n")}`);
});

test("every built-in template asset exists on disk and opening videos stay <= 2.5 MB", () => {
  const failures: string[] = [];
  for (const tpl of builtInTemplates) {
    const urls = [tpl.videoUrl, tpl.posterUrl, tpl.endPosterUrl, tpl.ambientUrl].filter(
      (u): u is string => Boolean(u && u.startsWith("/")),
    );
    for (const url of urls) {
      const full = path.join(ROOT, "public", url.slice(1));
      if (!fs.existsSync(full)) {
        failures.push(`${tpl.id}: missing public asset ${url}`);
      }
    }
    if (tpl.videoUrl?.endsWith("/opening.mp4")) {
      const videoFull = path.join(ROOT, "public", tpl.videoUrl.slice(1));
      if (fs.existsSync(videoFull)) {
        const size = fs.statSync(videoFull).size;
        if (size > MAX_OPENING_VIDEO_BYTES) {
          failures.push(
            `${tpl.id}: opening.mp4 is ${(size / 1024 / 1024).toFixed(2)} MB (> 2.5 MB limit)`,
          );
        }
      }
      const previewUrl = tpl.videoUrl.replace(/\/opening\.mp4$/, "/preview.mp4");
      const previewFull = path.join(ROOT, "public", previewUrl.slice(1));
      if (!fs.existsSync(previewFull)) {
        failures.push(`${tpl.id}: missing preview loop ${previewUrl}`);
      }
    }
  }
  assert.deepEqual(failures, [], `Asset failures:\n${failures.join("\n")}`);
});

test("reference templates for each layout family are present", () => {
  const byId = new Map(builtInTemplates.map((t) => [t.id, t]));
  assert.equal(byId.get("alhambra")?.family, "doors");
  assert.equal(byId.get("fulla")?.family, "paper");
  assert.equal(byId.get("amalfi")?.family, "paper");
  assert.equal(byId.get("ivory-seal")?.family ?? "envelope", "envelope");
});
