"use client";

import { normalizePhone } from "@/lib/guests";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import o from "./orders.module.css";
import Icon from "../Icon";
import Pager, { usePaged } from "./Pager";
import DateTimePicker from "../DateTimePicker";
import { getPackage, type Pricing } from "@/lib/pricing";
import { type ChangeRequest, type CustomStage, type Lang, type Order } from "@/lib/types";
import { UploadError, postJson } from "@/lib/upload-client";
import { useAdmin } from "./AdminLang";

export interface OrderRow {
  order: Order;
  event?: {
    couple: string;
    date: string;
    slug: string;
    manageToken: string;
    details: {
      partnerA: string;
      partnerB: string;
      date: string;
      venueName: string;
      venueAddress: string;
      mapsUrl: string;
      lang: Lang;
      generalText: string;
    };
  };
  changes: ChangeRequest[];
}

interface Props {
  rows: OrderRow[];
  initialFilter?: string;
  pricing: Pricing;
  /** Absolute site address for links we send on WhatsApp. */
  origin: string;
  methods: { id: string; name: string; active: boolean }[];
}

type Status = "all" | "pending" | "unpaid" | "paid" | "cancelled";
type Range = "all" | "today" | "7d" | "month" | "lastMonth" | "year";

const STATUS_TABS: Status[] = ["all", "pending", "unpaid", "paid", "cancelled"];
const STAGES: CustomStage[] = ["new", "contacted", "in_design", "delivered"];
const RANGES: Range[] = ["all", "today", "7d", "month", "lastMonth", "year"];

const dateFmt = (locale: string, iso: string) =>
  new Intl.DateTimeFormat(locale, { timeZone: "Africa/Cairo", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

function statusOf(order: Order): Exclude<Status, "all"> {
  if (order.cancelledAt) return "cancelled";
  if (order.payment === "pending_review") return "pending";
  return order.payment === "paid" ? "paid" : "unpaid";
}

function inRange(iso: string, range: Range): boolean {
  if (range === "all") return true;
  const d = new Date(iso);
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (range) {
    case "today":
      return d >= startOfDay;
    case "7d":
      return d.getTime() >= now.getTime() - 7 * 864e5;
    case "month":
      return d >= new Date(now.getFullYear(), now.getMonth(), 1);
    case "lastMonth":
      return d >= new Date(now.getFullYear(), now.getMonth() - 1, 1) && d < new Date(now.getFullYear(), now.getMonth(), 1);
    case "year":
      return d >= new Date(now.getFullYear(), 0, 1);
  }
}

/** Payment state, large and unmistakable (status colour + icon + words), in the dashboard language. */
function PayStatus({ payment, cancelled }: { payment: Order["payment"]; cancelled?: boolean }) {
  const { t } = useAdmin();
  const O = t.orders;
  if (cancelled)
    return (
      <span className={`${m.payStatus} ${m.payCancelled}`}>
        <Icon name="xCircle" size={16} /> {O.statusCancelled}
      </span>
    );
  if (payment === "paid")
    return (
      <span className={`${m.payStatus} ${m.payPaid}`}>
        <Icon name="checkCircle" size={16} /> {O.statusPaid}
      </span>
    );
  if (payment === "pending_review")
    return (
      <span className={`${m.payStatus} ${m.payPending}`}>
        <Icon name="clock" size={16} /> {O.statusPending}
      </span>
    );
  return (
    <span className={`${m.payStatus} ${m.payUnpaid}`}>
      <Icon name="alert" size={16} /> {O.statusUnpaid}
    </span>
  );
}

/** wa.me needs the full international number (201xxxxxxxxx), or WhatsApp opens without a chat. */
const waLink = (phone: string, text: string) => {
  const number = (normalizePhone(phone) ?? phone).replace(/\D/g, "");
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};

/** Orders: one organised table (cards on mobile), filters in one row, and a detail panel with every action. */
export default function AdminOrders({ rows, initialFilter, pricing, origin, methods }: Props) {
  const router = useRouter();
  const { t, lang, dir, locale } = useAdmin();
  const O = t.orders;
  const egp = (n: number) => O.egp(n.toLocaleString("en-US"));
  const fmtDate = (iso: string) => dateFmt(locale, iso);
  const startStatus = (STATUS_TABS.some((s) => s === initialFilter) ? initialFilter : "all") as Status;
  const [status, setStatus] = useState<Status>(startStatus);
  const [onlyPackages34, setOnlyPackages34] = useState(initialFilter === "custom");
  const [onlyChanges, setOnlyChanges] = useState(initialFilter === "changes");
  const [stage, setStage] = useState<CustomStage | "all">("all");
  const [pkg, setPkg] = useState<number | 0>(0);
  const [method, setMethod] = useState("all");
  const [range, setRange] = useState<Range>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"new" | "amount" | "event">("new");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const base = useMemo(
    () =>
      rows.filter((r) => {
        const ord = r.order;
        if (onlyPackages34 && ord.packageId < 3) return false;
        if (onlyChanges && !r.changes.some((c) => !c.resolvedAt)) return false;
        if (stage !== "all" && (ord.packageId < 3 || (ord.stage ?? "new") !== stage)) return false;
        if (pkg && ord.packageId !== pkg) return false;
        if (method !== "all" && ord.paymentMethod !== method) return false;
        if (!inRange(ord.createdAt, range)) return false;
        const q = query.trim();
        if (q && !(ord.clientName.includes(q) || ord.clientPhone.includes(q) || (r.event?.couple ?? "").includes(q))) return false;
        return true;
      }),
    [rows, onlyPackages34, onlyChanges, stage, pkg, method, range, query],
  );
  const counts = useMemo(() => {
    const c: Record<Status, number> = { all: base.length, pending: 0, unpaid: 0, paid: 0, cancelled: 0 };
    for (const r of base) c[statusOf(r.order)]++;
    return c;
  }, [base]);
  const shown = useMemo(() => {
    const list = base.filter((r) => status === "all" || statusOf(r.order) === status);
    const sorted = [...list];
    if (sort === "amount") sorted.sort((x, y) => y.order.total - x.order.total);
    else if (sort === "event") sorted.sort((x, y) => (x.event?.date ?? "9").localeCompare(y.event?.date ?? "9"));
    return sorted;
  }, [base, status, sort]);
  const paged = usePaged(shown);

  const selected = rows.find((r) => r.order.id === selectedId) ?? null;
  const filtersOn = onlyPackages34 || onlyChanges || stage !== "all" || pkg !== 0 || method !== "all" || range !== "all" || query.trim() !== "";

  function clearFilters() {
    setOnlyPackages34(false);
    setOnlyChanges(false);
    setStage("all");
    setPkg(0);
    setMethod("all");
    setRange("all");
    setQuery("");
  }

  return (
    <main className={`${m.page} ${a.wide}`} dir={dir} lang={lang}>
      <header className={a.pageHead}>
        <h1>{O.title}</h1>
      </header>

      <div className={o.statusTabs} role="tablist" aria-label={O.paymentState}>
        {STATUS_TABS.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={status === s}
            className={o.statusTab}
            data-tone={s}
            onClick={() => setStatus(s)}
          >
            {O.statusTabs[s]}
            <span className={o.count}>{counts[s]}</span>
          </button>
        ))}
      </div>

      <div className={o.filters}>
        <label className={o.search}>
          <Icon name="search" />
          <input placeholder={O.searchPlaceholder} value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <select value={range} onChange={(e) => setRange(e.target.value as Range)} aria-label={O.period}>
          {RANGES.map((r) => (
            <option key={r} value={r}>
              {O.ranges[r]}
            </option>
          ))}
        </select>
        <select value={pkg} onChange={(e) => setPkg(Number(e.target.value))} aria-label={O.package}>
          <option value={0}>{O.allPackages}</option>
          {pricing.packages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.id}. {p.name}
            </option>
          ))}
        </select>
        <select value={stage} onChange={(e) => setStage(e.target.value as CustomStage | "all")} aria-label={O.stage}>
          <option value="all">{O.allStages}</option>
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {O.stages[s]}
            </option>
          ))}
        </select>
        <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label={O.paymentMethod}>
          <option value="all">{O.allMethods}</option>
          {methods.map((pm) => (
            <option key={pm.id} value={pm.id}>
              {pm.name}
            </option>
          ))}
          <option value="paymob">{O.visaPaymob}</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label={O.sortLabel}>
          <option value="new">{O.sortNew}</option>
          <option value="amount">{O.sortAmount}</option>
          <option value="event">{O.sortEvent}</option>
        </select>
        <label className={o.toggle}>
          <input type="checkbox" checked={onlyChanges} onChange={(e) => setOnlyChanges(e.target.checked)} />
          {O.changeRequests}
        </label>
        {filtersOn && (
          <button type="button" className={m.linkBtn} onClick={clearFilters}>
            {O.clearFilters}
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <p className={m.empty}>{O.empty}</p>
      ) : (
        <>
          <div className={o.tableWrap}>
            <table className={o.table}>
              <thead>
                <tr>
                  <th>{O.colStatus}</th>
                  <th>{O.colClient}</th>
                  <th>{O.colPackage}</th>
                  <th>{O.colAmount}</th>
                  <th>{O.colStage}</th>
                  <th>{O.colCreated}</th>
                  <th>{O.colEvent}</th>
                </tr>
              </thead>
              <tbody>
                {paged.items.map((r) => {
                  const ord = r.order;
                  const open = r.changes.some((c) => !c.resolvedAt);
                  return (
                    <tr
                      key={ord.id}
                      onClick={() => setSelectedId(ord.id)}
                      aria-selected={selectedId === ord.id}
                      tabIndex={0}
                      onKeyDown={(e) => e.key === "Enter" && setSelectedId(ord.id)}
                    >
                      <td data-label={O.colStatus}>
                        <PayStatus payment={ord.payment} cancelled={Boolean(ord.cancelledAt)} />
                      </td>
                      <td data-label={O.colClient}>
                        <strong>{r.event?.couple ?? ord.clientName}</strong>
                        <small>
                          {ord.clientName} · <bdi dir="ltr">{ord.clientPhone}</bdi>
                          {open && <span className={o.flag}>{O.changeRequest}</span>}
                        </small>
                      </td>
                      <td data-label={O.colPackage}>
                        <span>{getPackage(pricing, ord.packageId)?.name ?? ord.packageId}</span>
                        {ord.addons?.customMusic && (
                          <span className={a.musicTagBadge} style={{ marginInlineStart: 6 }}>
                            {O.musicLibraryAddon}
                          </span>
                        )}
                      </td>
                      <td data-label={O.colAmount} className={o.amount}>
                        {egp(ord.total)}
                      </td>
                      <td data-label={O.colStage}>{ord.packageId >= 3 ? O.stages[ord.stage ?? "new"] : "—"}</td>
                      <td data-label={O.colCreated}>{fmtDate(ord.createdAt)}</td>
                      <td data-label={O.colEvent}>{r.event ? fmtDate(r.event.date) : (ord.brief?.date ?? "—")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager {...paged} label={O.pagerLabel} />
        </>
      )}

      {selected && (
        <OrderDetail
          row={selected}
          pricing={pricing}
          origin={origin}
          methods={methods}
          onClose={() => setSelectedId(null)}
          onChanged={() => router.refresh()}
        />
      )}
    </main>
  );
}

/** Everything about one order, with all actions. Slides in from the side (full screen on mobile). */
function OrderDetail({
  row,
  pricing,
  origin,
  methods,
  onClose,
  onChanged,
}: {
  row: OrderRow;
  pricing: Pricing;
  origin: string;
  methods: Props["methods"];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { order: ord, event: e, changes } = row;
  const { t, locale } = useAdmin();
  const O = t.orders;
  const egp = (n: number) => O.egp(n.toLocaleString("en-US"));
  const fmtDate = (iso: string) => dateFmt(locale, iso);
  const ERRORS = O.errors;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [methodId, setMethodId] = useState("");
  const [note, setNote] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const pkg = getPackage(pricing, ord.packageId);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function act(body: Record<string, unknown>, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      await postJson("/api/admin/orders", { id: ord.id, ...body }, "PATCH");
      setMsg({ ok: true, t: done });
      onChanged();
      return true;
    } catch (err) {
      setMsg({ ok: false, t: ERRORS[err instanceof UploadError ? err.code : ""] ?? O.failed });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function manualConfirm(ev: FormEvent) {
    ev.preventDefault();
    if (!methodId) return setMsg({ ok: false, t: ERRORS.method_required });
    if (await act({ action: "mark_paid", methodId, note }, O.paymentConfirmed)) setConfirmOpen(false);
  }

  function reject() {
    const reason = prompt(O.rejectPrompt, O.rejectDefault);
    if (reason?.trim()) void act({ action: "reject_instapay", reason }, O.rejected);
  }

  function cancel() {
    const reason = prompt(O.cancelPrompt);
    if (!reason?.trim()) return;
    const refunded = ord.payment === "paid" ? confirm(O.refundedPrompt) : false;
    if (!confirm(O.cancelConfirm)) return;
    void act({ action: "cancel", reason, refunded }, refunded ? O.cancelledRefund : O.cancelledOnly);
  }

  async function resolveChange(id: string) {
    try {
      await postJson("/api/admin/changes", { id }, "PATCH");
      onChanged();
    } catch {
      setMsg({ ok: false, t: O.notDone });
    }
  }

  const orderLink = e ? `${origin}/order/${e.manageToken}` : "";
  const invitationLink = e ? `${origin}/i/${e.slug}` : "";
  const pageLink = e ? `${origin}/c/${e.manageToken}` : "";
  const waUnpaid = e ? waLink(ord.clientPhone, O.waUnpaid(ord.clientName, orderLink)) : "";
  const waPaid = e
    ? waLink(ord.clientPhone, O.waPaid(ord.clientName, invitationLink, pageLink, ord.packageId >= 2, ord.packageId >= 3))
    : "";

  return (
    <div className={o.drawerBackdrop} onClick={onClose}>
      <aside className={o.drawer} role="dialog" aria-modal="true" aria-label={O.detailsAria} onClick={(ev) => ev.stopPropagation()}>
        <header className={o.drawerHead}>
          <div>
            <h2>{e?.couple ?? ord.clientName}</h2>
            <PayStatus payment={ord.payment} cancelled={Boolean(ord.cancelledAt)} />
          </div>
          <button type="button" className={m.iconBtn} onClick={onClose} aria-label={O.close}>
            <Icon name="x" />
          </button>
        </header>

        <div className={o.drawerBody}>
          <dl className={o.facts}>
            <dt>{O.client}</dt>
            <dd>
              {ord.clientName} ·{" "}
              <a href={waLink(ord.clientPhone, "")} target="_blank" rel="noopener noreferrer" className={o.wa}>
                <Icon name="whatsapp" size={16} /> <bdi dir="ltr">{ord.clientPhone}</bdi>
              </a>
            </dd>
            <dt>{O.colPackage}</dt>
            <dd>
              {pkg?.name}
              {ord.addons?.customMusic ? O.musicChange : ""} · <strong>{egp(ord.total)}</strong>
            </dd>
            {ord.paymentMethodName && (
              <>
                <dt>{O.paymentMethodFact}</dt>
                <dd>
                  {ord.paymentMethodName}
                  {ord.paymentNote && ` · ${ord.paymentNote}`}
                </dd>
              </>
            )}
            <dt>{O.created}</dt>
            <dd>{fmtDate(ord.createdAt)}</dd>
            {e && (
              <>
                <dt>{O.occasion}</dt>
                <dd>{fmtDate(e.date)}</dd>
              </>
            )}
            {ord.cancelledAt && (
              <>
                <dt>{ord.refunded ? O.refunded : O.cancelled}</dt>
                <dd>
                  {fmtDate(ord.cancelledAt)}: {ord.cancelReason}
                </dd>
              </>
            )}
            {ord.rejectReason && ord.payment === "unpaid" && (
              <>
                <dt>{O.lastRejected}</dt>
                <dd>{ord.rejectReason}</dd>
              </>
            )}
          </dl>

          {msg && <p className={msg.ok ? m.ok : m.error}>{msg.t}</p>}

          {/* ---- payment ---- */}
          {!ord.cancelledAt && ord.payment === "pending_review" && (
            <section className={o.block}>
              <h3>{O.awaitingTransfer}</h3>
              {ord.proofUrl && (
                <a href={ord.proofUrl} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element -- storage URL */}
                  <img className={o.proof} src={ord.proofUrl} alt={O.proofAlt} />
                </a>
              )}
              <div className={m.inlineActions}>
                <button type="button" className={m.primary} disabled={busy} onClick={() => act({ action: "confirm_instapay" }, O.confirmedAndLive)}>
                  <Icon name="check" /> {O.transferArrived}
                </button>
                <button type="button" className={m.secondary} disabled={busy} onClick={reject}>
                  <Icon name="x" /> {O.transferMissing}
                </button>
              </div>
            </section>
          )}

          {!ord.cancelledAt && ord.payment === "unpaid" && (
            <section className={o.block}>
              <h3>{O.manualConfirm}</h3>
              {!confirmOpen ? (
                <button type="button" className={m.secondary} onClick={() => setConfirmOpen(true)}>
                  <Icon name="checkCircle" /> {O.clientPaid}
                </button>
              ) : (
                <form className={o.inlineForm} onSubmit={manualConfirm}>
                  <label className={m.field}>
                    <span>{O.paidVia}</span>
                    <select className={m.input} value={methodId} onChange={(ev) => setMethodId(ev.target.value)} required>
                      <option value="">{O.chooseMethod}</option>
                      {methods.map((pm) => (
                        <option key={pm.id} value={pm.id}>
                          {pm.name}
                          {pm.active ? "" : O.methodOff}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={m.field}>
                    <span>{O.noteOptional}</span>
                    <input className={m.input} value={note} maxLength={200} onChange={(ev) => setNote(ev.target.value)} placeholder={O.notePlaceholder} />
                  </label>
                  <div className={m.inlineActions}>
                    <button type="submit" className={m.primary} disabled={busy || !methodId}>
                      {O.confirmPayment}
                    </button>
                    <button type="button" className={m.linkBtn} onClick={() => setConfirmOpen(false)}>
                      {O.cancelAction}
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}

          {/* ---- links & WhatsApp ---- */}
          {e && !ord.cancelledAt && (
            <section className={o.block}>
              <h3>{O.links}</h3>
              <div className={o.linkGrid}>
                <a className={m.secondary} href={`/order/${e.manageToken}`} target="_blank" rel="noopener noreferrer">
                  <Icon name="external" /> {O.orderPage}
                </a>
                {ord.payment === "paid" ? (
                  <>
                    <a className={m.secondary} href={`/i/${e.slug}`} target="_blank" rel="noopener noreferrer">
                      <Icon name="external" /> {O.invitation}
                    </a>
                    {ord.packageId >= 2 && (
                      <a className={m.secondary} href={`/c/${e.manageToken}`} target="_blank" rel="noopener noreferrer">
                        <Icon name="external" /> {O.clientPage}
                      </a>
                    )}
                  </>
                ) : (
                  <a className={m.secondary} href={`/order/${e.manageToken}/preview`} target="_blank" rel="noopener noreferrer">
                    <Icon name="eye" /> {O.previewLink}
                  </a>
                )}
              </div>
              <a className={o.waButton} href={ord.payment === "paid" ? waPaid : waUnpaid} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" /> {ord.payment === "paid" ? O.waSendLinks : O.waSendOrderLink}
              </a>
            </section>
          )}

          {/* ---- packages 3-4 ---- */}
          {ord.packageId >= 3 && !ord.cancelledAt && (
            <section className={o.block}>
              <h3>{O.teamWork}</h3>
              <label className={m.field}>
                <span>{O.stage}</span>
                <select
                  className={m.input}
                  value={ord.stage ?? "new"}
                  disabled={busy}
                  onChange={(ev) => act({ action: "stage", stage: ev.target.value }, O.updated)}
                >
                  {STAGES.map((s) => (
                    <option key={s} value={s}>
                      {O.stages[s]}
                    </option>
                  ))}
                </select>
              </label>
              {ord.brief && (
                <div className={o.brief}>
                  <strong>{t.common.category[ord.brief.category]}</strong>
                  {ord.brief.date && <span> · {ord.brief.date}</span>}
                  {ord.brief.notes && <p>{ord.brief.notes}</p>}
                  {ord.brief.link && (
                    <p>
                      <a href={ord.brief.link} target="_blank" rel="noopener noreferrer" dir="ltr">
                        {ord.brief.link}
                      </a>
                    </p>
                  )}
                </div>
              )}
              {ord.references && ord.references.length > 0 && (
                <ul className={o.refs}>
                  {ord.references.map((r) => (
                    <li key={r.url}>
                      <a href={r.url} target="_blank" rel="noopener noreferrer">
                        <Icon name={r.type === "video" ? "video" : r.type === "audio" ? "music" : "image"} /> {r.name}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              <div className={m.inlineActions}>
                {ord.kind === "custom" && !e && (
                  <button
                    type="button"
                    className={m.primary}
                    disabled={busy}
                    onClick={() => act({ action: "create_event" }, O.pageCreated)}
                  >
                    <Icon name="plus" /> {O.createOrderPage}
                  </button>
                )}
                {ord.kind === "custom" && ord.payment !== "paid" && (
                  <button
                    type="button"
                    className={m.secondary}
                    disabled={busy}
                    onClick={() => {
                      const v = prompt(O.pricePrompt, String(ord.total));
                      if (v !== null && v.trim()) void act({ action: "set_total", total: Number(v) }, O.priceChanged);
                    }}
                  >
                    <Icon name="edit" /> {O.editPrice}
                  </button>
                )}
              </div>
            </section>
          )}

          {/* ---- edit the invitation (our team) ---- */}
          {e && !ord.cancelledAt && (
            <section className={o.block}>
              <button type="button" className={o.blockToggle} onClick={() => setEditOpen((x) => !x)} aria-expanded={editOpen}>
                <Icon name="edit" /> {O.editInvitation}
              </button>
              {editOpen && <EventEditor details={e.details} onSave={(d) => act({ action: "edit_event", ...d }, O.saved)} busy={busy} />}
            </section>
          )}

          {changes.length > 0 && (
            <section className={o.block}>
              <h3>{O.changeRequestsTitle}</h3>
              <ul className={m.simpleList}>
                {changes.map((c) => (
                  <li key={c.id}>
                    <span>{c.body}</span>
                    {c.resolvedAt ? (
                      <span className={`${m.badge} ${m.badgeOk}`}>{O.done}</span>
                    ) : (
                      <button type="button" className={m.secondary} onClick={() => resolveChange(c.id)}>
                        <Icon name="check" /> {O.markDone}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className={o.block}>
            {ord.cancelledAt ? (
              <button
                type="button"
                className={m.secondary}
                disabled={busy}
                onClick={() => confirm(O.confirmRestore) && act({ action: "restore" }, O.restored)}
              >
                {O.undoCancel}
              </button>
            ) : (
              <button type="button" className={`${m.linkBtn} ${a.danger}`} disabled={busy} onClick={cancel}>
                {O.cancelOrder}
              </button>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

function EventEditor({
  details,
  onSave,
  busy,
}: {
  details: NonNullable<OrderRow["event"]>["details"];
  onSave: (d: NonNullable<OrderRow["event"]>["details"]) => void;
  busy: boolean;
}) {
  const { t, lang } = useAdmin();
  const O = t.orders;
  const [d, setD] = useState(details);
  const set = (patch: Partial<typeof d>) => setD((x) => ({ ...x, ...patch }));
  return (
    <form
      className={o.inlineForm}
      onSubmit={(ev) => {
        ev.preventDefault();
        onSave(d);
      }}
    >
      <label className={m.field}>
        <span>{O.openingLine}</span>
        <input className={m.input} value={d.generalText} maxLength={200} onChange={(ev) => set({ generalText: ev.target.value })} />
      </label>
      <div className={m.twoCols}>
        <label className={m.field}>
          <span>{O.nameA}</span>
          <input className={m.input} value={d.partnerA} maxLength={40} onChange={(ev) => set({ partnerA: ev.target.value })} />
        </label>
        <label className={m.field}>
          <span>{O.nameB}</span>
          <input className={m.input} value={d.partnerB} maxLength={40} onChange={(ev) => set({ partnerB: ev.target.value })} />
        </label>
      </div>
      <div className={m.field}>
        <span>{O.dateTime}</span>
        <DateTimePicker value={d.date} onChange={(date) => set({ date })} lang={lang} />
      </div>
      <div className={m.twoCols}>
        <label className={m.field}>
          <span>{O.venue}</span>
          <input className={m.input} value={d.venueName} maxLength={80} onChange={(ev) => set({ venueName: ev.target.value })} />
        </label>
        <label className={m.field}>
          <span>{O.address}</span>
          <input className={m.input} value={d.venueAddress} maxLength={120} onChange={(ev) => set({ venueAddress: ev.target.value })} />
        </label>
      </div>
      <label className={m.field}>
        <span>{O.mapsUrl}</span>
        <input className={m.input} dir="ltr" value={d.mapsUrl} onChange={(ev) => set({ mapsUrl: ev.target.value })} />
      </label>
      <label className={m.field}>
        <span>{O.language}</span>
        <select className={m.input} value={d.lang} onChange={(ev) => set({ lang: ev.target.value as Lang })}>
          <option value="ar">عربي</option>
          <option value="en">English</option>
        </select>
      </label>
      <button type="submit" className={m.primary} disabled={busy}>
        {O.save}
      </button>
    </form>
  );
}
