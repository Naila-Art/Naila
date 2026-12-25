import "server-only";
import { listChangeRequests, listOrders } from "./store";
import { TIME_ZONE } from "./time";
import type { Order, PackageId } from "./types";

const CAIRO_MONTH_FMT = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
});

/** "2026-11" in Cairo time. */
function cairoMonth(iso: string): string {
  return CAIRO_MONTH_FMT.format(new Date(iso)).slice(0, 7);
}

/** Money we kept: paid and not refunded. */
const counts = (o: Order) => o.payment === "paid" && !o.refunded;

export async function adminOverview(now = new Date()) {
  const [orders, changes] = await Promise.all([listOrders(), listChangeRequests()]);
  const thisMonth = cairoMonth(now.toISOString());

  // Last 6 months of revenue, oldest first.
  const months: { month: string; revenue: number; orders: number }[] = [];
  const monthBuckets = new Map<string, { month: string; revenue: number; orders: number }>();
  const d = new Date(now);
  d.setUTCDate(15);
  for (let i = 5; i >= 0; i--) {
    const m = new Date(d);
    m.setUTCMonth(d.getUTCMonth() - i);
    const key = cairoMonth(m.toISOString());
    const bucket = { month: key, revenue: 0, orders: 0 };
    months.push(bucket);
    monthBuckets.set(key, bucket);
  }

  const firstOrderByPhone = new Map<string, string>();
  const byPackage: Record<PackageId, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
  let revenueThisMonth = 0;
  let paidOrdersThisMonth = 0;
  let revenueAllTime = 0;
  let pendingInstapay = 0;
  let unpaidDrafts = 0;
  let newCustomRequests = 0;
  let refundedThisMonth = 0;

  // Iterate oldest -> newest (orders are sorted newest-first) in a single pass.
  for (let i = orders.length - 1; i >= 0; i--) {
    const o = orders[i];
    if (!firstOrderByPhone.has(o.clientPhone)) {
      firstOrderByPhone.set(o.clientPhone, o.createdAt);
    }
    if (counts(o)) {
      revenueAllTime += o.total;
      if (o.paidAt) {
        const paidMonth = cairoMonth(o.paidAt);
        if (paidMonth === thisMonth) {
          revenueThisMonth += o.total;
          paidOrdersThisMonth += 1;
          byPackage[o.packageId] += o.total;
        }
        const bucket = monthBuckets.get(paidMonth);
        if (bucket) {
          bucket.revenue += o.total;
          bucket.orders += 1;
        }
      }
    }
    if (!o.cancelledAt) {
      if (o.payment === "pending_review") pendingInstapay += 1;
      else if (o.kind === "self" && o.payment === "unpaid") unpaidDrafts += 1;
      if (o.kind === "custom" && o.stage === "new") newCustomRequests += 1;
    } else if (o.refunded && cairoMonth(o.cancelledAt) === thisMonth) {
      refundedThisMonth += 1;
    }
  }

  let newClients = 0;
  for (const createdAt of firstOrderByPhone.values()) {
    if (cairoMonth(createdAt) === thisMonth) newClients += 1;
  }

  let openChangeRequests = 0;
  for (const c of changes) {
    if (!c.resolvedAt) openChangeRequests += 1;
  }

  return {
    clients: firstOrderByPhone.size,
    newClients,
    revenueThisMonth,
    paidOrdersThisMonth,
    revenueAllTime,
    byPackage,
    months,
    pendingInstapay,
    unpaidDrafts,
    newCustomRequests,
    openChangeRequests,
    refundedThisMonth,
  };
}
