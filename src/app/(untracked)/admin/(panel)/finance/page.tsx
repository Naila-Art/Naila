import m from "@/components/manage/manage.module.css";
import a from "@/components/admin/admin.module.css";
import FinanceDashboard, { type FinanceRow } from "@/components/admin/FinanceDashboard";
import { getAdminT } from "@/lib/admin-lang-server";
import { getPricing, listEvents, listOrders, listPaymentMethods } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Revenue and totals. */
export default async function FinancePage() {
  const { t, lang } = await getAdminT();
  const [orders, events, pricing, methods] = await Promise.all([listOrders(), listEvents(), getPricing(), listPaymentMethods()]);
  const coupleOf = new Map(events.map((e) => [e.id, `${e.partnerA} ${lang === "ar" ? "و" : "&"} ${e.partnerB}`]));
  const rows: FinanceRow[] = orders.map((o) => ({
    id: o.id,
    createdAt: o.createdAt,
    paidAt: o.paidAt,
    cancelledAt: o.cancelledAt,
    refunded: Boolean(o.refunded),
    payment: o.payment,
    packageId: o.packageId,
    total: o.total,
    method: o.paymentMethod ?? "",
    methodName: o.paymentMethodName ?? "",
    client: o.clientName,
    couple: o.eventId ? (coupleOf.get(o.eventId) ?? "") : "",
  }));

  return (
    <main className={`${m.page} ${a.wide}`}>
      <header className={a.pageHead}>
        <h1>{t.finance.pageTitle}</h1>
      </header>
      <FinanceDashboard
        rows={rows}
        packages={pricing.packages.map(({ id, name }) => ({ id, name }))}
        methods={[...methods.map(({ id, name }) => ({ id, name })), { id: "paymob", name: t.finance.visaPaymob }]}
      />
    </main>
  );
}
