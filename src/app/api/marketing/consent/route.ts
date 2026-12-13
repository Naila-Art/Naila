import { NextResponse } from "next/server";
import { setMetaConsent } from "@/lib/meta-consent";

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host || ![ `https://${host}`, `http://${host}` ].includes(origin)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = await req.json().catch(() => null);
  if (body?.choice !== "allow" && body?.choice !== "deny") {
    return NextResponse.json({ error: "invalid_choice" }, { status: 400 });
  }
  await setMetaConsent(body.choice);
  return NextResponse.json({ ok: true });
}
