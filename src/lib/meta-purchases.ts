import "server-only";

import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";
import { getMetaConsent, hasMetaConsent } from "./meta-consent";
import type { Order } from "./types";

export const META_PIXEL_ID = "1818440896032304";
const COLLECTION = "settings";
const MAX_EVENT_AGE = 7 * 24 * 60 * 60 * 1000;
const idFor = (order: string) => `meta-purchase:${order}`;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

interface Attribution {
  kind: "meta_purchase";
  id: string;
  orderId: string;
  receipt: string;
  userAgent: string;
  fbc?: string;
  fbp?: string;
  leaseUntil?: number;
}

export async function captureMetaAttribution(orderId: string, req: Request): Promise<void> {
  try {
    const { receipt } = await getMetaConsent();
    const userAgent = req.headers.get("user-agent")?.trim().slice(0, 512);
    if (!receipt || !userAgent) return;
    const jar = await cookies();
    const read = (name: string) => {
      const value = jar.get(name)?.value;
      return value && /^fb\.\d+\.\d{10,16}\.[A-Za-z0-9_-]{1,600}$/.test(value) ? value : undefined;
    };
    const row: Attribution = {
      kind: "meta_purchase", id: idFor(orderId), orderId, receipt, userAgent,
      fbc: read("_fbc"), fbp: read("_fbp"),
    };
    await db().put(COLLECTION, [{ id: row.id, data: row }]);
  } catch {
    console.error("Could not record Meta purchase attribution");
  }
}

export function metaPurchasePayload(order: Pick<Order, "id" | "total" | "paidAt" | "clientPhone">, attribution: Pick<Attribution, "userAgent" | "fbc" | "fbp">) {
  const phone = order.clientPhone.replace(/\D/g, "");
  return {
    event_name: "Purchase",
    event_time: Math.floor(Date.parse(order.paidAt ?? "") / 1000),
    event_id: hash(`naila:purchase:${order.id}`),
    action_source: "website",
    event_source_url: "https://naila.cc/",
    user_data: {
      client_user_agent: attribution.userAgent,
      ...(phone ? { ph: [hash(phone)] } : {}),
      fbc: attribution.fbc,
      fbp: attribution.fbp,
    },
    custom_data: { value: order.total, currency: "EGP" },
  };
}

async function deliver(order: Order, attribution: Attribution, token: string): Promise<void> {
  if (attribution.kind !== "meta_purchase" || (attribution.leaseUntil ?? 0) > Date.now()) return;
  const dead = { kind: "meta_purchase_discarded" };
  if (!(await hasMetaConsent(attribution.receipt))) {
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
    if (!(await hasMetaConsent(attribution.receipt))) {
      await db().compareAndSwap(COLLECTION, attribution.id, claim, dead);
      return;
    }
    const result = await fetch(`https://graph.facebook.com/v27.0/${META_PIXEL_ID}/events`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ data: [metaPurchasePayload(order, attribution)] }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!result.ok || (await result.json()).events_received !== 1) {
      throw new Error(`Meta Purchase rejected (HTTP ${result.status})`);
    }
    await db().compareAndSwap(COLLECTION, attribution.id, claim, { kind: "meta_purchase_sent" });
  } catch (error) {
    console.error(error instanceof Error && error.message.startsWith("Meta Purchase rejected") ? error.message : "Meta Purchase delivery failed");
    await db().compareAndSwap(COLLECTION, attribution.id, claim, attribution);
  }
}

export async function sendMetaPurchase(order: Order): Promise<void> {
  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim();
  if (!token) return;
  try {
    const [attribution] = await db().where<Attribution>(COLLECTION, "id", idFor(order.id));
    if (attribution) await deliver(order, attribution, token);
  } catch {
    console.error("Could not process Meta Purchase");
  }
}

export async function retryMetaPurchases(): Promise<void> {
  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim();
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
