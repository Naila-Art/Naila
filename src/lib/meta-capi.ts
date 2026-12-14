import "server-only";

import { createHash, randomInt } from "node:crypto";
import { cookies, headers } from "next/headers";

export const META_PIXEL_ID = "1713612540444153";
const COOKIE_MAX_AGE = 90 * 24 * 60 * 60;
const COOKIE_VALUE = /^fb\.\d+\.\d{10,16}\.[A-Za-z0-9_-]{1,600}$/;
const FBCLID = /^[A-Za-z0-9_-]{1,500}$/;

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export interface MetaVisitor {
  userAgent: string;
  ip?: string;
  country?: string;
  fbc?: string;
  fbp?: string;
}

export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  return !!origin && !!host && [`https://${host}`, `http://${host}`].includes(origin);
}

export function fbclidFrom(url: string | null | undefined): string | undefined {
  try {
    const value = url ? new URL(url).searchParams.get("fbclid") : null;
    return value && FBCLID.test(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sets first-party `_fbp`/`_fbc` from the server, so Safari keeps them for 90 days instead of the
 * 7-day cap on script-written cookies. The pixel reuses these values. Existing values are rewritten
 * so the longer lifetime also applies to cookies the pixel created. Call only for visitors who have not opted out.
 */
export async function ensureMetaCookies(fbclid?: string): Promise<Pick<MetaVisitor, "fbc" | "fbp">> {
  const jar = await cookies();
  const read = (name: string) => {
    const value = jar.get(name)?.value;
    return value && COOKIE_VALUE.test(value) ? value : undefined;
  };
  let fbp = read("_fbp");
  let fbc = read("_fbc");
  const host = (await headers()).get("host")?.split(":")[0];
  const domain = host === "naila.cc" || host === "www.naila.cc" ? "naila.cc" : undefined;
  const write = (name: string, value: string) => jar.set(name, value, {
    path: "/", domain, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: COOKIE_MAX_AGE,
  });
  write("_fbp", fbp ??= `fb.1.${Date.now()}.${randomInt(1_000_000_000, 2_147_483_647)}`);
  if (fbclid && !fbc?.endsWith(`.${fbclid}`)) fbc = `fb.1.${Date.now()}.${fbclid}`;
  if (fbc) write("_fbc", fbc);
  return { fbc, fbp };
}

export function visitorFrom(req: Request): Omit<MetaVisitor, "fbc" | "fbp"> | null {
  const userAgent = req.headers.get("user-agent")?.trim().slice(0, 512);
  if (!userAgent) return null;
  const ip = (req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0])?.trim();
  const country = (req.headers.get("x-vercel-ip-country") ?? req.headers.get("cf-ipcountry"))?.trim().toLowerCase();
  return {
    userAgent,
    ...(ip && /^[0-9a-f:.]{3,45}$/i.test(ip) ? { ip } : {}),
    ...(country && /^[a-z]{2}$/.test(country) && country !== "xx" ? { country } : {}),
  };
}

/** Meta `user_data`. `externalId` is a stable per-browser id, sent only as a hash. */
export function metaUserData(visitor: MetaVisitor, externalId?: string, phone?: string) {
  const digits = phone?.replace(/\D/g, "");
  return {
    client_user_agent: visitor.userAgent,
    ...(visitor.ip ? { client_ip_address: visitor.ip } : {}),
    ...(visitor.fbc ? { fbc: visitor.fbc } : {}),
    ...(visitor.fbp ? { fbp: visitor.fbp } : {}),
    ...(visitor.country ? { country: [sha256(visitor.country)] } : {}),
    ...(digits ? { ph: [sha256(digits)] } : {}),
    ...(externalId ? { external_id: [sha256(`naila:visitor:${externalId}`)] } : {}),
  };
}

export async function postMetaEvents(token: string, events: object[]): Promise<void> {
  const result = await fetch(`https://graph.facebook.com/v27.0/${META_PIXEL_ID}/events`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ data: events }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!result.ok || (await result.json()).events_received !== events.length) {
    throw new Error(`Meta event rejected (HTTP ${result.status})`);
  }
}

export function metaToken(): string | undefined {
  return process.env.META_CAPI_ACCESS_TOKEN?.trim() || undefined;
}
