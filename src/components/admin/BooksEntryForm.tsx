"use client";

import { useState } from "react";
import b from "./books.module.css";
import { useAdmin } from "./AdminLang";
import { CATEGORIES, HOLDERS, METHODS, PARTNERS, PRODUCTS, type EntryType, type LedgerEntry } from "@/lib/books";

export interface EntryDraft {
  date: string;
  description: string;
  type: EntryType;
  category: string;
  product: string;
  amount: number;
  holder: string;
  partner: string;
  method: string;
  notes: string;
  transcript?: string;
  missing?: string[];
  source?: LedgerEntry["source"];
}

/** Editable entry: the AI's draft (or an existing row) for a person to check, then save. */
export default function BooksEntryForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: EntryDraft;
  onSave: (entry: Omit<EntryDraft, "missing">) => Promise<string | null>;
  onCancel: () => void;
}) {
  const { t, lang } = useAdmin();
  const B = t.books;
  const [d, setD] = useState<EntryDraft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof EntryDraft>(k: K, v: EntryDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  const cats = CATEGORIES.filter((c) => c.type === d.type);
  function setType(type: EntryType) {
    setD((p) => ({ ...p, type, category: CATEGORIES.find((c) => c.type === type && c.id === p.category)?.id ?? "" }));
  }

  async function save() {
    setBusy(true);
    setError("");
    const entry = { ...d };
    delete entry.missing;
    const err = await onSave(entry);
    setBusy(false);
    if (err) setError(B.errors[err] ?? B.errors.generic);
  }

  return (
    <div className={b.capture}>
      {d.transcript && (
        <p className={b.heard}>
          <small>{B.heard}</small>
          {d.transcript}
        </p>
      )}
      {d.missing && d.missing.length > 0 && (
        <div className={b.missing}>
          {B.missing}
          <ul>
            {d.missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      <div className={b.form}>
        <div className={b.toggle} role="radiogroup" aria-label={B.fields.type}>
          {(["out", "in"] as const).map((ty) => (
            <button key={ty} type="button" role="radio" data-type={ty} aria-checked={d.type === ty} onClick={() => setType(ty)}>
              {B[ty]}
            </button>
          ))}
        </div>
        <label>
          {B.fields.amount}
          <input
            type="number"
            inputMode="decimal"
            min={0}
            value={d.amount || ""}
            onChange={(e) => set("amount", Number(e.target.value))}
          />
        </label>
        <label className={b.wide}>
          {B.fields.description}
          <input value={d.description} maxLength={200} onChange={(e) => set("description", e.target.value)} />
        </label>
        <label>
          {B.fields.category}
          <select value={d.category} onChange={(e) => set("category", e.target.value)}>
            <option value="">{B.fields.none}</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c[lang]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {B.fields.product}
          <select value={d.product} onChange={(e) => set("product", e.target.value)}>
            {PRODUCTS.map((p) => (
              <option key={p.id} value={p.id}>
                {p[lang]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {B.fields.holder}
          <select value={d.holder} onChange={(e) => set("holder", e.target.value)}>
            {HOLDERS.map((h) => (
              <option key={h.id} value={h.id}>
                {h[lang]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {B.fields.partner}
          <select value={d.partner} onChange={(e) => set("partner", e.target.value)}>
            <option value="">{B.fields.none}</option>
            {PARTNERS.map((p) => (
              <option key={p.id} value={p.id}>
                {p[lang]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {B.fields.method}
          <select value={d.method} onChange={(e) => set("method", e.target.value)}>
            <option value="">{B.fields.none}</option>
            {METHODS.map((m) => (
              <option key={m.id} value={m.id}>
                {m[lang]}
              </option>
            ))}
          </select>
        </label>
        <label>
          {B.fields.date}
          <input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} />
        </label>
        <label className={b.wide}>
          {B.fields.notes}
          <input value={d.notes} maxLength={500} onChange={(e) => set("notes", e.target.value)} />
        </label>
      </div>

      {error && <p className={b.error}>{error}</p>}
      <div className={b.formActions}>
        <button type="button" className={b.btnGhost} onClick={onCancel} disabled={busy}>
          {B.cancel}
        </button>
        <button type="button" className={b.btn} onClick={save} disabled={busy}>
          {busy ? B.saving : B.save}
        </button>
      </div>
    </div>
  );
}
