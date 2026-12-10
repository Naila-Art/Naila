import "server-only";
import { createSign } from "node:crypto";
import { after } from "next/server";
import { CATEGORIES, HOLDERS, METHODS, PARTNERS, PRODUCTS, label, summarize, type BooksConfig, type LedgerEntry } from "./books";
import { getBooksConfig, listLedger } from "./store";

/**
 * Mirrors the company books into a Google Sheet so partners can read them there too.
 * The app stays the source of truth: every sync rewrites the tabs from scratch.
 * Env: GOOGLE_SERVICE_ACCOUNT_JSON (base64 of the key file) and BOOKS_SHEET_ID.
 */

const TABS = { ledger: "الدفتر", summary: "الملخص", partners: "الشركاء", budget: "الميزانية" } as const;
const API = "https://sheets.googleapis.com/v4/spreadsheets";

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

let cached: { token: string; exp: number } | null = null;

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const sa = JSON.parse(text) as ServiceAccount;
    return sa.client_email && sa.private_key ? sa : null;
  } catch {
    return null;
  }
}

export const sheetSyncEnabled = () => Boolean(process.env.BOOKS_SHEET_ID && serviceAccount());

async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp - 60 > now) return cached.token;
  const aud = sa.token_uri ?? "https://oauth2.googleapis.com/token";
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud,
    iat: now,
    exp: now + 3600,
  })}`;
  const signature = createSign("RSA-SHA256").update(unsigned).sign(sa.private_key, "base64url");
  const res = await fetch(aud, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: data.access_token, exp: now + data.expires_in };
  return data.access_token;
}

type Cell = string | number;

function rows(entries: LedgerEntry[], config: BooksConfig): Record<keyof typeof TABS, Cell[][]> {
  const ar = (list: Parameters<typeof label>[0], id: string) => (id ? label(list, id, "ar") : "");
  const s = summarize(entries, config);
  const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  const ledger: Cell[][] = [
    ["التاريخ", "الوصف", "النوع", "البند", "المنتج", "المبلغ (ج.م)", "الفلوس عند", "الشريك", "طريقة الدفع", "ملاحظات", "سجّلها", "المصدر", "المعرّف"],
    ...sorted.map((e) => [
      e.date,
      e.description,
      e.type === "in" ? "داخل" : "خارج",
      ar(CATEGORIES, e.category),
      ar(PRODUCTS, e.product),
      e.type === "in" ? e.amount : -e.amount,
      ar(HOLDERS, e.holder),
      ar(PARTNERS, e.partner),
      ar(METHODS, e.method),
      e.notes,
      e.createdBy,
      e.source === "voice" ? "صوت" : e.source === "text" ? "كتابة" : "يدوي",
      e.id,
    ]),
  ];

  const summary: Cell[][] = [
    ["البند", "القيمة (ج.م)"],
    ["الإيرادات", s.income],
    ["تمويل الشركاء", s.funding],
    ["المصروفات", s.expenses],
    ["صافي الربح", s.profit],
    ["الكاش في خزنة الشركة", s.cash],
    [],
    ["المنتج", "داخل", "خارج"],
    ...s.byProduct.map((p) => [ar(PRODUCTS, p.id), p.in, p.out]),
    [],
    ["الشهر", "داخل", "خارج"],
    ...s.byMonth.map((m) => [m.month, m.in, m.out]),
    [],
    ["البند", "النوع", "الإجمالي"],
    ...s.byCategory.filter((c) => c.total).map((c) => [ar(CATEGORIES, c.id), c.type === "in" ? "داخل" : "خارج", c.total]),
    [],
    ["آخر تحديث", new Date().toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })],
  ];

  const partners: Cell[][] = [
    ["الشريك", "نسبة الملكية", "نصيبه من المصاريف", "دفع", "اترد له", "الصافي", "المفروض يدفع", "الرصيد"],
    ...s.settlement.map((p) => [ar(PARTNERS, p.id), p.ownership, p.share, p.putIn, p.paidBack, p.net, p.should, p.balance]),
    [],
    ["ديون المنتور", "المستحق", "اتخصم", "اتدفع كاش", "الباقي"],
    ...s.debts.map((d) => [ar(PARTNERS, d.partner), d.owed, d.used, d.paidCash, d.left]),
  ];

  const budget: Cell[][] = [
    ["البند", "الوصف", "من", "إلى", "المخطط", "المصروف", "الباقي"],
    ...s.budget.map((b) => [ar(CATEGORIES, b.category), b.label, b.from, b.to, b.planned, b.spent, b.left]),
  ];

  return { ledger, summary, partners, budget };
}

async function call(token: string, path: string, body?: object, method = "POST") {
  const res = await fetch(`${API}/${process.env.BOOKS_SHEET_ID}${path}`, {
    method: body ? method : "GET",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`sheets ${path.split("?")[0] || "/"} ${res.status}`);
  return res.json();
}

/** Rewrites every tab. Never throws: a failed sync is logged and the next save retries. */
export async function syncBooksSheet(entries: LedgerEntry[], config: BooksConfig): Promise<boolean> {
  const sa = serviceAccount();
  if (!sa || !process.env.BOOKS_SHEET_ID) return false;
  try {
    const token = await accessToken(sa);
    const meta = (await call(token, "?fields=sheets.properties(sheetId,title)")) as {
      sheets: { properties: { sheetId: number; title: string } }[];
    };
    const existing = new Set(meta.sheets.map((x) => x.properties.title));
    const missing = Object.values(TABS).filter((t) => !existing.has(t));
    if (missing.length) {
      await call(token, ":batchUpdate", {
        requests: missing.map((title) => ({
          addSheet: { properties: { title, rightToLeft: true, gridProperties: { frozenRowCount: 1 } } },
        })),
      });
      // Drop Google's default empty tab once ours exist.
      const blank = meta.sheets.find((x) => !Object.values(TABS).includes(x.properties.title as never) && /^(Sheet1|ورقة1|Feuille 1)$/.test(x.properties.title));
      if (blank) await call(token, ":batchUpdate", { requests: [{ deleteSheet: { sheetId: blank.properties.sheetId } }] }).catch(() => {});
    }
    const data = rows(entries, config);
    const range = (t: string) => `'${t}'!A1:Z`;
    await call(token, "/values:batchClear", { ranges: Object.values(TABS).map(range) });
    await call(token, "/values:batchUpdate", {
      valueInputOption: "RAW",
      data: (Object.keys(TABS) as (keyof typeof TABS)[]).map((k) => ({ range: `'${TABS[k]}'!A1`, values: data[k] })),
    });
    return true;
  } catch (err) {
    console.error("books sheet sync failed", err instanceof Error ? err.message : err);
    return false;
  }
}

/** Runs the sync after the response is sent, so saving never waits on Google. */
export function queueBooksSheetSync() {
  if (!sheetSyncEnabled()) return;
  after(async () => {
    await syncBooksSheet(await listLedger(), await getBooksConfig());
  });
}
