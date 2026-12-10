import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { queueBooksSheetSync } from "@/lib/books-sheet";
import { bad, readJson } from "@/lib/api";
import { parseBooksConfig } from "@/lib/books";
import { saveBooksConfig } from "@/lib/store";

/** Saves ownership, the reserve switch, the Mentor's debts and budget lines. Body: { config }. */
export async function PUT(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  const parsed = parseBooksConfig((await readJson(req))?.config);
  if (!parsed.ok) return bad(parsed.error);
  const config = await saveBooksConfig(parsed.value);
  queueBooksSheetSync();
  return NextResponse.json({ config });
}
