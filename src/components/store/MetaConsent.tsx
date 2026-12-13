"use client";

import { useEffect, useState } from "react";
import { langPath } from "@/lib/locale";
import { useSiteLang } from "@/lib/site-lang";
import type { MetaConsentChoice } from "@/lib/meta-consent";
import StorefrontMetaPixel, { pauseMetaPixel } from "./StorefrontMetaPixel";
import styles from "./meta-consent.module.css";

const copy = {
  en: {
    title: "Advertising privacy",
    detail: "Allow Meta to measure visits and paid orders from Facebook and Instagram ads. Your choice does not affect invitations or checkout.",
    allow: "Allow Meta tracking",
    deny: "Keep it off",
    stateAllow: "Meta tracking is allowed on this browser.",
    stateDeny: "Meta tracking is off on this browser.",
    error: "We couldn’t save your choice. Please try again.",
    privacy: "Privacy & cookie settings",
  },
  ar: {
    title: "خصوصية الإعلانات",
    detail: "اسمح لـ Meta بقياس الزيارات والطلبات المدفوعة من إعلانات فيسبوك وإنستغرام. اختيارك لا يؤثر على الدعوات أو الدفع.",
    allow: "السماح بتتبع Meta",
    deny: "عدم السماح",
    stateAllow: "تتبع Meta مسموح على هذا المتصفح.",
    stateDeny: "تتبع Meta متوقف على هذا المتصفح.",
    error: "تعذّر حفظ اختيارك. حاول مرة أخرى.",
    privacy: "الخصوصية وإعدادات ملفات الارتباط",
  },
};
const CHOICE_KEY = "naila_meta_choice";

export default function MetaConsent({ initial, pixelId }: { initial: MetaConsentChoice | null; pixelId?: string }) {
  const { lang } = useSiteLang();
  const text = copy[lang];
  const [choice, setChoice] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const inSettings = !pixelId;

  useEffect(() => {
    function applyRevocation() {
      pauseMetaPixel();
      setChoice("deny");
    }
    function onStorage(event: StorageEvent) {
      if (event.key === CHOICE_KEY && event.newValue === "deny") applyRevocation();
    }
    function onRestore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      try {
        if (localStorage.getItem(CHOICE_KEY) === "deny") applyRevocation();
      } catch {
        // Browser storage can be disabled.
      }
    }
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onRestore);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", onRestore);
    };
  }, []);

  async function save(next: MetaConsentChoice) {
    setSaving(true);
    setError(false);
    try {
      const response = await fetch("/api/marketing/consent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ choice: next }),
      });
      if (!response.ok) throw new Error();
      if (next === "deny") pauseMetaPixel();
      setChoice(next);
      try {
        localStorage.setItem(CHOICE_KEY, next);
      } catch {
        // Cookies remain the source of truth when browser storage is unavailable.
      }
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {pixelId && choice === "allow" && <StorefrontMetaPixel pixelId={pixelId} />}
      {!inSettings && <footer className={styles.footer}><a href={langPath(lang, "/privacy")}>{text.privacy}</a></footer>}
      {(inSettings || !choice) && (
        <section
          className={inSettings ? styles.settings : styles.prompt}
          dir={lang === "ar" ? "rtl" : "ltr"}
          aria-label={text.title}
        >
          <div>
            <h2>{text.title}</h2>
            <p>{inSettings && choice ? (choice === "allow" ? text.stateAllow : text.stateDeny) : text.detail}</p>
            {!inSettings && <a href={langPath(lang, "/privacy")}>{text.privacy}</a>}
            {error && <p role="alert">{text.error}</p>}
          </div>
          <div className={styles.actions}>
            <button type="button" disabled={saving || choice === "deny"} onClick={() => void save("deny")}>{text.deny}</button>
            <button type="button" disabled={saving || choice === "allow"} onClick={() => void save("allow")}>{text.allow}</button>
          </div>
        </section>
      )}
    </>
  );
}
