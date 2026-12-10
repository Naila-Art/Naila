"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import m from "../manage/manage.module.css";
import a from "./admin.module.css";
import { UploadError, postJson } from "@/lib/upload-client";
import { LangToggle, useAdmin } from "./AdminLang";

export default function LoginForm({ firstRun, next = "/admin" }: { firstRun: boolean; next?: string }) {
  const router = useRouter();
  const { t, lang, dir } = useAdmin();
  const L = t.login;
  const errors: Record<string, string> = {
    ...L.errors,
    locked: t.common.locked,
    invalid_code: t.common.invalidCode,
    weak_password: t.common.weakPassword,
  };
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (firstRun) await postJson("/api/admin/setup", { code, name, email, password });
      else await postJson("/api/admin/login", { email, password });
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError(errors[err instanceof UploadError ? err.code : ""] ?? t.common.genericError);
      setBusy(false);
    }
  }

  return (
    <main className={a.loginPage} dir={dir} lang={lang}>
      <LangToggle className={a.loginLang} />
      <form className={`${m.panel} ${a.loginCard}`} onSubmit={submit}>
        <h1>{firstRun ? L.firstAccount : L.signIn}</h1>
        <p className={m.hint}>
          {firstRun ? L.firstRunHint : L.subtitle}
        </p>
        {firstRun && (
          <>
            <label className={m.field}>
              <span>{L.setupCode}</span>
              <input className={m.input} dir="ltr" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" required />
            </label>
            <label className={m.field}>
              <span>{L.yourName}</span>
              <input className={m.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required />
            </label>
          </>
        )}
        <label className={m.field}>
          <span>{L.email}</span>
          <input className={m.input} type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </label>
        <label className={m.field}>
          <span>{L.password}</span>
          <input
            className={m.input}
            type="password"
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={firstRun ? "new-password" : "current-password"}
            minLength={firstRun ? 8 : undefined}
            required
          />
        </label>
        {error && (
          <p className={m.error} role="alert">
            {error}
          </p>
        )}
        <button className={m.primary} type="submit" disabled={busy}>
          {busy ? L.busy : firstRun ? L.createAndEnter : L.enter}
        </button>
      </form>
    </main>
  );
}
