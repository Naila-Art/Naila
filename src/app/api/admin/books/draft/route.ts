import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { bad, readJson } from "@/lib/api";
import { isPartner } from "@/lib/books";
import { AUDIO_TYPES, BooksAiError, MAX_AUDIO_BYTES, draftEntry } from "@/lib/books-ai";

export const maxDuration = 60;

/**
 * Turns a voice note or a typed sentence into a draft ledger entry. Nothing is saved here:
 * the dashboard shows the draft for a person to check and save.
 * Body: multipart { audio: File, speaker? } or JSON { text, speaker? }.
 */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof NextResponse) return admin;

  let input: { text: string } | { audio: Buffer; mimeType: string };
  let speaker: unknown;
  if ((req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    const audio = form?.get("audio");
    speaker = form?.get("speaker");
    if (!(audio instanceof File) || audio.size === 0) return bad("audio");
    if (audio.size > MAX_AUDIO_BYTES) return bad("audio_too_long", 413);
    const mimeType = (audio.type || "audio/webm").split(";")[0];
    if (!AUDIO_TYPES.includes(mimeType)) return bad("audio_type");
    input = { audio: Buffer.from(await audio.arrayBuffer()), mimeType: mimeType === "audio/x-m4a" ? "audio/mp4" : mimeType };
  } else {
    const body = await readJson(req);
    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text || text.length > 1000) return bad("text");
    speaker = body?.speaker;
    input = { text };
  }

  try {
    const draft = await draftEntry(input, isPartner(speaker) ? speaker : null);
    return NextResponse.json({ draft, source: "text" in input ? "text" : "voice" });
  } catch (e) {
    if (e instanceof BooksAiError) return bad(e.message, e.message === "ai_not_configured" ? 503 : 502);
    throw e;
  }
}
