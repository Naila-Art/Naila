import { books } from "./admin-copy/books";
import { common } from "./admin-copy/common";
import { finance } from "./admin-copy/finance";
import { home } from "./admin-copy/home";
import { login } from "./admin-copy/login";
import { meta } from "./admin-copy/meta";
import { music } from "./admin-copy/music";
import { orders } from "./admin-copy/orders";
import { pager } from "./admin-copy/pager";
import { payments } from "./admin-copy/payments";
import { pricing } from "./admin-copy/pricing";
import { settings } from "./admin-copy/settings";
import { shell } from "./admin-copy/shell";
import { team } from "./admin-copy/team";
import { templates } from "./admin-copy/templates";

/**
 * Admin dashboard language. Kept apart from the storefront's i18n (src/lib/i18n.ts):
 * Arabic is the default, English is opt-in through the toggle and remembered in a cookie
 * (same style as the storefront's LANG_COOKIE) so server components render the right language.
 */
export type AdminLang = "ar" | "en";

export const ADMIN_LANG_COOKIE = "naila_admin_lang";

export function parseAdminLang(value: string | undefined | null): AdminLang {
  return value === "en" ? "en" : "ar";
}

/** Locale for number and date formatting. */
export const ADMIN_LOCALE: Record<AdminLang, string> = { ar: "ar-EG", en: "en-GB" };
export const ADMIN_DIR: Record<AdminLang, "rtl" | "ltr"> = { ar: "rtl", en: "ltr" };

export const adminDict = {
  ar: {
    common: common.ar, shell: shell.ar, login: login.ar, home: home.ar, meta: meta.ar, pager: pager.ar, team: team.ar,
    settings: settings.ar, payments: payments.ar, pricing: pricing.ar, templates: templates.ar, music: music.ar,
    orders: orders.ar, finance: finance.ar, books: books.ar,
  },
  en: {
    common: common.en, shell: shell.en, login: login.en, home: home.en, meta: meta.en, pager: pager.en, team: team.en,
    settings: settings.en, payments: payments.en, pricing: pricing.en, templates: templates.en, music: music.en,
    orders: orders.en, finance: finance.en, books: books.en,
  },
};

export type AdminDict = (typeof adminDict)["ar"];
