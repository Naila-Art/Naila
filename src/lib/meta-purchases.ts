import "server-only";

import { cookies } from "next/headers";
import { db } from "./db";
import { getMetaConsent } from "./meta-consent";
import { META_PIXEL_ID, metaToken, metaUserData, postMetaEvents, sha256, visitorFrom, type MetaVisitor } from "./meta-capi";
import type { Order } from "./types";

export { META_PIXEL_ID };
const COLLECTION = "settings";
const MAX_EVENT_AGE = 7 * 24 * 60 * 60 * 1000;
const idFor = (order: string) => `meta-purchase:${order}`;

interface Attribution extends MetaVisitor {
  kind: "meta_purchase";
  id: string;
  orderId: string;
  /** Rows written while tracking was opt-in carry the visitor's consent receipt. */
  receipt?: string;
  leaseUntil?: number;
}

/** A legacy row is only sent while its opt-in receipt still exists; new rows are tracked by default. */
async function stillAllowed(attribution: Attribution): Promise<boolean> {
  if (!attribution.receipt) return true;
  const [row] = await db().where<{ expiresAt: number }>(COLLECTION, "id", `meta-consent:${attribution.receipt}`);
  return !!row && row.expiresAt > Date.now();
}

/** Shared with the browser so a browser Purchase, if ever added, deduplicates against this one. */
export const metaPurchaseEventId = (orderId: string) => sha256(`naila:purchase:${orderId}`);

export async function captureMetaAttribution(orderId: string, req: Request): Promise<void> {
  try {
    const { choice } = await getMetaConsent();
    const visitor = visitorFrom(req);
    if (choice === "deny" || !visitor) return;
    const jar = await cookies();
    const read = (name: string) => {
      const value = jar.get(name)?.value;
      return value && /^fb\.\d+\.\d{10,16}\.[A-Za-z0-9_-]{1,600}$/.test(value) ? value : undefined;
    };
    const row: Attribution = {
      kind: "meta_purchase", id: idFor(orderId), orderId, ...visitor,
      fbc: read("_fbc"), fbp: read("_fbp"),
    };
    await db().put(COLLECTION, [{ id: row.id, data: row }]);
  } catch {
    console.error("Could not record Meta purchase attribution");
  }
}

export function metaPurchasePayload(
  order: Pick<Order, "id" | "total" | "paidAt" | "clientPhone">,
  attribution: Pick<Attribution, "receipt" | "userAgent" | "ip" | "country" | "fbc" | "fbp">,
) {
  return {
    event_name: "Purchase",
    event_time: Math.floor(Date.parse(order.paidAt ?? "") / 1000),
    event_id: metaPurchaseEventId(order.id),
    action_source: "website",
    event_source_url: "https://naila.cc/",
    user_data: metaUserData(attribution, attribution.receipt ?? attribution.fbp, order.clientPhone),
    custom_data: { value: order.total, currency: "EGP" },
  };
}

async function deliver(order: Order, attribution: Attribution, token: string): Promise<void> {
  if (attribution.kind !== "meta_purchase" || (attribution.leaseUntil ?? 0) > Date.now()) return;
  const dead = { kind: "meta_purchase_discarded" };
  if (!(await stillAllowed(attribution))) {
    await db().compareAndSwap(COLLECTION, attribution.id, attribution, dead);
    return;
  }
  if (order.payment !== "paid") return;
  const paidAt = Date.parse(order.paidAt ?? "");
  if (!(paidAt > Date.now() - MAX_EVENT_AGE) || order.total <= 0 || order.refunded || order.cancelledAt) {
    await db().compareAndSwap(COLLECTION, attribution.id, attribution, dead);
    return;
  }
  const claim = { ...attribution, leaseUntil: Date.now() + 60_000 };
  if (!(await db().compareAndSwap(COLLECTION, attribution.id, attribution, claim))) return;

  try {
    if (!(await stillAllowed(attribution))) {
      await db().compareAndSwap(COLLECTION, attribution.id, claim, dead);
      return;
    }
    await postMetaEvents(token, [metaPurchasePayload(order, attribution)]);
    await db().compareAndSwap(COLLECTION, attribution.id, claim, { kind: "meta_purchase_sent" });
  } catch (error) {
    console.error(error instanceof Error && error.message.startsWith("Meta event rejected") ? error.message : "Meta Purchase delivery failed");
    await db().compareAndSwap(COLLECTION, attribution.id, claim, attribution);
  }
}

/** After an opt-out, drop this browser's purchases that Meta has not received yet. */
export async function discardMetaPurchasesFor(fbp: string | undefined): Promise<void> {
  if (!fbp) return;
  const pending = await db().where<Attribution>(COLLECTION, "fbp", fbp);
  await Promise.all(pending
    .filter((row) => row.kind === "meta_purchase")
    .map((row) => db().compareAndSwap(COLLECTION, row.id, row, { kind: "meta_purchase_discarded" })));
}

export async function sendMetaPurchase(order: Order): Promise<void> {
  const token = metaToken();
  if (!token) return;
  try {
    const [attribution] = await db().where<Attribution>(COLLECTION, "id", idFor(order.id));
    if (attribution) await deliver(order, attribution, token);
  } catch {
    console.error("Could not process Meta Purchase");
  }
}

export async function retryMetaPurchases(): Promise<void> {
  const token = metaToken();
  if (!token) return;
  const pending = await db().where<Attribution>(COLLECTION, "kind", "meta_purchase");
  const orders = await db().where<Order>("orders", "id", pending.map((row) => row.orderId));
  const byId = new Map(orders.map((order) => [order.id, order]));
  const attempts: Promise<void>[] = [];
  for (const attribution of pending) {
    const order = byId.get(attribution.orderId);
    attempts.push(order
      ? deliver(order, attribution, token)
      : db().compareAndSwap(COLLECTION, attribution.id, attribution, { kind: "meta_purchase_discarded" }).then(() => undefined));
    if (attempts.length === 4) {
      await Promise.allSettled(attempts);
      attempts.length = 0;
    }
  }
  await Promise.allSettled(attempts);
  const receipts = await db().where<{ id: string; expiresAt: number }>(COLLECTION, "kind", "meta_consent");
  await db().remove(COLLECTION, "id", receipts.filter((row) => row.expiresAt <= Date.now()).map((row) => row.id));
}
