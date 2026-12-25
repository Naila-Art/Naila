import Link from "next/link";
import m from "@/components/manage/manage.module.css";
import a from "@/components/admin/admin.module.css";
import { adminOverview } from "@/lib/admin-stats";
import { getAdminT } from "@/lib/admin-lang-server";

export const dynamic = "force-dynamic";

/** Admin home: what needs action, clients and orders. Money lives on the finance page (its own password). */
export default async function AdminHome() {
  const [s, { t }] = await Promise.all([adminOverview(), getAdminT()]);
  const H = t.home;

  return (
    <main className={`${m.page} ${a.wide}`}>
      <header className={a.pageHead}>
        <h1>{H.title}</h1>
      </header>

      <section className={a.kpis}>
        <div className={a.kpi}>
          <span>{H.clients}</span>
          <strong>{s.clients}</strong>
          <small>{H.newThisMonth(s.newClients)}</small>
        </div>
        <div className={a.kpi}>
          <span>{H.paidThisMonth}</span>
          <strong>{s.paidOrdersThisMonth}</strong>
        </div>
        <div className={a.kpi}>
          <span>{H.awaitingPayment}</span>
          <strong>{s.pendingInstapay}</strong>
        </div>
        <div className={a.kpi}>
          <span>{H.unpaidDrafts}</span>
          <strong>{s.unpaidDrafts}</strong>
        </div>
      </section>

      <section className={m.panel}>
        <h2>{H.needsYou}</h2>
        <ul className={a.todo}>
          <li data-hot={s.pendingInstapay > 0}>
            <Link href="/admin/orders?f=pending">{H.todoPending}</Link>
            <strong>{s.pendingInstapay}</strong>
          </li>
          <li data-hot={s.newCustomRequests > 0}>
            <Link href="/admin/orders?f=custom">{H.todoCustom}</Link>
            <strong>{s.newCustomRequests}</strong>
          </li>
          <li data-hot={s.openChangeRequests > 0}>
            <Link href="/admin/orders?f=changes">{H.todoChanges}</Link>
            <strong>{s.openChangeRequests}</strong>
          </li>
          <li>
            <Link href="/admin/orders?f=unpaid">{H.todoUnpaid}</Link>
            <strong>{s.unpaidDrafts}</strong>
          </li>
        </ul>
      </section>

      <p className={m.hint}>
        {H.moneyBefore}<Link href="/admin/finance">{H.moneyLink}</Link>{H.moneyAfter}
      </p>
    </main>
  );
}
