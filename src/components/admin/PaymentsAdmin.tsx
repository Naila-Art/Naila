"use client";

import { useState } from "react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import type { PaymentMethodConfig } from "@/lib/types";
import { UploadError, postJson } from "@/lib/upload-client";
import { useAdmin } from "./AdminLang";
import type { AdminDict } from "@/lib/admin-i18n";

/** Preset names are saved as the method name, so they stay Arabic in the data whatever the dashboard language. */
const presets = (t: AdminDict["payments"]) => [
  { name: "إنستاباي", label: t.presets.instapay, placeholder: "name@instapay" },
  { name: "فودافون كاش", label: t.presets.vodafone, placeholder: "010xxxxxxxx" },
  { name: "أورانج كاش", label: t.presets.orange, placeholder: "012xxxxxxxx" },
  { name: "اتصالات كاش", label: t.presets.etisalat, placeholder: "011xxxxxxxx" },
  { name: "تحويل بنكي", label: t.presets.bank, placeholder: t.bankPlaceholder },
];

function errorText(t: AdminDict["payments"], code: string): string {
  const m = code.match(/^method_(\d+)_(name|account)$/);
  if (m) return t.methodError(m[1], m[2] as "name" | "account");
  if (code === "one_card_method") return t.oneCardMethod;
  return t.saveFailed;
}

/** Payment methods the client can choose from, in this order. */
export default function PaymentsAdmin({ initial, paymobReady }: { initial: PaymentMethodConfig[]; paymobReady: boolean }) {
  const { t, lang, dir } = useAdmin();
  const P = t.payments;
  const PRESETS = presets(P);
  const [list, setList] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(list) !== JSON.stringify(saved);

  const set = (i: number, patch: Partial<PaymentMethodConfig>) => setList((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, d: -1 | 1) =>
    setList((l) => {
      const n = [...l];
      const j = i + d;
      if (j < 0 || j >= n.length) return l;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const add = (name = "") =>
    setList((l) => [...l, { id: `pm_${Date.now().toString(36)}`, name, kind: "transfer", account: "", active: false }]);

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const { methods } = await postJson<{ methods: PaymentMethodConfig[] }>("/api/admin/payments", { methods: list }, "PUT");
      setList(methods);
      setSaved(methods);
      setMsg({ ok: true, t: P.saved });
    } catch (err) {
      setMsg({ ok: false, t: errorText(P, err instanceof UploadError ? err.code : "") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`${m.page} ${a.wide}`} dir={dir} lang={lang}>
      <header className={a.pageHead}>
        <h1>{P.title}</h1>
      </header>
      <p className={m.hint}>
        {P.intro}
      </p>

      <div className={a.methods}>
        {list.map((pm, i) => (
          <section key={pm.id} className={m.panel} data-off={!pm.active}>
            <div className={m.panelHead}>
              <h2>{pm.name || P.newMethod}</h2>
              <label className={m.checkRow}>
                <input type="checkbox" checked={pm.active} onChange={(e) => set(i, { active: e.target.checked })} />
                <span>{pm.active ? P.open : P.closed}</span>
              </label>
            </div>

            {pm.kind === "card" ? (
              <p className={m.hint}>
                {P.cardInfo}{" "}
                {paymobReady ? (
                  <span className={m.ok}>{P.paymobReady}</span>
                ) : (
                  <span className={m.warn}>{P.paymobMissing}</span>
                )}
              </p>
            ) : (
              <>
                <label className={m.field}>
                  <span>{P.clientName}</span>
                  <input className={m.input} value={pm.name} maxLength={40} onChange={(e) => set(i, { name: e.target.value })} />
                </label>
                <label className={m.field}>
                  <span>{P.transferTo}</span>
                  <input
                    className={m.input}
                    dir="ltr"
                    value={pm.account}
                    maxLength={120}
                    placeholder={PRESETS.find((p) => p.name === pm.name)?.placeholder ?? P.accountPlaceholder}
                    onChange={(e) => set(i, { account: e.target.value })}
                  />
                </label>
                <label className={m.field}>
                  <span>{P.instructions}</span>
                  <input
                    className={m.input}
                    value={pm.instructions ?? ""}
                    maxLength={300}
                    placeholder={P.instructionsPlaceholder}
                    onChange={(e) => set(i, { instructions: e.target.value || undefined })}
                  />
                </label>
              </>
            )}

            <div className={m.inlineActions}>
              <button type="button" className={m.secondary} disabled={i === 0} onClick={() => move(i, -1)} aria-label={P.up}>
                ↑
              </button>
              <button type="button" className={m.secondary} disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={P.down}>
                ↓
              </button>
              {pm.kind === "transfer" && (
                <button
                  type="button"
                  className={m.linkBtn}
                  onClick={() => confirm(P.confirmDelete(pm.name || P.thisMethod)) && setList((l) => l.filter((_, j) => j !== i))}
                >
                  {P.delete}
                </button>
              )}
            </div>
          </section>
        ))}
      </div>

      <section className={m.panel}>
        <h2>{P.addTitle}</h2>
        <div className={m.inlineActions}>
          {PRESETS.filter((p) => !list.some((x) => x.name === p.name)).map((p) => (
            <button key={p.name} type="button" className={m.chip} onClick={() => add(p.name)}>
              + {p.label}
            </button>
          ))}
          <button type="button" className={m.chip} onClick={() => add()}>
            {P.addOther}
          </button>
        </div>
      </section>

      <div className={a.saveBar}>
        {msg && <p className={msg.ok ? m.ok : m.error}>{msg.t}</p>}
        <div className={m.inlineActions}>
          <button type="button" className={m.primary} disabled={!dirty || busy} onClick={save}>
            {busy ? P.saving : dirty ? P.save : P.noChanges}
          </button>
          {dirty && (
            <button type="button" className={m.secondary} onClick={() => setList(saved)}>
              {P.undo}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
