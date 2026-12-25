#!/usr/bin/env python3
"""
Compose a 9:16 Meta ad from a meta-ad-capture.mjs capture.

The live invitation floats as a phone over the template's own blurred scenery, swells to
full-bleed for the door opening and the farewell, and is captioned section by section in
the brand serif. Ends on the Naila card. Audio: the template's opening sound under a
public-domain piece from public/music (see public/music/CREDITS.txt).

    python3 scripts/meta-ad-compose.py <templateId> [--work recordings/meta-ads/work] [--out recordings/meta-ads]

Reads scripts/meta-ads.json for copy and music. One ffmpeg encode at a time.
"""
from __future__ import annotations

import bisect
import fcntl
import json
import math
import random
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
W, H, FPS = 1080, 1920, 30
SRC_W, SRC_H = 1170, 2532
FONT_DIR = ROOT / "recordings/meta-ads/fonts"
# Playfair Display (OFL): high-contrast and bridal, but open enough to read at phone size.
SERIF = str(FONT_DIR / "Playfair-Regular.ttf")
SERIF_MEDIUM = str(FONT_DIR / "Playfair-Medium.ttf")
ITALIC = str(FONT_DIR / "Playfair-Italic.ttf")

# Framed phone: screen rect, bezel and corner radius.
CARD_W = 620
CARD_H = round(CARD_W * SRC_H / SRC_W)
CARD_X = (W - CARD_W) // 2
CARD_Y = 560
BEZEL, RADIUS = 15, 50
TEXT_FLOOR = CARD_Y - BEZEL - 44  # captions always end this far above the phone
TEXT_TOP = 236
FULL_H = W * SRC_H / SRC_W
FULL = (0.0, (H - FULL_H) / 2, float(W), FULL_H)
FULL_LOW = (0.0, H - FULL_H, float(W), FULL_H)  # farewell: keep the signature at the bottom in frame
FRAMED = (float(CARD_X), float(CARD_Y), float(CARD_W), float(CARD_H))

CAPTION_KEYS = [("countdown", r"count|باقي على الفرح"), ("evening", r"evening|برنامج الليلة"), ("rsvp", r"join|هتشرفنا"),
                ("wishes", r"wish|تهنئة"), ("location", r"location|اللوكيشن")]
BBOX: dict[int, tuple] = {}
ALPHA_CH: dict[int, Image.Image] = {}
_ALPHA_LUTS: dict[int, list[int]] = {}


def _alpha_lut(alpha: float) -> list[int]:
    """Quantized 256-entry alpha scaling LUT (avoids per-frame Python lambda callbacks in Pillow)."""
    q = max(0, min(255, round(alpha * 255)))
    lut = _ALPHA_LUTS.get(q)
    if lut is None:
        scale = q / 255.0
        lut = [round(i * scale) for i in range(256)]
        _ALPHA_LUTS[q] = lut
    return lut


def _take_lock():
    """Block until no other meta-ad-compose run is encoding (matches scripts/template-assets.py)."""
    f = open(Path(tempfile.gettempdir()) / "naila-meta-ad-compose.lock", "w")
    fcntl.flock(f, fcntl.LOCK_EX)
    return f


def vis(layer: Image.Image) -> tuple[int, int]:
    """Visible (ink) top and height of a text layer."""
    if id(layer) not in BBOX:
        b = layer.getchannel("A").getbbox()
        BBOX[id(layer)] = (b[1], b[3] - b[1])
    return BBOX[id(layer)]


def put_at(canvas, layer, ink_top, alpha, rise=0.0):
    top, _ = vis(layer)
    put(canvas, layer, W / 2, ink_top - top, alpha, rise)


def put_in_zone(canvas, layer, z0, z1, alpha, rise=0.0):
    _, h = vis(layer)
    put_at(canvas, layer, z0 + max(0, (z1 - z0 - h) / 2), alpha, rise)


def ease(x: float) -> float:
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x) if x < 1 else 1.0


def ease_io(x: float) -> float:
    x = min(1.0, max(0.0, x))
    return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


def lerp(a, b, k):
    return a + (b - a) * k


def hex_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def template_info(tid: str) -> dict:
    src = (ROOT / "src/lib/template-catalog.ts").read_text()
    m = re.search(r'\{\s*id: "%s",(.*?)\n  \},' % re.escape(tid), src, re.S)
    if not m:
        sys.exit(f"template {tid} not in catalog")
    body = m.group(1)
    get = lambda k: re.search(r'%s: "([^"]+)"' % k, body).group(1)
    accent = re.search(r'accent: "(#[0-9a-fA-F]{6})"', body).group(1)
    reveal = re.search(r"revealAtMs: (\d+)", body)
    sky = re.search(r"skyTop: ([\d.]+)", body)
    return {
        "name": json.loads('"%s"' % get("name")),
        "video": ROOT / "public" / get("videoUrl").lstrip("/"),
        "ambient": ROOT / "public" / get("ambientUrl").lstrip("/"),
        "end": ROOT / "public" / get("endPosterUrl").lstrip("/"),
        "accent": hex_rgb(accent),
        # Mirrors DoorsInvitation: names reveal at max(2400, revealAtMs - 450) ms after the tap.
        "skyTop": float(sky.group(1)) if sky else 30.0,
        "reveal": max(2.4, (int(reveal.group(1)) if reveal else 3800) / 1000 - 0.45),
    }


# ---------- text ----------

def text_layer(lines: list[str], font: ImageFont.FreeTypeFont, fill, tracking=0.0, leading=1.18, shadow=True) -> Image.Image:
    """Centered multi-line text on a transparent layer, with a soft legibility shadow."""
    asc, desc = font.getmetrics()
    lh = round((asc + desc) * leading)

    def width(s):
        if not tracking:
            return font.getlength(s)
        return sum(font.getlength(c) for c in s) + tracking * (len(s) - 1)

    tw = int(max(width(l) for l in lines)) + 80
    th = lh * len(lines) + 80
    img = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for i, line in enumerate(lines):
        x = (tw - width(line)) / 2
        y = 40 + i * lh
        if tracking:
            for c in line:
                d.text((x, y), c, font=font, fill=fill)
                x += font.getlength(c) + tracking
        else:
            d.text((x, y), line, font=font, fill=fill)
    return add_shadow(img) if shadow else img


def add_shadow(img: Image.Image) -> Image.Image:
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    sh.putalpha(img.getchannel("A").point(lambda a: a * 0.55).filter(ImageFilter.GaussianBlur(16)))
    out = Image.new("RGBA", img.size, (0, 0, 0, 0))
    out.alpha_composite(sh, (0, 6))
    out.alpha_composite(img)
    return out


class ChromiumText:
    """Arabic captions: Pillow here has no libraqm, so Chromium shapes and renders them to PNGs in one batch."""

    STYLE = {  # role -> (family, weight, size, line-height)
        "hook": ("Amiri", 700, 68, 1.6), "cap": ("Amiri", 700, 60, 1.6), "tag": ("Amiri", 400, 62, 1.6),
        "cta": ("Amiri", 700, 40, 1.2), "foot": ("Amiri", 400, 28, 1.3),
    }

    def __init__(self, tmp: Path):
        self.tmp = tmp
        tmp.mkdir(parents=True, exist_ok=True)

    def render(self, specs: list[tuple[str, str, str]]) -> dict[tuple[str, str], Image.Image]:
        jobs = []
        for i, (text, role, color) in enumerate(specs):
            fam, wt, size, lh = self.STYLE[role]
            jobs.append({"out": str(self.tmp / f"t{i}.png"), "text": text, "family": fam, "weight": wt, "size": size,
                         "lineHeight": lh, "color": color, "dir": "rtl"})
        (self.tmp / "jobs.json").write_text(json.dumps(jobs, ensure_ascii=False))
        subprocess.run(["node", str(ROOT / "scripts/meta-ad-text.mjs"), str(self.tmp / "jobs.json")], check=True)
        return {(t, r): Image.open(j["out"]).convert("RGBA") for (t, r, _), j in zip(specs, jobs)}


def put(canvas: Image.Image, layer: Image.Image, cx: float, top: float, alpha: float, rise=0.0):
    if alpha <= 0.01:
        return
    if alpha < 1:
        lid = id(layer)
        base_alpha = ALPHA_CH.get(lid)
        if base_alpha is None:
            base_alpha = layer.getchannel("A")
            ALPHA_CH[lid] = base_alpha
        layer = layer.copy()
        layer.putalpha(base_alpha.point(_alpha_lut(alpha)))
    canvas.alpha_composite(layer, (round(cx - layer.width / 2), round(top + rise)))


def fade_window(t, a, b, fin=0.55, fout=0.45):
    """Opacity and rise for something shown during [a, b)."""
    if t < a or t >= b + fout:
        return 0.0, 0.0
    k_in = ease((t - a) / fin)
    k_out = 1 - ease((t - b) / fout) if t >= b else 1.0
    return k_in * k_out, (1 - k_in) * 22


# ---------- scenery ----------

class Scenery:
    def __init__(self, ambient: Path, accent, duration: float):
        im = Image.open(ambient).convert("RGB")
        bw, bh = int(W * 1.14), int(H * 1.14)
        s = max(bw / im.width, bh / im.height)
        im = im.resize((math.ceil(im.width * s), math.ceil(im.height * s)), Image.LANCZOS)
        im = im.crop(((im.width - bw) // 2, (im.height - bh) // 2, (im.width - bw) // 2 + bw, (im.height - bh) // 2 + bh))
        im = im.filter(ImageFilter.GaussianBlur(22))
        shade = Image.new("RGB", im.size, (12, 9, 7))
        self.bg = Image.blend(im, shade, 0.42).convert("RGBA")
        # Top & bottom falloff so captions always read.
        grad = Image.new("L", (1, bh))
        for y in range(bh):
            v = y / bh
            grad.putpixel((0, y), int(150 * max(0, 1 - v / 0.34) ** 1.6 + 120 * max(0, (v - 0.8) / 0.2) ** 2))
        dark = Image.new("RGBA", (bw, bh), (8, 6, 5, 255))
        dark.putalpha(grad.resize((bw, bh)))
        self.bg.alpha_composite(dark)
        self.duration = duration
        rnd = random.Random(7)
        warm = tuple(min(255, int(c * 0.5 + 150)) for c in accent)
        self.motes = []
        for _ in range(34):
            r = rnd.choice([3, 4, 5, 7, 9, 12, 16])
            self.motes.append({
                "x": rnd.uniform(0, W), "y": rnd.uniform(0, H), "r": r, "v": rnd.uniform(10, 34),
                "sway": rnd.uniform(6, 22), "ph": rnd.uniform(0, 6.28), "a": rnd.uniform(0.12, 0.5) * (0.6 if r > 9 else 1),
                "tw": rnd.uniform(0.4, 1.1),
            })
        self.sprites = {}
        self.sprite_alphas = {}
        for r in {m["r"] for m in self.motes}:
            size = r * 6
            sp = Image.new("RGBA", (size, size), warm + (0,))
            a = Image.new("L", (size, size), 0)
            ImageDraw.Draw(a).ellipse((size / 2 - r, size / 2 - r, size / 2 + r, size / 2 + r), fill=255)
            blurred = a.filter(ImageFilter.GaussianBlur(r * 0.9))
            sp.putalpha(blurred)
            self.sprites[r] = sp
            self.sprite_alphas[r] = blurred

    def frame(self, t: float) -> Image.Image:
        k = t / self.duration
        ox = round(lerp(0.02, 0.10, k) * W)
        oy = round(lerp(0.10, 0.04, k) * H)
        c = self.bg.crop((ox, oy, ox + W, oy + H))
        for m in self.motes:
            y = (m["y"] - m["v"] * t) % (H + 80) - 40
            x = m["x"] + math.sin(t * 0.5 + m["ph"]) * m["sway"]
            a = m["a"] * (0.65 + 0.35 * math.sin(t * m["tw"] * 2 + m["ph"]))
            r = m["r"]
            sp = self.sprites[r]
            if a < 1:
                sp = sp.copy()
                sp.putalpha(self.sprite_alphas[r].point(_alpha_lut(a)))
            c.alpha_composite(sp, (round(x - sp.width / 2), round(y - sp.height / 2)))
        return c


# ---------- the phone ----------

def rounded_mask(w: int, h: int, r: float) -> Image.Image:
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, w - 1, h - 1), radius=max(0, round(r)), fill=255)
    return m


class Phone:
    def __init__(self):
        self.mask_framed = rounded_mask(CARD_W, CARD_H, RADIUS)
        ow, oh = CARD_W + 2 * BEZEL, CARD_H + 2 * BEZEL
        pad = 120
        sh = Image.new("L", (ow + 2 * pad, oh + 2 * pad), 0)
        ImageDraw.Draw(sh).rounded_rectangle((pad, pad + 30, pad + ow, pad + oh + 30), radius=RADIUS + BEZEL, fill=200)
        self.shadow = sh.filter(ImageFilter.GaussianBlur(46))
        self.pad = pad
        # Pre-rendered floating phone shadow + bezel for steady p==0 frames (>60% of the video).
        self._static_shadow = Image.new("RGBA", self.shadow.size, (0, 0, 0, 255))
        self._static_shadow.putalpha(self.shadow)
        self._static_bezel = Image.new("RGBA", (ow, oh), (16, 15, 17, 255))
        self._static_bezel.putalpha(rounded_mask(ow, oh, RADIUS + BEZEL))
        ImageDraw.Draw(self._static_bezel).rounded_rectangle(
            (1, 1, ow - 2, oh - 2), radius=round(RADIUS + BEZEL), outline=(255, 255, 255, 46), width=2
        )
        self._shot_cache_key: tuple[int, int, int] | None = None
        self._shot_cache_img: Image.Image | None = None

    def draw(self, canvas: Image.Image, shot: Image.Image, p: float, full=FULL, framed=FRAMED, curve=None):
        """p: 0 = floating phone, 1 = full-bleed."""
        e = (curve or ease_io)(p)
        x, y, w, h = (lerp(a, b, e) for a, b in zip(framed, full))
        wi, hi = round(w), round(h)
        r = RADIUS * (1 - e)
        b = BEZEL * (1 - e)
        is_static_framed = e == 0.0 and wi == CARD_W and hi == CARD_H
        if e < 0.995:
            if is_static_framed:
                canvas.alpha_composite(
                    self._static_shadow,
                    (round(x - (self._static_shadow.width - w) / 2), round(y - (self._static_shadow.height - h) / 2)),
                )
                canvas.alpha_composite(self._static_bezel, (round(x - BEZEL), round(y - BEZEL)))
            else:
                # Shadow and bezel, fading as the phone dissolves into the frame.
                s = self.shadow.resize((round(self.shadow.width * w / CARD_W), round(self.shadow.height * h / CARD_H)))
                sa = s.point(_alpha_lut(1 - e))
                black = Image.new("RGBA", s.size, (0, 0, 0, 255))
                black.putalpha(sa)
                canvas.alpha_composite(black, (round(x - (s.width - w) / 2), round(y - (s.height - h) / 2)))
                ow, oh = round(w + 2 * b), round(h + 2 * b)
                bez = Image.new("RGBA", (ow, oh), (16, 15, 17, round(255 * (1 - e) ** 0.5)))
                bez.putalpha(rounded_mask(ow, oh, r + b).point(_alpha_lut((1 - e) ** 0.5)))
                ImageDraw.Draw(bez).rounded_rectangle((1, 1, ow - 2, oh - 2), radius=round(r + b), outline=(255, 255, 255, round(46 * (1 - e))), width=2)
                canvas.alpha_composite(bez, (round(x - b), round(y - b)))
        cache_key = (id(shot), wi, hi)
        if cache_key == self._shot_cache_key and self._shot_cache_img is not None:
            scr = self._shot_cache_img
        else:
            scr = shot.resize((wi, hi), Image.LANCZOS if w < W * 0.98 else Image.BICUBIC)
            self._shot_cache_key = cache_key
            self._shot_cache_img = scr
        if (wi, hi) == (CARD_W, CARD_H) and framed is FRAMED:
            mask = self.mask_framed
        else:
            mask = rounded_mask(wi, hi, r) if r > 0.5 else None
        canvas.paste(scr, (round(x), round(y)), mask)
        return x, y, w, h


def ripple(canvas: Image.Image, cx: float, cy: float, k: float, scale: float):
    if not 0 <= k <= 1:
        return
    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i, lag in enumerate((0.0, 0.18)):
        kk = (k - lag) / (1 - lag)
        if kk <= 0:
            continue
        rr = (14 + 120 * ease(kk)) * scale
        a = round(210 * (1 - kk) ** 1.4)
        d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), outline=(255, 250, 240, a), width=max(2, round(4 * scale * (1 - kk) + 1)))
    if k < 0.4:
        rr = 34 * scale
        d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), fill=(255, 255, 255, round(110 * (1 - k / 0.4))))
    canvas.alpha_composite(layer.filter(ImageFilter.GaussianBlur(1.2)))


# ---------- end card ----------

def end_card(cfg: dict, ar: dict | None = None) -> tuple[Image.Image, list[tuple[Image.Image, float, float]]]:
    logo = Image.open(ROOT / "public/logo.png").convert("RGB")
    bg_col = logo.getpixel((6, 6))
    card = Image.new("RGBA", (W, H), bg_col + (255,))
    lw = 1040
    lg = logo.resize((lw, round(logo.height * lw / logo.width)), Image.LANCZOS)
    # Feather the logo's edges into the card so the watercolour has no seam.
    fm = Image.new("L", lg.size, 0)
    ImageDraw.Draw(fm).rounded_rectangle((40, 30, lg.width - 40, lg.height - 30), radius=120, fill=255)
    lg = lg.convert("RGBA")
    lg.putalpha(fm.filter(ImageFilter.GaussianBlur(28)))
    ink = (42, 29, 18)
    ph = 104
    if ar:
        tag, label_img, foot = ar["tag"], ar["cta"], ar["foot"]
        lt, lh_ = vis(label_img)
        b = label_img.getchannel("A").getbbox()
        pw = (b[2] - b[0]) + 130
    else:
        tag = text_layer(cfg["tagline"].split("\n"), ImageFont.truetype(ITALIC, 58), ink + (255,), shadow=False)
        pill_font = ImageFont.truetype(SERIF_MEDIUM, 36)
        pw = round(pill_font.getlength(cfg["cta"]) + 120)
        foot = text_layer([cfg["footnote"].upper()], ImageFont.truetype(SERIF, 22), (110, 92, 74, 255), tracking=4, shadow=False)
    pill = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pill)
    pd.rounded_rectangle((0, 0, pw - 1, ph - 1), radius=ph // 2, fill=ink + (255,))
    if ar:
        pill.alpha_composite(label_img, (round(pw / 2 - (b[0] + b[2]) / 2), round(ph / 2 - (lt + lh_ / 2))))
    else:
        pd.text((pw / 2, ph / 2 + 2), cfg["cta"], font=pill_font, fill=(250, 241, 226, 255), anchor="mm")
    # (layer, top, reveal delay)
    logo_top = 430
    tag_top = logo_top + lg.height - 20
    pill_top = tag_top + tag.height + 6
    return card, [(lg, logo_top, 0.35), (tag, tag_top, 0.8), (pill, pill_top, 1.2), (foot, pill_top + ph + 24, 1.45)]


# ---------- main ----------

def main():
    args = sys.argv[1:]
    work = ROOT / "recordings/meta-ads/work"
    out_dir = ROOT / "recordings/meta-ads/final"
    if "--work" in args:
        i = args.index("--work"); work = Path(args[i + 1]); del args[i:i + 2]
    if "--out" in args:
        i = args.index("--out"); out_dir = Path(args[i + 1]); del args[i:i + 2]
    lang = "en"
    if "--lang" in args:
        i = args.index("--lang"); lang = args[i + 1]; del args[i:i + 2]
    use_lock = True
    if "--no-lock" in args:
        use_lock = False
        args.remove("--no-lock")
    _lock = _take_lock() if use_lock else None  # noqa: F841
    tid = args[0]
    conf = json.loads((ROOT / "scripts/meta-ads.json").read_text())
    base_ad = next(a for a in conf["ads"] if a["id"] == tid)
    ad = {**base_ad, **base_ad.get(lang, {})} if lang != "en" else base_ad
    end_cfg = conf["endCard"].get(lang, conf["endCard"]) if lang != "en" else conf["endCard"]
    stem = tid if lang == "en" else f"{tid}-{lang}"
    info = template_info(tid)
    cap_dir = work / stem
    cap = json.loads((cap_dir / "capture.json").read_text())
    frames = cap["frames"]
    t0 = frames[0]["t"]
    ftimes = [f["t"] - t0 for f in frames]
    # Time remap: hurry the empty room before the couple's names, and their fade-in, so they land sooner.
    tap_c = next(e["t"] for e in cap["events"] if e["name"] == "tap") - t0
    reveal_c = tap_c + info["reveal"] + 0.15
    segs = [(reveal_c - 1.2, reveal_c, 1.8), (reveal_c, reveal_c + 0.9, 1.35)]

    def cap_to_out(c):
        return c - sum((min(c, b) - a) * (1 - 1 / sp) for a, b, sp in segs if c > a)

    grid_c = [i / 1000 for i in range(int((ftimes[-1] + 1) * 1000))]
    grid_o = [cap_to_out(c) for c in grid_c]

    def out_to_cap(t):
        i = min(len(grid_o) - 1, bisect.bisect_left(grid_o, t))
        return grid_c[i]

    ev, sections = {}, []
    for e in cap["events"]:
        rel = cap_to_out(e["t"] - t0)
        if e["name"] == "section":
            sections.append((e["label"], rel))
        else:
            ev[e["name"]] = (rel, e)
    tap, tap_e = ev["tap"]
    open_t = ev["open"][0]
    takeover = ev["takeover"][0]
    settled = ev["settled"][0]
    end_at = settled + 2.1

    # One continuous move: phone pushes in -> swells full-bleed as the doors open -> settles back to the
    # phone while the letter rises -> swells again into the farewell -> end card.
    # Full-bleed crops the screen's top and bottom; slide the crop down when the couple's names sit high in the sky.
    name_top = info["skyTop"] / 100 * FULL_H
    full_open = (0.0, min(0.0, max(FULL[1], 260 - name_top)), float(W), FULL_H)
    keys = [(tap + 0.25, 0, 1, 1.5, full_open), (open_t + 0.05, 1, 0, 1.5, full_open), (settled - 1.7, 0, 1, 1.9, FULL_LOW)]

    def layout(t):
        p, full = 0.0, full_open
        for start, a, b, dur, rect in keys:
            if t >= start:
                p, full = lerp(a, b, min(1, (t - start) / dur)), rect
        return p, full

    def framed_at(t):
        # Gentle push-in from the first frame until the tap, so nothing ever sits still.
        k = min(1.0, t / (tap + 0.25))
        sc = 0.93 + 0.07 * k  # steady drift that hands its speed straight to the swell
        x, y, w, h = FRAMED
        return (x + w * (1 - sc) / 2, y + h * (1 - sc) / 2, w * sc, h * sc)

    # Captions: the couple first, then each captioned section as it reaches the eye line.
    marks = [(takeover + 0.5, ad["captions"]["names"])] if "names" in ad["captions"] else []
    for label, t in sections:
        for key, rx in CAPTION_KEYS:
            if re.search(rx, label, re.I) and key in ad["captions"]:
                marks.append((t - 0.35, ad["captions"][key]))
    tour_end = settled - 1.9
    cap_windows = [(a, (marks[i + 1][0] - 0.45) if i + 1 < len(marks) else tour_end, txt) for i, (a, txt) in enumerate(marks)]
    total = end_at + 4.2
    nframes = round(total * FPS)
    scenery = Scenery(info["ambient"], info["accent"], total)
    phone = Phone()
    cream = (251, 244, 230, 255)
    gold = tuple(min(255, int(c * 0.55 + 120)) for c in info["accent"]) + (255,)
    f_hook = ImageFont.truetype(SERIF, 64)
    f_cap = ImageFont.truetype(SERIF, 56)
    if lang == "ar":
        cream_css, ink_css, foot_css = "#fbf4e6", "#2a1d12", "#6e5c4a"
        specs = [(ad["hook"], "hook", cream_css)] + [(txt, "cap", cream_css) for _, _, txt in cap_windows] + [
            (end_cfg["tagline"], "tag", ink_css), (end_cfg["cta"], "cta", "#faf1e2"), (end_cfg["footnote"], "foot", foot_css)]
        got = ChromiumText(cap_dir / "text").render(specs)
        hook = add_shadow(got[(ad["hook"], "hook")])
        cap_layers = {txt: add_shadow(got[(txt, "cap")]) for _, _, txt in cap_windows}
        card, card_items = end_card(end_cfg, {"tag": got[(end_cfg["tagline"], "tag")], "cta": got[(end_cfg["cta"], "cta")],
                                              "foot": got[(end_cfg["footnote"], "foot")]})
    else:
        hook = text_layer(ad["hook"].split("\n"), f_hook, cream)
        cap_layers = {txt: text_layer(txt.split("\n"), f_cap, cream) for _, _, txt in cap_windows}
        card, card_items = end_card(end_cfg)

    out_dir.mkdir(parents=True, exist_ok=True)
    silent = cap_dir / "video.mp4"
    enc = subprocess.Popen([
        "ffmpeg", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-profile:v", "high", "-pix_fmt", "yuv420p", "-threads", "4", str(silent),
    ], stdin=subprocess.PIPE)

    cache = {}
    for n in range(nframes):
        t = n / FPS
        if t < end_at + 0.9:
            idx = max(0, bisect.bisect_right(ftimes, out_to_cap(t)) - 1)
            f = frames[idx]["file"]
            if f not in cache:
                cache.clear()
                cache[f] = Image.open(cap_dir / "frames" / f).convert("RGB")
            shot = cache[f]
            p, full = layout(t)
            canvas = scenery.frame(t) if p < 0.999 else Image.new("RGBA", (W, H), (0, 0, 0, 255))
            first_swell = tap + 0.25 <= t < open_t
            x, y, w, h = phone.draw(canvas, shot, p, full, framed_at(t) if t < tap + 0.3 else FRAMED,
                                    curve=(lambda v: 1 - (1 - v) ** 3) if first_swell else None)
            if tap <= t <= tap + 1.0:
                ripple(canvas, x + tap_e["x"] * w, y + tap_e["y"] * h, (t - tap) / 0.95, w / CARD_W)
            # Hook over the sealed invite, then the guided-tour captions.
            a, rise = fade_window(t, 0.0, tap + 0.35, fin=0.35, fout=0.5)
            if t < 0.35:
                a, rise = 1.0, 0.0  # on screen from the very first frame
            put_in_zone(canvas, hook, TEXT_TOP, TEXT_FLOOR, a, rise)
            for a0, b0, txt in cap_windows:
                ca, cr = fade_window(t, a0, b0)
                put_in_zone(canvas, cap_layers[txt], TEXT_TOP, TEXT_FLOOR, ca, cr)
            if t >= end_at:
                k = ease((t - end_at) / 0.8)
                canvas = Image.blend(canvas, card, k)
        else:
            canvas = card.copy()
        if t >= end_at:
            et = t - end_at
            for layer, top, delay in card_items:
                a = ease((et - delay) / 0.9)
                put(canvas, layer, W / 2, top, a, (1 - a) * 26)
        enc.stdin.write(canvas.convert("RGB").tobytes())
        if n % 150 == 0:
            print(f"  {tid}: {n}/{nframes}", flush=True)
    enc.stdin.close()
    if enc.wait():
        sys.exit("encode failed")

    # Audio: the music piece with the template's own door sound at the tap.
    music = ROOT / "public/music" / f"{ad['music']}.m4a"
    ms = round(tap * 1000)
    out = out_dir / f"{tid}-{lang}.mp4"
    fc = (
        f"[1:a]atrim=start={ad.get('musicStart', 0)}:duration={total:.2f},asetpts=PTS-STARTPTS,"
        f"afade=t=in:d=1.0,afade=t=out:st={total - 3.2:.2f}:d=3.2[m];"
        f"[2:a]adelay={ms}|{ms},volume=0.5[s];"
        f"[m][s]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[a]"
    )
    subprocess.run([
        "ffmpeg", "-loglevel", "error", "-y", "-i", str(silent), "-i", str(music), "-i", str(info["video"]),
        "-filter_complex", fc, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
        "-shortest", "-movflags", "+faststart", str(out),
    ], check=True)
    print(json.dumps({"out": str(out), "seconds": round(total, 1)}))


if __name__ == "__main__":
    main()
