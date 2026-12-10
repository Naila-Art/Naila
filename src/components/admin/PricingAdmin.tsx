"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Music } from "lucide-react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import {
  DEFAULT_PRICING,
  INCLUDED_IN_ALL,
  hasNamedGuests,
  isSelfServe,
  type PackageInfo,
  type Pricing,
  type StepText,
} from "@/lib/pricing";
import { UploadError, postJson } from "@/lib/upload-client";
import { useAdmin } from "./AdminLang";
import type { AdminDict } from "@/lib/admin-i18n";

function errorText(t: AdminDict["pricing"], code: string): string {
  if (t.errors[code]) return t.errors[code];
  const pkg = code.match(/^package_(\d)_(name|price|points|pointsEn)$/);
  if (pkg) return t.pkgError(pkg[1], pkg[2] as "name" | "price" | "points" | "pointsEn");
  const step = code.match(/^step_(\d)_(ar|en)_(title|body)$/);
  if (step) return t.stepError(step[1], step[2] as "ar" | "en", step[3] as "title" | "body");
  return t.saveFailed;
}

/** Whole numbers only; empty input stays editable while typing. */
const toNumber = (v: string) => (v.trim() === "" ? NaN : Number(v));

function describe(t: AdminDict["pricing"], id: PackageInfo["id"]): string {
  const who = isSelfServe(id) ? t.selfServe : t.teamMade;
  return hasNamedGuests(id) ? t.namedGuests(who) : who;
}

/** Packages and prices. Saved prices apply to new orders only. */
export default function PricingAdmin({ initial }: { initial: Pricing }) {
  const { t, lang, dir } = useAdmin();
  const P = t.pricing;
  const [p, setP] = useState<Pricing>(initial);
  const [saved, setSaved] = useState<Pricing>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const dirty = JSON.stringify(p) !== JSON.stringify(saved);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const setPkg = (id: number, patch: Partial<PackageInfo>) =>
    setP((x) => ({ ...x, packages: x.packages.map((pk) => (pk.id === id ? { ...pk, ...patch } : pk)) }));

  const setStep = (i: number, lang: "ar" | "en", patch: Partial<StepText>) =>
    setP((x) => ({
      ...x,
      steps: x.steps.map((s, j) => (j === i ? { ...s, [lang]: { ...s[lang], ...patch } } : s)),
    }));

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { pricing } = await postJson<{ pricing: Pricing }>(`/api/admin/pricing`, { pricing: p }, "PUT");
      setP(pricing);
      setSaved(pricing);
      setMsg({ ok: true, text: P.saved });
    } catch (err) {
      setMsg({ ok: false, text: errorText(P, err instanceof UploadError ? err.code : "") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`${m.page} ${a.wide}`} dir={dir} lang={lang}>
      <header className={a.pageHead}>
        <h1>{P.title}</h1>
        <p className={m.hint}>
          {P.intro((lang === "ar" ? INCLUDED_IN_ALL : P.includedAll).join(" · "))}
        </p>
      </header>

      <form className={a.pricingForm} onSubmit={save}>
        {p.packages.map((pk) => (
          <section key={pk.id} className={m.panel} data-off={!pk.active}>
            <div className={m.panelHead}>
              <h2>
                {P.package(pk.id)}
                <small className={m.hint}> · {describe(P, pk.id)}</small>
              </h2>
              <label className={m.checkRow}>
                <input type="checkbox" checked={pk.active} onChange={(e) => setPkg(pk.id, { active: e.target.checked })} />
                <span>{pk.active ? P.shown : P.hidden}</span>
              </label>
            </div>
            <div className={a.twoCols}>
              <label className={m.field}>
                <span>{P.name}</span>
                <input className={m.input} value={pk.name} maxLength={40} onChange={(e) => setPkg(pk.id, { name: e.target.value })} />
              </label>
              <label className={m.field}>
                <span>{P.priceEgp}</span>
                <input
                  className={m.input}
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={Number.isNaN(pk.price) ? "" : pk.price}
                  onChange={(e) => setPkg(pk.id, { price: toNumber(e.target.value) })}
                />
              </label>
            </div>
            <label className={m.field}>
              <span>{P.priceNote}</span>
              <input
                className={m.input}
                value={pk.priceNote ?? ""}
                maxLength={20}
                onChange={(e) => setPkg(pk.id, { priceNote: e.target.value || undefined })}
              />
            </label>
            <label className={m.field}>
              <span>{P.points}</span>
              <textarea
                className={m.input}
                rows={Math.max(3, pk.points.length + 1)}
                value={pk.points.join("\n")}
                onChange={(e) => setPkg(pk.id, { points: e.target.value.split("\n") })}
              />
            </label>
            <label className={m.field}>
              <span>{P.pointsEn}</span>
              <textarea
                className={m.input}
                dir="ltr"
                rows={Math.max(3, (pk.pointsEn?.length ?? 0) + 1)}
                value={(pk.pointsEn ?? []).join("\n")}
                placeholder={P.pointsEnPlaceholder}
                onChange={(e) => setPkg(pk.id, { pointsEn: e.target.value.split("\n") })}
              />
            </label>
          </section>
        ))}

        <section className={`${m.panel} ${a.addonPanel}`}>
          <div className={m.panelHead}>
            <h2 className={a.musicPanelTitle}>
              <span className={a.musicPanelIcon} aria-hidden="true">
                <Music size={17} strokeWidth={1.6} />
              </span>
              <span>{P.musicTitle}</span>
            </h2>
          </div>
          <div className={a.twoCols}>
            <label className={m.field}>
              <span>{P.addonPrice}</span>
              <input
                className={m.input}
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={Number.isNaN(p.musicAddonPrice) ? "" : p.musicAddonPrice}
                onChange={(e) => setP((x) => ({ ...x, musicAddonPrice: toNumber(e.target.value) }))}
              />
            </label>
            <div className={a.addonInfoNote}>
              <strong>{P.musicBehaviourTitle}</strong>
              <p className={m.hint}>{P.musicBehaviour}</p>
            </div>
          </div>
        </section>

        <section className={`${m.panel} ${a.stepsPanel}`}>
          <div className={m.panelHead}>
            <h2>
              {P.stepsTitle}
              <small className={m.hint}>{P.stepsSub}</small>
            </h2>
          </div>
          <div className={a.stepsGrid}>
          {p.steps.map((step, i) => (
            <fieldset key={i} className={a.stepFields}>
              <legend>{P.step(i + 1)}</legend>
              <div className={a.twoCols}>
                <label className={m.field}>
                  <span>{P.titleAr}</span>
                  <input
                    className={m.input}
                    value={step.ar.title}
                    maxLength={80}
                    onChange={(e) => setStep(i, "ar", { title: e.target.value })}
                  />
                </label>
                <label className={m.field}>
                  <span>{P.titleEn}</span>
                  <input
                    className={m.input}
                    dir="ltr"
                    value={step.en.title}
                    maxLength={80}
                    onChange={(e) => setStep(i, "en", { title: e.target.value })}
                  />
                </label>
                <label className={m.field}>
                  <span>{P.bodyAr}</span>
                  <textarea
                    className={m.input}
                    rows={3}
                    value={step.ar.body}
                    maxLength={240}
                    onChange={(e) => setStep(i, "ar", { body: e.target.value })}
                  />
                </label>
                <label className={m.field}>
                  <span>{P.bodyEn}</span>
                  <textarea
                    className={m.input}
                    dir="ltr"
                    rows={3}
                    value={step.en.body}
                    maxLength={240}
                    onChange={(e) => setStep(i, "en", { body: e.target.value })}
                  />
                </label>
              </div>
            </fieldset>
          ))}
          </div>
        </section>

        <div className={a.saveBar}>
          {msg && (
            <p className={msg.ok ? m.ok : m.error} role={msg.ok ? "status" : "alert"}>
              {msg.text}
            </p>
          )}
          <div className={m.inlineActions}>
            <button className={m.primary} type="submit" disabled={busy || !dirty}>
              {busy ? P.saving : dirty ? P.saveChanges : P.noChanges}
            </button>
            {dirty && (
              <button type="button" className={m.secondary} onClick={() => setP(saved)}>
                {P.undo}
              </button>
            )}
            <button
              type="button"
              className={m.linkBtn}
              onClick={() => confirm(P.confirmReset) && setP(DEFAULT_PRICING)}
            >
              {P.resetPrices}
            </button>
          </div>
        </div>
      </form>
    </main>
  );
}
