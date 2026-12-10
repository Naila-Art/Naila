"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ADMIN_DIR, ADMIN_LANG_COOKIE, ADMIN_LOCALE, adminDict, type AdminDict, type AdminLang } from "@/lib/admin-i18n";
import s from "./lang-toggle.module.css";

interface AdminLangValue {
  lang: AdminLang;
  dir: "rtl" | "ltr";
  locale: string;
  t: AdminDict;
  setLang: (next: AdminLang) => void;
}

const AdminLangContext = createContext<AdminLangValue | null>(null);

/** Provides the admin language (from the cookie, read on the server) to every client component. */
export function AdminLangProvider({ initialLang, children }: { initialLang: AdminLang; children: ReactNode }) {
  const router = useRouter();
  const [lang, setLangState] = useState(initialLang);
  useEffect(() => setLangState(initialLang), [initialLang]);

  const setLang = useCallback(
    (next: AdminLang) => {
      try {
        document.cookie = `${ADMIN_LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      } catch {
        // Cookies blocked: the choice still applies until the next load.
      }
      setLangState(next);
      router.refresh(); // server components re-render in the new language
    },
    [router],
  );

  const value = useMemo<AdminLangValue>(
    () => ({ lang, dir: ADMIN_DIR[lang], locale: ADMIN_LOCALE[lang], t: adminDict[lang], setLang }),
    [lang, setLang],
  );
  return <AdminLangContext.Provider value={value}>{children}</AdminLangContext.Provider>;
}

export function useAdmin(): AdminLangValue {
  const ctx = useContext(AdminLangContext);
  if (!ctx) throw new Error("useAdmin must be used inside AdminLangProvider");
  return ctx;
}

/** EN / عربي switch. Shows the language you would switch to. */
export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang, t } = useAdmin();
  const next: AdminLang = lang === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      className={`${s.toggle} ${className ?? ""}`}
      onClick={() => setLang(next)}
      lang={next}
      aria-label={t.common.switchLanguage}
      title={t.common.switchLanguage}
    >
      <span aria-hidden>{lang === "ar" ? "EN" : "عربي"}</span>
    </button>
  );
}
