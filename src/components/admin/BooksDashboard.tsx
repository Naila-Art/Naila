"use client";

import { useMemo, useState } from "react";
import b from "./books.module.css";
import Icon from "../Icon";
import { useAdmin } from "./AdminLang";
import BooksEntryForm, { type EntryDraft } from "./BooksEntryForm";
import {
  CATEGORIES,
  HOLDERS,
  METHODS,
  PARTNERS,
  PRODUCTS,
  expenseShares,
  label,
  summarize,
  type BooksConfig,
  type BudgetLine,
  type LedgerEntry,
} from "@/lib/books";

type Tab = "summary" | "ledger" | "partners" | "budget" | "rules";
const TABS: Tab[] = ["summary", "ledger", "partners", "budget", "rules"];

/** The company books: the Numbers sheet's tabs, kept in Naila's database. */
export default function BooksDashboard({ initialEntries, initialConfig }: { initialEntries: LedgerEntry[]; initialConfig: BooksConfig }) {
  const { t, lang, locale } = useAdmin();
  const B = t.books;
  const [tab, setTab] = useState<Tab>("summary");
  const [entries, setEntries] = useState(initialEntries);
  const [config, setConfig] = useState(initialConfig);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [settingsMsg, setSettingsMsg] = useState("");
  const s = useMemo(() => summarize(entries, config), [entries, config]);

  const nf = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const egp = (n: number) => nf.format(n);
  const pct = (n: number) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n * 100)}%`;
  const monthName = (m: string) =>
    new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
  const partnerName = (id: string) => label(PARTNERS, id, lang);

  async function saveEdit(entry: Omit<EntryDraft, "missing">) {
    const res = await fetch("/api/admin/books/entries", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: editing!.id, entry }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return (json.error as string) ?? "generic";
    setEntries((list) => list.map((e) => (e.id === json.entry.id ? json.entry : e)).sort((a, c) => c.date.localeCompare(a.date)));
    setEditing(null);
    return null;
  }

  async function remove(e: LedgerEntry) {
    if (!window.confirm(B.confirmDelete)) return;
    const res = await fetch("/api/admin/books/entries", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: e.id }),
    });
    if (res.ok) setEntries((list) => list.filter((x) => x.id !== e.id));
  }

  async function saveConfig(next: BooksConfig) {
    setSettingsMsg("");
    const res = await fetch("/api/admin/books/config", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ config: next }),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) {
      setConfig(json.config);
      setSettingsMsg(B.settingsSaved);
    } else setSettingsMsg(B.errors[json.error] ?? `${B.errors.generic} (${json.error ?? res.status})`);
  }

  function exportCsv() {
    const F = B.fields;
    const head = [F.date, F.description, F.type, F.category, F.product, F.amount, F.holder, F.partner, F.method, F.notes, B.by];
    const rows = entries.map((e) => [
      e.date,
      e.description,
      B[e.type],
      label(CATEGORIES, e.category, lang),
      label(PRODUCTS, e.product, lang),
      String(e.amount),
      label(HOLDERS, e.holder, lang),
      e.partner ? partnerName(e.partner) : "",
      e.method ? label(METHODS, e.method, lang) : "",
      e.notes,
      e.createdBy,
    ]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = `${B.csvName}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className={b.root}>
      <div className={b.tabs} role="tablist">
        {TABS.map((id) => (
          <button key={id} type="button" role="tab" className={b.chip} data-on={tab === id} aria-selected={tab === id} onClick={() => setTab(id)}>
            {B.tabs[id]}
          </button>
        ))}
      </div>

      {tab === "summary" && (
        <>
          <section className={b.kpis}>
            <div className={b.kpi}>
              <span>{B.kpi.income}</span>
              <strong>{egp(s.income)}</strong>
            </div>
            <div className={b.kpi}>
              <span>{B.kpi.funding}</span>
              <strong>{egp(s.funding)}</strong>
              <small>{B.kpi.fundingNote}</small>
            </div>
            <div className={b.kpi}>
              <span>{B.kpi.expenses}</span>
              <strong>{egp(s.expenses)}</strong>
            </div>
            <div className={b.kpi}>
              <span>{B.kpi.profit}</span>
              <strong className={s.profit < 0 ? b.out : undefined}>{egp(s.profit)}</strong>
            </div>
            <div className={b.kpi}>
              <span>{B.kpi.cash}</span>
              <strong>{egp(s.cash)}</strong>
            </div>
          </section>

          <div className={b.grid2}>
            {(["in", "out"] as const).map((ty) => (
              <section key={ty} className={b.panel}>
                <h2>{ty === "in" ? B.whereFrom : B.whereTo}</h2>
                <table className={b.table}>
                  <tbody>
                    {s.byCategory
                      .filter((c) => c.type === ty)
                      .map((c) => (
                        <tr key={c.id}>
                          <td>{label(CATEGORIES, c.id, lang)}</td>
                          <td className={b.num}>{egp(c.total)}</td>
                        </tr>
                      ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>{B.total}</td>
                      <td className={b.num}>{egp(s.byCategory.filter((c) => c.type === ty).reduce((a, c) => a + c.total, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
              </section>
            ))}
          </div>

          <div className={b.grid2}>
            <section className={b.panel}>
              <h2>{B.byProduct}</h2>
              <table className={b.table}>
                <thead>
                  <tr>
                    <th />
                    <th className={b.num}>{B.in}</th>
                    <th className={b.num}>{B.out}</th>
                    <th className={b.num}>{B.net}</th>
                  </tr>
                </thead>
                <tbody>
                  {s.byProduct.map((p) => (
                    <tr key={p.id}>
                      <td>{label(PRODUCTS, p.id, lang)}</td>
                      <td className={b.num}>{egp(p.in)}</td>
                      <td className={b.num}>{egp(p.out)}</td>
                      <td className={b.num}>{egp(p.in - p.out)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className={b.panel}>
              <h2>{B.byMonth}</h2>
              {s.byMonth.length === 0 ? (
                <p className={b.empty}>{B.empty}</p>
              ) : (
                <table className={b.table}>
                  <thead>
                    <tr>
                      <th />
                      <th className={b.num}>{B.in}</th>
                      <th className={b.num}>{B.out}</th>
                      <th className={b.num}>{B.net}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.byMonth.map((m) => (
                      <tr key={m.month}>
                        <td>{monthName(m.month)}</td>
                        <td className={b.num}>{egp(m.in)}</td>
                        <td className={b.num}>{egp(m.out)}</td>
                        <td className={b.num}>{egp(m.in - m.out)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        </>
      )}

      {tab === "ledger" && (
        <section className={b.panel}>
          <div className={b.headActions}>
            <h2>{B.tabs.ledger}</h2>
            <button type="button" className={`${b.btnGhost} ${b.small}`} style={{ marginInlineStart: "auto" }} onClick={exportCsv} disabled={!entries.length}>
              <Icon name="download" size={16} /> {B.exportCsv}
            </button>
          </div>
          {entries.length === 0 ? (
            <p className={b.empty}>{B.empty}</p>
          ) : (
            <div className={b.tableWrap}>
              <table className={b.table}>
                <thead>
                  <tr>
                    <th>{B.fields.date}</th>
                    <th>{B.fields.description}</th>
                    <th>{B.fields.category}</th>
                    <th>{B.fields.product}</th>
                    <th className={b.num}>{B.fields.amount}</th>
                    <th>{B.fields.holder}</th>
                    <th>{B.fields.partner}</th>
                    <th>{B.fields.method}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id}>
                      <td className={b.num}>{e.date}</td>
                      <td>
                        {e.description}
                        {e.notes && <div className={b.muted}>{e.notes}</div>}
                        <div className={b.muted}>
                          {e.createdBy}
                          {e.source !== "manual" && <> · <span className={b.tag}>{e.source === "voice" ? B.voiceTag : B.textTag}</span></>}
                        </div>
                      </td>
                      <td>{label(CATEGORIES, e.category, lang)}</td>
                      <td>{label(PRODUCTS, e.product, lang)}</td>
                      <td className={`${b.num} ${e.type === "in" ? b.in : b.out}`}>
                        {e.type === "in" ? "+" : "−"}
                        {egp(e.amount)}
                      </td>
                      <td>{label(HOLDERS, e.holder, lang)}</td>
                      <td>{e.partner ? partnerName(e.partner) : ""}</td>
                      <td>{e.method ? label(METHODS, e.method, lang) : ""}</td>
                      <td>
                        <div className={b.rowActions}>
                          <button type="button" className={`${b.btnGhost} ${b.small}`} onClick={() => setEditing(e)} aria-label={B.edit}>
                            <Icon name="edit" size={15} />
                          </button>
                          <button type="button" className={`${b.btnDanger} ${b.small}`} onClick={() => remove(e)} aria-label={B.delete}>
                            <Icon name="trash" size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "partners" && <PartnersTab key={JSON.stringify(config)} config={config} s={s} egp={egp} pct={pct} onSave={saveConfig} msg={settingsMsg} />}

      {tab === "budget" && <BudgetTab key={JSON.stringify(config.budget)} config={config} s={s} egp={egp} onSave={saveConfig} msg={settingsMsg} />}

      {tab === "rules" && (
        <section className={b.panel}>
          <h2>{B.tabs.rules}</h2>
          <p className={b.hint}>{B.rulesHint}</p>
          <ul className={b.rules}>
            {B.rules.map((r, i) => (
              <li key={i}>
                <p>
                  <strong>{r.topic}: </strong>
                  {r.text}
                  {r.when && <small> · {r.when}</small>}
                </p>
                <span className={b.badge} data-s={r.status}>
                  {B.status[r.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && (
        <div className={b.dialog} role="dialog" aria-modal="true" aria-label={B.edit}>
          <div className={b.panel}>
            <h2>{B.edit}</h2>
            <BooksEntryForm initial={{ ...editing, missing: [] }} onSave={saveEdit} onCancel={() => setEditing(null)} />
          </div>
        </div>
      )}
    </div>
  );
}

type Summary = ReturnType<typeof summarize>;

function PartnersTab({
  config,
  s,
  egp,
  pct,
  onSave,
  msg,
}: {
  config: BooksConfig;
  s: Summary;
  egp: (n: number) => string;
  pct: (n: number) => string;
  onSave: (c: BooksConfig) => Promise<void>;
  msg: string;
}) {
  const { t, lang } = useAdmin();
  const B = t.books;
  const [draft, setDraft] = useState(config);
  const reserve = Math.max(0, 1 - PARTNERS.reduce((a, p) => a + draft.ownership[p.id], 0));
  const name = (id: string) => label(PARTNERS, id, lang);
  const shares = expenseShares(draft);

  return (
    <>
      <section className={b.panel}>
        <h2>{B.shares}</h2>
        <p className={b.hint}>{B.sharesHint}</p>
        <label className={b.check}>
          <input type="checkbox" checked={draft.mentorCoversReserve} onChange={(e) => setDraft({ ...draft, mentorCoversReserve: e.target.checked })} />
          {B.mentorCovers}
        </label>
        <div className={b.tableWrap}>
          <table className={b.table}>
            <thead>
              <tr>
                <th />
                <th className={b.num}>{B.ownership}</th>
                <th className={b.num}>{B.share}</th>
                <th className={b.num}>{B.per100}</th>
              </tr>
            </thead>
            <tbody>
              {PARTNERS.map((p) => (
                <tr key={p.id}>
                  <td>{p[lang]}</td>
                  <td className={`${b.num} ${b.cell}`}>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={Math.round(draft.ownership[p.id] * 1000) / 10}
                      onChange={(e) => setDraft({ ...draft, ownership: { ...draft.ownership, [p.id]: Number(e.target.value) / 100 } })}
                      aria-label={`${B.ownership} ${p[lang]}`}
                    />
                  </td>
                  <td className={b.num}>{pct(shares[p.id])}</td>
                  <td className={b.num}>{egp(shares[p.id] * 100)}</td>
                </tr>
              ))}
              <tr>
                <td>{B.reserved}</td>
                <td className={b.num}>{pct(reserve)}</td>
                <td />
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className={b.panel}>
        <h2>{B.settlement}</h2>
        <div className={b.tableWrap}>
          <table className={b.table}>
            <thead>
              <tr>
                <th />
                <th className={b.num}>{B.putIn}</th>
                <th className={b.num}>{B.paidBack}</th>
                <th className={b.num}>{B.netIn}</th>
                <th className={b.num}>{B.should}</th>
                <th className={b.num}>{B.balance}</th>
              </tr>
            </thead>
            <tbody>
              {s.settlement.map((p) => (
                <tr key={p.id}>
                  <td>{name(p.id)}</td>
                  <td className={b.num}>{egp(p.putIn)}</td>
                  <td className={b.num}>{egp(p.paidBack)}</td>
                  <td className={b.num}>{egp(p.net)}</td>
                  <td className={b.num}>{egp(p.should)}</td>
                  <td className={`${b.num} ${p.balance > 0 ? b.in : p.balance < 0 ? b.out : ""}`}>{egp(p.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={b.panel}>
        <h2>{B.debts}</h2>
        <div className={b.tableWrap}>
          <table className={b.table}>
            <thead>
              <tr>
                <th />
                <th className={b.num}>{B.owed}</th>
                <th className={b.num}>{B.used}</th>
                <th className={b.num}>{B.paidCash}</th>
                <th className={b.num}>{B.left}</th>
              </tr>
            </thead>
            <tbody>
              {draft.mentorDebts.map((d, i) => {
                const used = s.debts.find((x) => x.partner === d.partner)?.used ?? 0;
                const edit = (k: "owed" | "paidCash", v: number) =>
                  setDraft({ ...draft, mentorDebts: draft.mentorDebts.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
                return (
                  <tr key={d.partner}>
                    <td>{name(d.partner)}</td>
                    <td className={`${b.num} ${b.cell}`}>
                      <input type="number" min={0} value={d.owed} onChange={(e) => edit("owed", Number(e.target.value))} aria-label={B.owed} />
                    </td>
                    <td className={b.num}>{egp(used)}</td>
                    <td className={`${b.num} ${b.cell}`}>
                      <input type="number" min={0} value={d.paidCash} onChange={(e) => edit("paidCash", Number(e.target.value))} aria-label={B.paidCash} />
                    </td>
                    <td className={b.num}>{egp(d.owed - used - d.paidCash)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className={b.hint}>{B.hamedNote}</p>
        <div className={b.formActions}>
          {msg && <span className={b.muted}>{msg}</span>}
          <button type="button" className={b.btn} onClick={() => onSave(draft)}>
            {B.saveSettings}
          </button>
        </div>
      </section>
    </>
  );
}

function BudgetTab({
  config,
  s,
  egp,
  onSave,
  msg,
}: {
  config: BooksConfig;
  s: Summary;
  egp: (n: number) => string;
  onSave: (c: BooksConfig) => Promise<void>;
  msg: string;
}) {
  const { t, lang } = useAdmin();
  const B = t.books;
  const [lines, setLines] = useState<BudgetLine[]>(config.budget);
  const edit = (i: number, patch: Partial<BudgetLine>) => setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const spentOf = (id: string) => s.budget.find((x) => x.id === id)?.spent ?? 0;

  return (
    <section className={b.panel}>
      <h2>{B.tabs.budget}</h2>
      <div className={b.tableWrap}>
        <table className={b.table}>
          <thead>
            <tr>
              <th>{B.budgetLine}</th>
              <th>{B.fields.category}</th>
              <th>{B.from}</th>
              <th>{B.to}</th>
              <th className={b.num}>{B.planned}</th>
              <th className={b.num}>{B.spent}</th>
              <th className={b.num}>{B.left}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const spent = spentOf(l.id);
              return (
                <tr key={l.id}>
                  <td className={b.cell}>
                    <input value={l.label} onChange={(e) => edit(i, { label: e.target.value })} aria-label={B.budgetLine} style={{ minWidth: 180 }} />
                  </td>
                  <td className={b.cell}>
                    <select value={l.category} onChange={(e) => edit(i, { category: e.target.value as BudgetLine["category"] })} aria-label={B.fields.category}>
                      {CATEGORIES.filter((c) => c.type === "out").map((c) => (
                        <option key={c.id} value={c.id}>
                          {c[lang]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className={b.cell}>
                    <input type="date" value={l.from} onChange={(e) => edit(i, { from: e.target.value })} aria-label={B.from} />
                  </td>
                  <td className={b.cell}>
                    <input type="date" value={l.to} onChange={(e) => edit(i, { to: e.target.value })} aria-label={B.to} />
                  </td>
                  <td className={`${b.num} ${b.cell}`}>
                    <input type="number" min={0} value={l.planned} onChange={(e) => edit(i, { planned: Number(e.target.value) })} aria-label={B.planned} />
                  </td>
                  <td className={b.num}>{egp(spent)}</td>
                  <td className={`${b.num} ${l.planned - spent < 0 ? b.out : ""}`}>{egp(l.planned - spent)}</td>
                  <td>
                    <button type="button" className={`${b.btnDanger} ${b.small}`} onClick={() => setLines((x) => x.filter((_, j) => j !== i))} aria-label={B.removeLine}>
                      <Icon name="trash" size={15} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className={b.formActions}>
        {msg && <span className={b.muted}>{msg}</span>}
        <button
          type="button"
          className={b.btnGhost}
          onClick={() => {
            const today = new Date().toISOString().slice(0, 10);
            setLines((x) => [...x, { id: `b${Date.now().toString(36)}`, label: "", category: "ads", from: today, to: today, planned: 0, notes: "" }]);
          }}
        >
          <Icon name="plus" size={16} /> {B.addLine}
        </button>
        <button type="button" className={b.btn} onClick={() => onSave({ ...config, budget: lines })}>
          {B.saveSettings}
        </button>
      </div>
    </section>
  );
}
