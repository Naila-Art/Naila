import { NextResponse } from "next/server";
import { setMetaConsent } from "@/lib/meta-consent";
import { isSameOrigin } from "@/lib/meta-capi";
import { discardMetaPurchasesFor } from "@/lib/meta-purchases";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await req.json().catch(() => null);
  if (body?.choice !== "allow" && body?.choice !== "deny") {
    return NextResponse.json({ error: "invalid_choice" }, { status: 400 });
  }
  const fbp = await setMetaConsent(body.choice);
  if (body.choice === "deny") await discardMetaPurchasesFor(fbp).catch(() => console.error("Could not discard Meta purchases"));
  return NextResponse.json({ ok: true });
}
