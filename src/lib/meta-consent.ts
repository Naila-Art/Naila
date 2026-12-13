import "server-only";

import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { db } from "./db";

const COOKIE = "naila_meta_consent";
const MAX_AGE = 180 * 24 * 60 * 60;
export type MetaConsentChoice = "allow" | "deny";

function isReceipt(value?: string): value is string {
  return !!value && /^[a-f0-9-]{36}$/.test(value);
}

export async function hasMetaConsent(receipt: string): Promise<boolean> {
  if (!isReceipt(receipt)) return false;
  const [row] = await db().where<{ expiresAt: number }>("settings", "id", `meta-consent:${receipt}`);
  return !!row && row.expiresAt > Date.now();
}

export async function getMetaConsent() {
  const value = (await cookies()).get(COOKIE)?.value;
  const receipt = isReceipt(value) && await hasMetaConsent(value).catch(() => false) ? value : null;
  const choice: MetaConsentChoice | null = receipt ? "allow" : value === "deny" ? "deny" : null;
  return { choice, receipt };
}

export async function setMetaConsent(choice: MetaConsentChoice) {
  const jar = await cookies();
  const current = jar.get(COOKIE)?.value;
  let value: string = choice;
  if (choice === "allow") {
    value = isReceipt(current) && await hasMetaConsent(current) ? current : randomUUID();
    await db().put("settings", [{
      id: `meta-consent:${value}`,
      data: { kind: "meta_consent", id: `meta-consent:${value}`, expiresAt: Date.now() + MAX_AGE * 1000 },
    }]);
  } else if (isReceipt(current)) {
    await db().remove("settings", "id", `meta-consent:${current}`);
  }
  jar.set(COOKIE, value, { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: MAX_AGE });
  if (choice === "deny") {
    const host = (await headers()).get("host")?.split(":")[0];
    for (const name of ["_fbp", "_fbc"]) {
      jar.set(name, "", { path: "/", maxAge: 0 });
      if (host === "naila.cc" || host === "www.naila.cc") jar.set(name, "", { path: "/", domain: "naila.cc", maxAge: 0 });
    }
  }
}
