import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { bad, readJson } from "@/lib/api";
import { parseBooksConfig } from "@/lib/books";
import { saveBooksConfig } from "@/lib/store";

/** Saves ownership, the reserve switch, the Mentor's debts and budget lines. Body: { config }. */
export async function PUT(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  const parsed = parseBooksConfig((await readJson(req))?.config);
  if (!parsed.ok) return bad(parsed.error);
  return NextResponse.json({ config: await saveBooksConfig(parsed.value) });
}
