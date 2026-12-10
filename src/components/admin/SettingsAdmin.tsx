"use client";

import { useState, type FormEvent } from "react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import Icon from "../Icon";
import { UploadError, postJson } from "@/lib/upload-client";
import { useAdmin } from "./AdminLang";

interface Settings {
  brand: string;
  whatsapp: string;
  socials: { facebook: string; instagram: string; tiktok: string };
}

/** Brand, WhatsApp and social links shown on the site (header, footer, contact buttons). */
export default function SettingsAdmin({ initial }: { initial: Settings }) {
  const { t, lang, dir } = useAdmin();
  const S = t.settings;
  const [s, setS] = useState<Settings>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const setSocial = (k: keyof Settings["socials"], v: string) => setS((x) => ({ ...x, socials: { ...x.socials, [k]: v } }));

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await postJson("/api/admin/settings", s, "PUT");
      setMsg({ ok: true, t: S.saved });
    } catch (err) {
      setMsg({ ok: false, t: S.errors[err instanceof UploadError ? err.code : ""] ?? S.saveFailed });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`${m.page} ${a.wide}`} dir={dir} lang={lang}>
      <header className={a.pageHead}>
        <h1>{S.title}</h1>
      </header>
      <form className={a.twoPanels} onSubmit={save}>
        <section className={m.panel}>
          <h2>{S.brandPanel}</h2>
          <label className={m.field}>
            <span>{S.brand}</span>
            <input className={m.input} value={s.brand} maxLength={40} onChange={(e) => setS({ ...s, brand: e.target.value })} />
          </label>
          <label className={m.field}>
            <span className={a.labelIcon}>
              <Icon name="whatsapp" /> {S.whatsapp}
            </span>
            <input
              className={m.input}
              dir="ltr"
              inputMode="tel"
              placeholder="01001234567"
              value={s.whatsapp}
              onChange={(e) => setS({ ...s, whatsapp: e.target.value })}
            />
          </label>
        </section>
        <section className={m.panel}>
          <h2>{S.socialsPanel}</h2>
          <label className={m.field}>
            <span className={a.labelIcon}>
              <Icon name="facebook" /> {S.facebook}
            </span>
            <input className={m.input} dir="ltr" placeholder="https://facebook.com/..." value={s.socials.facebook} onChange={(e) => setSocial("facebook", e.target.value)} />
          </label>
          <label className={m.field}>
            <span className={a.labelIcon}>
              <Icon name="instagram" /> {S.instagram}
            </span>
            <input className={m.input} dir="ltr" placeholder="https://instagram.com/..." value={s.socials.instagram} onChange={(e) => setSocial("instagram", e.target.value)} />
          </label>
          <label className={m.field}>
            <span className={a.labelIcon}>
              <Icon name="tiktok" /> {S.tiktok}
            </span>
            <input className={m.input} dir="ltr" placeholder="https://tiktok.com/@..." value={s.socials.tiktok} onChange={(e) => setSocial("tiktok", e.target.value)} />
          </label>
          <p className={m.hint}>{S.leaveEmpty}</p>
        </section>
        <div>
          {msg && <p className={msg.ok ? m.ok : m.error}>{msg.t}</p>}
          <button className={m.primary} type="submit" disabled={busy}>
            {busy ? S.saving : S.save}
          </button>
        </div>
      </form>
    </main>
  );
}
