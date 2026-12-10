"use client";

import { useState, type FormEvent } from "react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import { UploadError, postJson } from "@/lib/upload-client";
import { useAdmin } from "./AdminLang";
import type { AdminDict } from "@/lib/admin-i18n";

interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

const errorMap = (t: AdminDict): Record<string, string> => ({
  ...t.team.errors,
  weak_password: t.common.weakPassword,
  invalid_code: t.common.invalidCode,
  locked: t.common.locked,
});

/** Team accounts for the dashboard. Everyone can sign in. */
export default function TeamAdmin({ initial, meId }: { initial: User[]; meId: string }) {
  const { t, lang, dir } = useAdmin();
  const T = t.team;
  const ERRORS = errorMap(t);
  const text = (err: unknown) => ERRORS[err instanceof UploadError ? err.code : ""] ?? t.common.genericError;
  const [users, setUsers] = useState(initial);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; t: string } | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    try {
      const { user } = await postJson<{ user: User }>("/api/admin/team", { code, name, email, password });
      setUsers((u) => [...u, user]);
      setName("");
      setEmail("");
      setPassword("");
      setCode("");
      setMsg({ ok: true, t: T.added(user.name) });
    } catch (err) {
      setMsg({ ok: false, t: text(err) });
    }
  }

  async function remove(u: User) {
    if (!confirm(T.confirmRemove(u.name))) return;
    const res = await fetch(`/api/admin/team?id=${encodeURIComponent(u.id)}`, { method: "DELETE" });
    if (res.ok) setUsers((list) => list.filter((x) => x.id !== u.id));
    else setMsg({ ok: false, t: ERRORS[((await res.json().catch(() => ({}))) as { error?: string }).error ?? ""] ?? T.removeFailed });
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    try {
      await postJson("/api/admin/team", { current, next }, "PATCH");
      setPwMsg({ ok: true, t: T.changed });
      setCurrent("");
      setNext("");
    } catch (err) {
      setPwMsg({ ok: false, t: text(err) });
    }
  }

  return (
    <main className={`${m.page} ${a.wide}`} dir={dir} lang={lang}>
      <header className={a.pageHead}>
        <h1>{T.title}</h1>
      </header>

      <div className={a.twoPanels}>
        <section className={m.panel}>
          <h2>{T.accounts(users.length)}</h2>
          <ul className={m.simpleList}>
            {users.map((u) => (
              <li key={u.id}>
                <span>
                  <strong>{u.name}</strong>
                  {u.id === meId && T.you}
                  <br />
                  <small className={m.hint} dir="ltr">
                    {u.email}
                  </small>
                </span>
                {u.id !== meId && (
                  <button type="button" className={m.linkBtn} onClick={() => remove(u)}>
                    {T.remove}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>

        <form className={m.panel} onSubmit={add}>
          <h2>{T.addTitle}</h2>
          <label className={m.field}>
            <span>{T.name}</span>
            <input className={m.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
          </label>
          <label className={m.field}>
            <span>{T.email}</span>
            <input className={m.input} type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required />
          </label>
          <label className={m.field}>
            <span>{T.initialPassword}</span>
            <input className={m.input} type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} required />
          </label>
          <label className={m.field}>
            <span>{T.setupCode}</span>
            <input className={m.input} type="password" dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" required />
          </label>
          <p className={m.hint}>{T.setupCodeHint}</p>
          {msg && <p className={msg.ok ? m.ok : m.error}>{msg.t}</p>}
          <button className={m.primary} type="submit">
            {T.add}
          </button>
        </form>

        <form className={m.panel} onSubmit={changePassword}>
          <h2>{T.myPasswordTitle}</h2>
          <input className={m.input} type="password" dir="ltr" placeholder={T.currentPlaceholder} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" required />
          <input className={m.input} type="password" dir="ltr" placeholder={T.newPlaceholder} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={8} required />
          {pwMsg && <p className={pwMsg.ok ? m.ok : m.error}>{pwMsg.t}</p>}
          <button className={m.primary} type="submit">
            {T.save}
          </button>
        </form>
      </div>
    </main>
  );
}
