// Render caption text to transparent PNGs with Chromium, for scripts Pillow can't shape (Arabic).
//
//   node scripts/meta-ad-text.mjs <jobs.json>
//
// jobs.json: [{ "out": "a.png", "text": "line1\nline2", "family": "Amiri", "weight": 400, "size": 60,
//               "color": "#fbf4e6", "lineHeight": 1.5, "dir": "rtl" }]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let chromium;
for (const base of [root, path.join(root, "gflow-test/batch")]) {
  try { ({ chromium } = createRequire(path.join(base, "package.json"))("playwright-core")); break; } catch {}
}
const jobs = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const families = [...new Set(jobs.map((j) => `family=${j.family.replace(/ /g, "+")}:wght@${j.weight ?? 400}`))].join("&");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 600 }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?${families}&display=block">
<style>html,body{margin:0;background:transparent} #t{display:inline-block;padding:40px;white-space:pre;text-align:center}</style>
</head><body><div id="t"></div></body></html>`, { waitUntil: "networkidle" });
  for (const j of jobs) {
    await page.evaluate((j) => {
      const el = document.getElementById("t");
      Object.assign(el.style, { fontFamily: `'${j.family}'`, fontWeight: String(j.weight ?? 400), fontSize: `${j.size}px`,
        color: j.color, lineHeight: String(j.lineHeight ?? 1.5), letterSpacing: j.tracking ? `${j.tracking}px` : "normal" });
      el.dir = j.dir ?? "rtl";
      el.textContent = j.text;
    }, j);
    await page.evaluate(() => document.fonts.ready);
    await page.locator("#t").screenshot({ path: j.out, omitBackground: true });
  }
} finally {
  await browser.close().catch(() => {});
}
console.log(`rendered ${jobs.length}`);
