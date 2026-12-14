import "server-only";

import { cookies, headers } from "next/headers";

/**
 * Meta tracking is on by default. A visitor can opt out from the privacy page,
 * which stores "deny" in this cookie for the browser.
 */
const COOKIE = "naila_meta_consent";
const MAX_AGE = 365 * 24 * 60 * 60;
export type MetaConsentChoice = "allow" | "deny";

export async function getMetaConsent(): Promise<{ choice: MetaConsentChoice }> {
  const value = (await cookies()).get(COOKIE)?.value;
  return { choice: value === "deny" ? "deny" : "allow" };
}

export async function setMetaConsent(choice: MetaConsentChoice): Promise<string | undefined> {
  const jar = await cookies();
  const fbp = jar.get("_fbp")?.value;
  if (choice === "allow") {
    jar.delete(COOKIE);
    return undefined;
  }
  jar.set(COOKIE, "deny", { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: MAX_AGE });
  const host = (await headers()).get("host")?.split(":")[0];
  for (const name of ["_fbp", "_fbc"]) {
    jar.set(name, "", { path: "/", maxAge: 0 });
    if (host === "naila.cc" || host === "www.naila.cc") jar.set(name, "", { path: "/", domain: "naila.cc", maxAge: 0 });
  }
  return fbp;
}
