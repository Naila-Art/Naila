import "server-only";
import { CATEGORIES, HOLDERS, METHODS, PARTNERS, PRODUCTS, cairoToday, isDate, type PartnerId } from "./books";

/**
 * Turns a voice note or a typed sentence ("دفعت 500 جنيه على إيليفن لابز من جيبي") into a draft ledger entry.
 * One Gemini call does both the transcription and the field filling; a person confirms before it is saved.
 *
 * GEMINI_API_KEY (Google AI Studio) is required. GEMINI_BOOKS_MODEL overrides the model; the default is the
 * cheapest Flash-Lite that handled Egyptian Arabic voice notes reliably in testing (Dec 2026).
 */

const MODEL = () => process.env.GEMINI_BOOKS_MODEL?.trim() || "gemini-3.5-flash-lite";
const NONE = "none";

export const AUDIO_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/aac", "audio/x-m4a"];
export const MAX_AUDIO_BYTES = 3_500_000;

export interface Draft {
  transcript: string;
  date: string;
  description: string;
  type: "in" | "out";
  category: string;
  product: string;
  amount: number;
  holder: string;
  partner: string;
  method: string;
  notes: string;
  /** Things the AI could not tell from what was said, in the speaker's language. */
  missing: string[];
}

const opts = (list: readonly { id: string; ar: string; en: string }[]) => list.map((x) => `${x.id} = ${x.en} / ${x.ar}`).join("; ");

function prompt(speaker: PartnerId | null, today: string) {
  const who = speaker ? PARTNERS.find((p) => p.id === speaker)! : null;
  return `You keep the books of a small Egyptian company (products: Naila digital invitations, a teacher platform, MPhone, client projects).
Someone recorded or typed ONE money movement. Usually Egyptian Arabic, sometimes English or mixed.
${who ? `The speaker is ${who.en} (${who.ar}), id "${who.id}". "I", "me", "من جيبي", "دفعت" = the speaker.` : "The speaker is unknown."}
Today is ${today} (Cairo). Resolve relative dates ("امبارح" = yesterday) to YYYY-MM-DD.

Fill the fields using ONLY these ids:
- category: ${CATEGORIES.map((c) => `${c.id} (${c.type}) = ${c.en} / ${c.ar}`).join("; ")}
- product: ${opts(PRODUCTS)}. Use "general" when it is not about one product.
- holder (where the money went into, or came out of): ${opts(HOLDERS)}
- partner: ${opts(PARTNERS)}; or "${NONE}"
- method: ${opts(METHODS)}; or "${NONE}" unless the method is actually said (do not guess cash)

Rules:
- A partner paying a company cost from their own pocket: type out, holder = that partner, partner = that partner.
- A partner putting money into the company: type in, category funding, holder company, partner = that partner.
- The Mentor paying a partner's share out of money he owes that partner: type in, funding, holder company, partner = that partner, method mentor_debt.
- Company money spent or received with no partner involved: holder company, partner "${NONE}".
- Money back to a partner: type out, category repayment, holder company, partner = that partner.
- type must match the category's (in/out).
- amount: a plain number in EGP ("خمسمية" = 500, "ألف وخمسمية" = 1500, "10k" = 10000).
- description: short, in the speaker's language, name the vendor/client (e.g. "اشتراك ElevenLabs").
- transcript: exactly what was said or typed.
- missing: only facts that are truly unclear and matter (amount, who paid, in or out). Write them in the speaker's language. Empty when clear.`;
}

const enumOf = (list: readonly { id: string }[], extra: string[] = []) => ({ type: "STRING", enum: [...list.map((x) => x.id), ...extra] });

const SCHEMA = {
  type: "OBJECT",
  properties: {
    transcript: { type: "STRING" },
    date: { type: "STRING" },
    description: { type: "STRING" },
    type: { type: "STRING", enum: ["in", "out"] },
    category: enumOf(CATEGORIES),
    product: enumOf(PRODUCTS),
    amount: { type: "NUMBER" },
    holder: enumOf(HOLDERS),
    partner: enumOf(PARTNERS, [NONE]),
    method: enumOf(METHODS, [NONE]),
    missing: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["transcript", "date", "description", "type", "category", "product", "amount", "holder", "partner", "method", "missing"],
};

export class BooksAiError extends Error {}

export async function draftEntry(
  input: { text: string } | { audio: Buffer; mimeType: string },
  speaker: PartnerId | null,
): Promise<Draft> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw new BooksAiError("ai_not_configured");
  const today = cairoToday();
  const part =
    "text" in input
      ? { text: `Entry: ${input.text}` }
      : { inlineData: { mimeType: input.mimeType.split(";")[0], data: input.audio.toString("base64") } };

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL()}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt(speaker, today) }, part] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
    }),
    signal: AbortSignal.timeout(45_000),
  }).catch(() => null);
  if (!res) throw new BooksAiError("ai_unreachable");
  if (!res.ok) {
    console.error("books-ai", res.status, (await res.text()).slice(0, 300));
    throw new BooksAiError(res.status === 429 ? "ai_busy" : "ai_failed");
  }
  const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const raw = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(raw);
  } catch {
    throw new BooksAiError("ai_failed");
  }
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const orEmpty = (v: unknown) => (str(v) === NONE ? "" : str(v));
  const cat = CATEGORIES.find((c) => c.id === d.category);
  return {
    transcript: str(d.transcript) || ("text" in input ? input.text : ""),
    date: isDate(d.date) ? (d.date as string) : today,
    description: str(d.description),
    type: cat?.type ?? (d.type === "in" ? "in" : "out"),
    category: str(d.category),
    product: str(d.product) || "general",
    amount: typeof d.amount === "number" && d.amount > 0 ? d.amount : 0,
    holder: str(d.holder) || "company",
    partner: orEmpty(d.partner),
    method: orEmpty(d.method),
    notes: "",
    missing: Array.isArray(d.missing) ? d.missing.filter((m): m is string => typeof m === "string" && m.trim() !== "").slice(0, 5) : [],
  };
}
