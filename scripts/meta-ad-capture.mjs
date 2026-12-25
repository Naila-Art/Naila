// Capture the live product for a Meta ad: an iPhone-size phone (390x844 CSS @3x = 1170x2532 px)
// opens a template, taps the threshold, then glides through the invitation section by section.
// Frames come from the CDP screencast (sharp, real pixels), not Playwright's low-bitrate video.
//
//   node scripts/meta-ad-capture.mjs <templateId> <outDir> [--lang en|ar] [--base http://localhost:3010]
//
// Writes <outDir>/frames/*.jpg and <outDir>/capture.json (frame timestamps + event timeline).
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
let chromium;
for (const base of [root, path.join(root, "gflow-test/batch")]) {
  try {
    ({ chromium } = createRequire(path.join(base, "package.json"))("playwright-core"));
    break;
  } catch {}
}
if (!chromium) throw new Error("playwright-core not found");

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(k) ? args.splice(args.indexOf(k), 2)[1] : d);
const lang = opt("--lang", "en");
const base = opt("--base", "http://localhost:3010");
const [id, outDir] = args;
if (!id || !outDir) throw new Error("usage: meta-ad-capture.mjs <templateId> <outDir>");
const framesDir = path.join(outDir, "frames");
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });

const W = 390, H = 844, DSF = 3;
const frames = [];
const events = [];
const pendingWrites = [];
const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
try {
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF, isMobile: true, hasTouch: true });
await ctx.addCookies([{ name: "naila_lang", value: lang, url: base }]);
// Strip storefront chrome so only the guest-facing invitation is on screen.
await ctx.addInitScript(([lang]) => {
  try { localStorage.setItem("naila_lang", lang); } catch {}
  const css = `
    [class*="previewRibbon"],[class*="watermark"],[class*="previewDock"],[class*="meta-consent"],
    section[aria-labelledby="template-name"], nextjs-portal, [data-nextjs-toast] { display:none !important; }
    ::-webkit-scrollbar { display:none }`;
  const add = () => {
    const s = document.createElement("style"); s.textContent = css; document.head.appendChild(s);
    const hideMute = () => document.querySelectorAll("main button[aria-label]").forEach((b) => {
      if (/mute|sound|صوت|كتم/i.test(b.getAttribute("aria-label"))) b.style.visibility = "hidden";
    });
    new MutationObserver(hideMute).observe(document.body, { subtree: true, childList: true });
    hideMute();
  };
  if (document.head) add(); else document.addEventListener("DOMContentLoaded", add);
}, [lang]);

const page = await ctx.newPage();
await page.goto(`${base}/t/${id}?m=none`, { waitUntil: "networkidle", timeout: 120000 });
// Let the opening video buffer fully so the door motion is smooth on capture.
await page.evaluate(async () => {
  const v = document.querySelector("main video");
  if (!v) return;
  v.preload = "auto";
  await new Promise((r) => (v.readyState >= 4 ? r() : (v.addEventListener("canplaythrough", r, { once: true }), setTimeout(r, 8000))));
});
// The storefront preview stubs RSVP & wishes ("Replies open once live"); show them as a guest sees them.
await page.evaluate((lang) => {
  const cls = (name) => {
    for (const sheet of document.styleSheets) {
      let rules; try { rules = sheet.cssRules; } catch { continue; }
      for (const r of rules) {
        const m = r.selectorText?.match(new RegExp(`\\.(doors_${name}__[\\w-]+)`));
        if (m) return m[1];
      }
    }
    return "";
  };
  const ar = lang === "ar";
  const T = ar
    ? { yes: "أكيد جاي", no: "معلش مش هقدر", wish: "ألف مبروك! مستنيين اليوم ده بفارغ الصبر ♡", send: "إرسال" }
    : { yes: "Yes, I'll be there", no: "Sorry, I can't make it", wish: "Mabrouk! We can't wait to celebrate with you ♡", send: "Send" };
  const stubs = [...document.querySelectorAll("main section p")].filter((p) => /once the invitation is live|بعد تفعيل الدعوة/.test(p.textContent));
  stubs.forEach((p, i) => {
    const d = document.createElement("div");
    if (i === 0) {
      d.className = cls("rsvpButtons");
      d.innerHTML = `<span class="${cls("archButton")}">${T.yes}</span><span class="${cls("outlineButton")}">${T.no}</span>`;
    } else {
      d.className = cls("form");
      d.style.margin = "0 auto";
      d.innerHTML = `<div class="${cls("textarea")}" style="min-height:5.2rem">${T.wish}</div><span class="${cls("archButton")}" style="justify-self:center">${T.send}</span>`;
    }
    p.replaceWith(d);
  });
}, lang);
await page.waitForTimeout(1200);

const cdp = await ctx.newCDPSession(page);
let n = 0;
let live = true;
cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
  if (!live) return void cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  const file = `f${String(n++).padStart(5, "0")}.jpg`;
  frames.push({ file, t: metadata.timestamp });
  pendingWrites.push(fs.promises.writeFile(path.join(framesDir, file), Buffer.from(data, "base64")));
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
});
const mark = (name, extra = {}) => events.push({ name, t: Date.now() / 1000, ...extra });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1170, maxHeight: 2532, everyNthFrame: 1 });
mark("start");
await page.waitForTimeout(1300);

const btn = page.locator("main button").first();
const box = await btn.boundingBox();
mark("tap", { x: (box.x + box.width / 2) / W, y: (box.y + box.height / 2) / H });
await btn.tap();

// Wait for the page to unlock (stage "open"); the product's own door-synced scroll starts the letter rising.
await page.waitForFunction(() => document.documentElement.style.overflow === "", null, { timeout: 30000, polling: 50 });
mark("open");
await page.waitForTimeout(1200);

// Take over mid-motion with one continuous scroll to the farewell. Heavy pages (the stationery family)
// can't paint a live scroll smoothly, so from here every frame is placed exactly: set the scroll for
// frame i of a 30 fps timeline, wait for paint, screenshot. Smooth on any page, however slow it renders.
const FPS = 30;
const info = await page.evaluate(async () => {
  const want = [/counting down|باقي على الفرح/i, /the evening|برنامج الليلة/i, /will you join|هتشرفنا/i, /wishes|تهنئة/i, /location|اللوكيشن/i];
  const heads = [...document.querySelectorAll("main h2")];
  const marks = want.map((re) => heads.find((e) => re.test(e.textContent))).filter(Boolean)
    .map((h) => ({ label: h.textContent.trim(), y: h.getBoundingClientRect().top + scrollY }));
  const y0 = scrollY; await new Promise((r) => setTimeout(r, 120)); const v0 = Math.max(0, (scrollY - y0) / 0.12);
  window.dispatchEvent(new WheelEvent("wheel")); // the product's autoscroll yields to the guest
  return { marks, v0, y: scrollY, vh: innerHeight, max: document.documentElement.scrollHeight - innerHeight };
});
live = false;
await cdp.send("Page.stopScreencast");
const T = Date.now() / 1000;
mark("takeover");

// The motion: pick up the product's speed, ease to a cruise, then a fixed ease-out onto the farewell.
const cruise = Math.min(190, Math.max(140, (info.max - info.y) / 14));
const RAMP_OUT = 380;
const ys = [];
{
  let y = info.y, t = 0, settle = null;
  while (true) {
    t += 1 / FPS;
    if (!settle) {
      const k = Math.min(1, t / 1.6), sm = k * k * (3 - 2 * k);
      const v = info.v0 + (cruise - info.v0) * sm;
      if (info.max - y <= RAMP_OUT) settle = { y, r: info.max - y, T: (2 * (info.max - y)) / v, t };
      else y += v / FPS;
    }
    if (settle) {
      const u = Math.min(1, (t - settle.t) / settle.T);
      y = settle.y + settle.r * (1 - (1 - u) * (1 - u));
    }
    ys.push(y);
    if (settle && t - settle.t >= settle.T) break;
  }
}
const shoot = async (tAt) => {
  const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 92, fromSurface: true });
  const file = `f${String(n++).padStart(5, "0")}.jpg`;
  frames.push({ file, t: tAt });
  pendingWrites.push(fs.promises.writeFile(path.join(framesDir, file), Buffer.from(data, "base64")));
};
const seen = new Set();
for (let i = 0; i < ys.length; i++) {
  await page.evaluate((y) => new Promise((r) => { window.scrollTo(0, y); requestAnimationFrame(() => requestAnimationFrame(r)); }), ys[i]);
  const tAt = T + (i + 1) / FPS;
  for (const m of info.marks) if (!seen.has(m.label) && m.y - ys[i] < info.vh * 0.62) { seen.add(m.label); events.push({ name: "section", label: m.label, t: tAt }); }
  await shoot(tAt);
}
const settledT = T + ys.length / FPS;
events.push({ name: "settled", t: settledT, v0: info.v0, cruise });
// Hold on the farewell at real speed so its own animation plays naturally.
const h0 = Date.now();
for (let j = 1; j <= Math.round(2.6 * FPS); j++) {
  const wait = h0 + (j * 1000) / FPS - Date.now();
  if (wait > 0) await page.waitForTimeout(wait);
  await shoot(settledT + j / FPS);
}
events.push({ name: "end", t: settledT + 2.6 });
await page.waitForTimeout(300);
await Promise.all(pendingWrites);
} finally {
  await browser.close().catch(() => {});
}

fs.writeFileSync(path.join(outDir, "capture.json"), JSON.stringify({ id, lang, size: [1170, 2532], frames, events }, null, 1));
const span = frames.at(-1).t - frames[0].t;
console.log(JSON.stringify({ id, frames: frames.length, seconds: +span.toFixed(1), fps: +(frames.length / span).toFixed(1) }));
