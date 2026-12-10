import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { queueBooksSheetSync } from "@/lib/books-sheet";
import { bad, readJson } from "@/lib/api";
import { parseEntry } from "@/lib/books";
import { addLedgerEntry, deleteLedgerEntry, listLedger, updateLedgerEntry } from "@/lib/store";

export async function GET(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  return NextResponse.json({ entries: await listLedger() });
}

/** Saves a checked entry. Body: { entry }. */
export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  const parsed = parseEntry((await readJson(req))?.entry);
  if (!parsed.ok) return bad(parsed.error);
  const entry = await addLedgerEntry(parsed.value, admin.name);
  queueBooksSheetSync();
  return NextResponse.json({ entry });
}

/** Edits an entry. Body: { id, entry }. */
export async function PUT(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  const body = await readJson(req);
  const parsed = parseEntry(body?.entry);
  if (!parsed.ok) return bad(parsed.error);
  const entry = typeof body?.id === "string" ? await updateLedgerEntry(body.id, parsed.value) : null;
  if (!entry) return bad("not_found", 404);
  queueBooksSheetSync();
  return NextResponse.json({ entry });
}

/** Body: { id }. */
export async function DELETE(req: Request) {
  const admin = await requireAdmin(req);
  if (admin instanceof NextResponse) return admin;
  const id = (await readJson(req))?.id;
  if (typeof id !== "string" || !(await deleteLedgerEntry(id))) return bad("not_found", 404);
  queueBooksSheetSync();
  return NextResponse.json({ ok: true });
}
