import { CATEGORY_FOLDER, STYLE_LABELS, TEMPLATE_FAMILIES, type Template, type TemplateTheme } from "./types";
import type { TemplateEditorialMeta } from "./templates";

/** Exact dark label colour painted on top of `theme.accent` buttons in doors.module.css. */
export const BUTTON_LABEL_HEX = "#241709";

/** Verbatim zero-text / zero-hands ban line required on every Flow still-frame prompt. */
export const ZERO_TEXT_BAN_LINE =
  "Strictly zero text, zero letters, zero numbers, zero initials, zero logos, zero watermarks, zero human hands.";

const HEX6_RE = /^#[0-9a-f]{6}$/i;
const TEMPLATE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMOJI_RE = /\p{Extended_Pictographic}/u;

export function isHex6(value: string): boolean {
  return HEX6_RE.test(value);
}

export function relativeLuminance(hex: string): number {
  if (!isHex6(hex)) throw new Error(`Expected 6-digit hex color, got ${hex}`);
  const channels = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(hexA: string, hexB: string): number {
  const [hi, lo] = [relativeLuminance(hexA), relativeLuminance(hexB)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

export function validateThemeContrast(
  theme: TemplateTheme,
  opts: { checkButtonAccent?: boolean } = {},
): string[] {
  const errors: string[] = [];
  for (const [role, value] of Object.entries(theme)) {
    if (!isHex6(value)) errors.push(`theme.${role} "${value}" must be a 6-digit hex color (#rrggbb)`);
  }
  if (errors.length > 0) return errors;

  const textOnSurface = contrastRatio(theme.text, theme.surface);
  if (textOnSurface < 7) {
    errors.push(`text/surface contrast ${textOnSurface.toFixed(2)} < 7.00 (${theme.text} on ${theme.surface})`);
  }

  const sealOnSurface = contrastRatio(theme.seal, theme.surface);
  if (sealOnSurface < 4.5) {
    errors.push(`seal/surface contrast ${sealOnSurface.toFixed(2)} < 4.50 (${theme.seal} on ${theme.surface})`);
  }

  if (opts.checkButtonAccent !== false) {
    const buttonContrast = contrastRatio(theme.accent, BUTTON_LABEL_HEX);
    if (buttonContrast < 4.5) {
      errors.push(
        `accent/button-label contrast ${buttonContrast.toFixed(2)} < 4.50 (${theme.accent} vs ${BUTTON_LABEL_HEX})`,
      );
    }
  }
  return errors;
}

export function expectedTemplateAssetBase(template: Pick<Template, "id" | "category" | "style">): string | null {
  if (!template.style) return null;
  return `/templates/${CATEGORY_FOLDER[template.category]}/${template.style}/${template.id}`;
}

function checkRange(errors: string[], label: string, value: number | undefined, min: number, max: number): void {
  if (value === undefined) return;
  if (!Number.isFinite(value) || value < min || value > max) {
    errors.push(`${label} must be within [${min}, ${max}], got ${value}`);
  }
}

export function validateBuiltInTemplate(template: Template): string[] {
  const errors: string[] = [];
  if (!TEMPLATE_SLUG_RE.test(template.id)) {
    errors.push(`id "${template.id}" must be lowercase kebab-case`);
  }
  if (!template.name.trim()) {
    errors.push("name must be non-empty");
  }
  const family = template.family ?? "envelope";
  if (!TEMPLATE_FAMILIES.includes(family)) {
    errors.push(`unknown family "${String(family)}"`);
  }

  const isStageFamily = family === "doors" || family === "paper";
  errors.push(...validateThemeContrast(template.theme, { checkButtonAccent: isStageFamily }));

  if (isStageFamily) {
    if (!template.style || !(template.style in STYLE_LABELS)) {
      errors.push(`doors/paper template must have a valid style (got "${String(template.style)}")`);
    } else {
      const base = expectedTemplateAssetBase(template);
      if (template.videoUrl !== `${base}/opening.mp4`) {
        errors.push(`videoUrl must be "${base}/opening.mp4", got "${String(template.videoUrl)}"`);
      }
      if (template.posterUrl !== `${base}/start.jpg`) {
        errors.push(`posterUrl must be "${base}/start.jpg", got "${String(template.posterUrl)}"`);
      }
      if (template.endPosterUrl !== `${base}/end.jpg`) {
        errors.push(`endPosterUrl must be "${base}/end.jpg", got "${String(template.endPosterUrl)}"`);
      }
      if (template.ambientUrl !== `${base}/end-blur.jpg`) {
        errors.push(`ambientUrl must be "${base}/end-blur.jpg", got "${String(template.ambientUrl)}"`);
      }
    }

    checkRange(errors, "revealAtMs", template.revealAtMs, 1500, 8000);
    if (template.revealAtMs === undefined) errors.push("doors/paper template must define revealAtMs");

    const sc = template.scene;
    if (!sc) {
      errors.push("doors/paper template must define scene");
    } else {
      checkRange(errors, "scene.skyTop", sc.skyTop, 0, 85);
      checkRange(errors, "scene.skyWidth", sc.skyWidth, 20, 90);
      checkRange(errors, "scene.skyCenter", sc.skyCenter, 15, 85);
      checkRange(errors, "scene.scale", sc.scale, 0.5, 1.5);
      if (sc.reflectionTop !== null && sc.reflectionTop !== undefined) {
        checkRange(errors, "scene.reflectionTop", sc.reflectionTop, 30, 90);
      }
      checkRange(errors, "scene.ownSeal", sc.ownSeal, 15, 85);
      checkRange(errors, "scene.ownSealSize", sc.ownSealSize, 10, 60);
      if (sc.ink !== undefined && !isHex6(sc.ink)) {
        errors.push(`scene.ink "${sc.ink}" must be a 6-digit hex color`);
      }
    }
  }

  return errors;
}

export function validateCopyString(label: string, value: string): string[] {
  const errors: string[] = [];
  if (!value.trim()) errors.push(`${label} must be non-empty`);
  if (/\bTODO\b/i.test(value)) errors.push(`${label} contains placeholder TODO`);
  if (EMOJI_RE.test(value)) errors.push(`${label} must not contain emoji`);
  if (value.includes("!")) errors.push(`${label} must not contain exclamation marks`);
  return errors;
}

export function validateTemplateMeta(id: string, meta: TemplateEditorialMeta | undefined): string[] {
  if (!meta) return [`missing TEMPLATE_EDITORIAL_META entry for "${id}"`];
  return [
    ...validateCopyString(`${id}.nameAr`, meta.nameAr),
    ...validateCopyString(`${id}.eyebrowEn`, meta.eyebrowEn),
    ...validateCopyString(`${id}.eyebrowAr`, meta.eyebrowAr),
    ...validateCopyString(`${id}.taglineEn`, meta.taglineEn),
    ...validateCopyString(`${id}.taglineAr`, meta.taglineAr),
    ...(meta.cardFrame && !isHex6(meta.cardFrame) ? [`${id}.cardFrame "${meta.cardFrame}" must be #rrggbb`] : []),
  ];
}

export interface PromptPack {
  startPrompt: string;
  endPrompt: string;
  motionPrompt: string;
}

/**
 * Validates Google Flow start/end/motion prompts against Naila's non-negotiable rules:
 * - Zero text/hands ban line verbatim on start and end frames
 * - 9:16 vertical composition & camera-axis continuity
 * - Reserved negative space for tap overlay (start) and web typography (end)
 * - No model name ("Veo") in prompts
 * - Motion prompt includes foley-only Audio clause (no speech, no music) and settling stillness
 * - Modest imagery: no people/couples/bodies/hands outside negation clauses
 */
export function validatePromptPack(pack: PromptPack): string[] {
  const errors: string[] = [];
  const start = pack.startPrompt.trim();
  const end = pack.endPrompt.trim();
  const motion = pack.motionPrompt.trim();

  if (!start) errors.push("startPrompt is empty");
  if (!end) errors.push("endPrompt is empty");
  if (!motion) errors.push("motionPrompt is empty");
  if (errors.length > 0) return errors;

  if (!start.endsWith(ZERO_TEXT_BAN_LINE)) {
    errors.push(`startPrompt must end verbatim with: "${ZERO_TEXT_BAN_LINE}"`);
  }
  if (!end.endsWith(ZERO_TEXT_BAN_LINE)) {
    errors.push(`endPrompt must end verbatim with: "${ZERO_TEXT_BAN_LINE}"`);
  }
  if (!/9:16/.test(start)) {
    errors.push("startPrompt must specify 9:16 vertical composition");
  }
  if (!/(negative space|tap-to-open|uncluttered)/i.test(start)) {
    errors.push("startPrompt must explicitly reserve calm negative space for the tap overlay");
  }
  if (!/9:16/.test(end) || !/(camera axis|matching|same)/i.test(end)) {
    errors.push("endPrompt must lock 9:16 framing and camera axis to the start frame");
  }
  if (!/(typography|uncluttered|clear|negative space)/i.test(end)) {
    errors.push("endPrompt must explicitly reserve clear negative space for web typography");
  }

  for (const [name, text] of [
    ["startPrompt", start],
    ["endPrompt", end],
    ["motionPrompt", motion],
  ] as const) {
    if (/\bveo\b/i.test(text)) {
      errors.push(`${name} must not name the model ("Veo"); describe motion as "cinematic"`);
    }
    // Strip explicit ban/negation clauses before checking for prohibited people/hands terms.
    const withoutNegations = text
      .replace(/strictly\s+(zero|no)[^.]*\.?/gi, "")
      .replace(/\b(without any|zero|no)\s+(human\s+)?(hands?|people|person|guests?|couple|bride|groom|bodies|body|faces?)\b/gi, "");
    const forbiddenSubject = withoutNegations.match(/\b(bride|groom|couple|human hands?|people|person|bodies)\b/i);
    if (forbiddenSubject) {
      errors.push(`${name} must not depict "${forbiddenSubject[0]}" (no people, couples, bodies, or hands)`);
    }
  }

  if (!/\bAudio:/i.test(motion)) {
    errors.push('motionPrompt must include an "Audio:" foley specification');
  } else {
    if (!/\bno speech\b/i.test(motion) || !/\bno music\b/i.test(motion)) {
      errors.push('motionPrompt Audio clause must explicitly specify "no speech" and "no music"');
    }
  }
  if (!/(stillness|still|settles?|rests?)/i.test(motion)) {
    errors.push("motionPrompt must settle into stillness in its final ~1.5s so end.jpg hands off seamlessly");
  }
  if (!/\bno text\b/i.test(motion) || !/\bno hands\b/i.test(motion)) {
    errors.push('motionPrompt must end with bans including "no text" and "no hands"');
  }

  return errors;
}
