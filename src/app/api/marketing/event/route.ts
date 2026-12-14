import { after, NextResponse } from "next/server";
import { getMetaConsent } from "@/lib/meta-consent";
import { ensureMetaCookies, fbclidFrom, isSameOrigin, metaToken, metaUserData, postMetaEvents, visitorFrom } from "@/lib/meta-capi";
import { stripLang } from "@/lib/locale";

const EVENTS = new Set(["PageView", "ViewContent", "InitiateCheckout"]);
const EVENT_ID = /^[A-Za-z0-9-]{8,64}$/;
const CONTENT_ID = /^[A-Za-z0-9_-]{1,64}$/;
// Only public storefront pages load the pixel, so only they may report events.
const STOREFRONT_PATH = /^\/(?:samples|t\/[^/]+)?\/?$/;

/** Server copy of a browser pixel event, sent to the Conversions API with the same event_id. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const body = await req.json().catch(() => null);
  const name = body?.name;
  const eventId = body?.eventId;
  const contentId = body?.contentId;
  const url = typeof body?.url === "string" && body.url.length <= 2048 ? body.url : "";
  let page: URL | null = null;
  try {
    page = new URL(url);
  } catch {}
  if (
    !EVENTS.has(name) || typeof eventId !== "string" || !EVENT_ID.test(eventId) ||
    (contentId !== undefined && (typeof contentId !== "string" || !CONTENT_ID.test(contentId))) ||
    !page || page.host !== req.headers.get("host") || !STOREFRONT_PATH.test(stripLang(page.pathname).path)
  ) {
    return NextResponse.json({ error: "invalid_event" }, { status: 400 });
  }

  const { choice } = await getMetaConsent();
  const visitor = visitorFrom(req);
  if (choice === "deny" || !visitor) return new NextResponse(null, { status: 204 });
  const cookies = await ensureMetaCookies(fbclidFrom(url));
  const token = metaToken();
  if (token) {
    const event = {
      event_name: name,
      event_time: Math.floor(Date.now() / 1000),
      event_id: eventId,
      action_source: "website",
      event_source_url: url,
      user_data: metaUserData({ ...visitor, ...cookies }, cookies.fbp),
      ...(contentId ? { custom_data: { content_ids: [contentId], content_type: "product" } } : {}),
    };
    after(() => postMetaEvents(token, [event]).catch((error) => {
      console.error(error instanceof Error && error.message.startsWith("Meta event rejected") ? error.message : "Meta event delivery failed");
    }));
  }
  return new NextResponse(null, { status: 204 });
}
