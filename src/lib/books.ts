/**
 * Company books: every pound the company (Naila and the partners' other products) takes in or pays out.
 * Same structure as the "Naila Finances" Numbers sheet agreed after the 10 Dec 2026 meeting:
 * a ledger of entries, partner shares and settlement, the Mentor's debts to partners, and budget lines.
 *
 * Pure functions only (no storage), so the rules are unit-tested in tests/books.test.ts.
 */

export type EntryType = "in" | "out";

interface Labeled<Id extends string> {
  id: Id;
  ar: string;
  en: string;
}

export const PARTNERS = [
  { id: "mentor", ar: "المستر", en: "The Mentor" },
  { id: "ziad", ar: "زياد", en: "Ziad" },
  { id: "abdelrahman", ar: "عبد الرحمن", en: "Abdelrahman" },
  { id: "hamed", ar: "أحمد حامد", en: "Ahmed Hamed" },
] as const satisfies readonly Labeled<string>[];
export type PartnerId = (typeof PARTNERS)[number]["id"];

/** Where the money went into, or came out of: the company's own cash or a partner's pocket. */
export const HOLDERS = [{ id: "company", ar: "خزنة الشركة", en: "Company cash" }, ...PARTNERS] as const satisfies readonly Labeled<string>[];
export type HolderId = (typeof HOLDERS)[number]["id"];

export const CATEGORIES = [
  { id: "funding", type: "in", ar: "تمويل من الشركاء", en: "Partner funding" },
  { id: "naila_sales", type: "in", ar: "مبيعات نايلة", en: "Naila sales" },
  { id: "platform_sales", type: "in", ar: "مبيعات منصة المدرسين", en: "Teacher platform sales" },
  { id: "client_project", type: "in", ar: "مشروع عميل", en: "Client project" },
  { id: "other_income", type: "in", ar: "دخل تاني", en: "Other income" },
  { id: "ads", type: "out", ar: "إعلانات وتسويق", en: "Ads / marketing" },
  { id: "video_tools", type: "out", ar: "أدوات الفيديو والمحتوى", en: "Video & content tools" },
  { id: "ai_software", type: "out", ar: "اشتراكات AI وبرامج", en: "AI & software subscriptions" },
  { id: "hosting", type: "out", ar: "استضافة ودومينات", en: "Hosting & domains" },
  { id: "phone", type: "out", ar: "خطوط ومكالمات", en: "Phone lines & calls" },
  { id: "payment_fees", type: "out", ar: "عمولات الدفع", en: "Payment fees" },
  { id: "salaries", type: "out", ar: "مرتبات وعمولات", en: "Salaries & commissions" },
  { id: "office", type: "out", ar: "مكتب وأجهزة", en: "Office & equipment" },
  { id: "legal", type: "out", ar: "ورق وإجراءات قانونية", en: "Legal & paperwork" },
  { id: "repayment", type: "out", ar: "سداد لشريك", en: "Partner repayment" },
  { id: "payout", type: "out", ar: "توزيع أرباح", en: "Profit payout" },
  { id: "other_expense", type: "out", ar: "مصروف تاني", en: "Other expense" },
] as const satisfies readonly (Labeled<string> & { type: EntryType })[];
export type CategoryId = (typeof CATEGORIES)[number]["id"];

export const PRODUCTS = [
  { id: "naila", ar: "نايلة", en: "Naila" },
  { id: "platform", ar: "منصة المدرسين", en: "Teacher platform" },
  { id: "mphone", ar: "MPhone", en: "MPhone" },
  { id: "client", ar: "مشروع عميل", en: "Client project" },
  { id: "general", ar: "الشركة عموماً", en: "Company general" },
] as const satisfies readonly Labeled<string>[];
export type ProductId = (typeof PRODUCTS)[number]["id"];

export const METHODS = [
  { id: "cash", ar: "كاش", en: "Cash" },
  { id: "instapay", ar: "إنستاباي", en: "Instapay" },
  { id: "vodafone_cash", ar: "فودافون كاش", en: "Vodafone Cash" },
  { id: "bank", ar: "تحويل بنكي", en: "Bank transfer" },
  { id: "card", ar: "كارت", en: "Card" },
  { id: "paymob", ar: "باي موب", en: "Paymob" },
  { id: "mentor_debt", ar: "من دين المستر", en: "From Mentor's debt" },
] as const satisfies readonly Labeled<string>[];
export type MethodId = (typeof METHODS)[number]["id"];

export interface LedgerEntry {
  id: string;
  /** YYYY-MM-DD (Cairo date the money moved). */
  date: string;
  description: string;
  type: EntryType;
  category: CategoryId;
  product: ProductId;
  /** EGP, > 0. */
  amount: number;
  holder: HolderId;
  /** Partner this money counts for (funding, paid from own pocket, repayment); empty when none. */
  partner: PartnerId | "";
  method: MethodId | "";
  notes: string;
  /** What was said or typed, when the entry came from the AI. */
  transcript?: string;
  source: "voice" | "text" | "manual";
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export type EntryInput = Omit<LedgerEntry, "id" | "createdBy" | "createdAt" | "updatedAt">;

export interface BudgetLine {
  id: string;
  label: string;
  category: CategoryId;
  from: string;
  to: string;
  planned: number;
  notes: string;
}

export interface BooksConfig {
  /** Ownership; the rest (30%) is reserved. */
  ownership: Record<PartnerId, number>;
  /** The Mentor offered to carry the reserved 30% of costs (not settled yet). */
  mentorCoversReserve: boolean;
  /** What the Mentor owed each partner on 10 Dec 2026, and what he has since paid in cash. */
  mentorDebts: { partner: PartnerId; owed: number; paidCash: number }[];
  budget: BudgetLine[];
}

export const DEFAULT_BOOKS_CONFIG: BooksConfig = {
  ownership: { mentor: 0.2, ziad: 0.2, abdelrahman: 0.2, hamed: 0.1 },
  mentorCoversReserve: false,
  mentorDebts: [
    { partner: "ziad", owed: 5000, paidCash: 0 },
    { partner: "abdelrahman", owed: 10000, paidCash: 0 },
  ],
  budget: [
    {
      id: "ads-first-30",
      label: "إعلانات أول 30 يوم (كل المنتجات)",
      category: "ads",
      from: "2026-12-12",
      to: "2027-01-10",
      planned: 15000,
      notes: "اتفقنا عليها 10 ديسمبر، وبعدها شهر بشهر.",
    },
    { id: "kling", label: "Kling AI لفيديوهات الإعلان", category: "video_tools", from: "2026-12-10", to: "2027-01-10", planned: 400, notes: "" },
  ],
};

const ids = <T extends { id: string }>(list: readonly T[]) => list.map((x) => x.id) as T["id"][];
export const isPartner = (v: unknown): v is PartnerId => ids(PARTNERS).includes(v as PartnerId);
export const isHolder = (v: unknown): v is HolderId => ids(HOLDERS).includes(v as HolderId);
export const isCategory = (v: unknown): v is CategoryId => ids(CATEGORIES).includes(v as CategoryId);
export const isProduct = (v: unknown): v is ProductId => ids(PRODUCTS).includes(v as ProductId);
export const isMethod = (v: unknown): v is MethodId => ids(METHODS).includes(v as MethodId);
export const categoryType = (c: CategoryId): EntryType => CATEGORIES.find((x) => x.id === c)!.type;
export const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

export function label(list: readonly Labeled<string>[], id: string, lang: "ar" | "en"): string {
  return list.find((x) => x.id === id)?.[lang] ?? id;
}

/** Today's date in Cairo, YYYY-MM-DD. */
export function cairoToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(now);
}

const MAX_AMOUNT = 100_000_000;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Validates an entry sent from the dashboard. Returns the cleaned entry or an error code. */
export function parseEntry(input: unknown): { ok: true; value: EntryInput } | { ok: false; error: string } {
  const o = (input ?? {}) as Record<string, unknown>;
  if (!isDate(o.date)) return { ok: false, error: "date" };
  const amount = typeof o.amount === "number" ? Math.round(o.amount * 100) / 100 : NaN;
  if (!(amount > 0 && amount <= MAX_AMOUNT)) return { ok: false, error: "amount" };
  if (!isCategory(o.category)) return { ok: false, error: "category" };
  const type = categoryType(o.category);
  if (o.type !== undefined && o.type !== type) return { ok: false, error: "type" };
  if (!isProduct(o.product)) return { ok: false, error: "product" };
  if (!isHolder(o.holder)) return { ok: false, error: "holder" };
  const partner = o.partner === "" || o.partner === undefined || o.partner === null ? "" : o.partner;
  if (partner !== "" && !isPartner(partner)) return { ok: false, error: "partner" };
  const method = o.method === "" || o.method === undefined || o.method === null ? "" : o.method;
  if (method !== "" && !isMethod(method)) return { ok: false, error: "method" };
  // Partner funding, repayments and payments from a partner's pocket must say which partner they count for.
  const needsPartner = o.category === "funding" || o.category === "repayment" || (type === "out" && o.holder !== "company");
  if (needsPartner && partner === "") return { ok: false, error: "partner_required" };
  if (method === "mentor_debt" && (partner === "" || partner === "mentor")) return { ok: false, error: "mentor_debt_partner" };
  const description = text(o.description, 200);
  if (!description) return { ok: false, error: "description" };
  const source = o.source === "voice" || o.source === "text" ? o.source : "manual";
  const transcript = text(o.transcript, 2000);
  return {
    ok: true,
    value: {
      date: o.date,
      description,
      type,
      category: o.category,
      product: o.product,
      amount,
      holder: o.holder,
      partner: partner as PartnerId | "",
      method: method as MethodId | "",
      notes: text(o.notes, 500),
      source,
      ...(transcript ? { transcript } : {}),
    },
  };
}

export function parseBooksConfig(input: unknown): { ok: true; value: BooksConfig } | { ok: false; error: string } {
  const o = (input ?? {}) as Record<string, unknown>;
  const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : null);
  const own = (o.ownership ?? {}) as Record<string, unknown>;
  const ownership = {} as Record<PartnerId, number>;
  for (const p of PARTNERS) {
    const v = num(own[p.id], 1);
    if (v === null) return { ok: false, error: `ownership_${p.id}` };
    ownership[p.id] = v;
  }
  const total = Object.values(ownership).reduce((a, b) => a + b, 0);
  if (total <= 0 || total > 1.0001) return { ok: false, error: "ownership_total" };
  const mentorDebts: BooksConfig["mentorDebts"] = [];
  for (const d of Array.isArray(o.mentorDebts) ? o.mentorDebts : []) {
    const r = (d ?? {}) as Record<string, unknown>;
    const owed = num(r.owed, MAX_AMOUNT);
    const paidCash = num(r.paidCash, MAX_AMOUNT);
    if (!isPartner(r.partner) || r.partner === "mentor" || owed === null || paidCash === null) return { ok: false, error: "debts" };
    mentorDebts.push({ partner: r.partner, owed, paidCash });
  }
  const budget: BudgetLine[] = [];
  for (const [i, b] of (Array.isArray(o.budget) ? o.budget : []).entries()) {
    const r = (b ?? {}) as Record<string, unknown>;
    const planned = num(r.planned, MAX_AMOUNT);
    const lbl = text(r.label, 120);
    if (!lbl || !isCategory(r.category) || !isDate(r.from) || !isDate(r.to) || r.from > r.to || planned === null) {
      return { ok: false, error: `budget_${i + 1}` };
    }
    const id = typeof r.id === "string" && /^[\w-]{1,40}$/.test(r.id) ? r.id : `b${Date.now().toString(36)}${i}`;
    budget.push({ id, label: lbl, category: r.category, from: r.from, to: r.to, planned, notes: text(r.notes, 300) });
  }
  if (budget.length > 50) return { ok: false, error: "budget_count" };
  return { ok: true, value: { ownership, mentorCoversReserve: o.mentorCoversReserve === true, mentorDebts, budget } };
}

export function withBooksDefaults(c: Partial<BooksConfig> | null | undefined): BooksConfig {
  const parsed = c ? parseBooksConfig({ ...DEFAULT_BOOKS_CONFIG, ...c }) : null;
  return parsed?.ok ? parsed.value : DEFAULT_BOOKS_CONFIG;
}

// ---------------------------------------------------------------------------
// Calculations (same formulas as the Numbers sheet)
// ---------------------------------------------------------------------------

const sum = (list: LedgerEntry[], pick: (e: LedgerEntry) => boolean) =>
  Math.round(list.filter(pick).reduce((a, e) => a + e.amount, 0) * 100) / 100;

/** Each partner's share of expenses: ownership scaled up to 100%, or the Mentor carries the reserve too. */
export function expenseShares(config: BooksConfig): Record<PartnerId, number> {
  const own = config.ownership;
  const total = PARTNERS.reduce((a, p) => a + own[p.id], 0);
  const reserve = Math.max(0, 1 - total);
  const out = {} as Record<PartnerId, number>;
  for (const p of PARTNERS) {
    out[p.id] = config.mentorCoversReserve ? own[p.id] + (p.id === "mentor" ? reserve : 0) : total ? own[p.id] / total : 0;
  }
  return out;
}

/** Money a partner put in: funding credited to them, plus what they paid for the company from their own pocket. */
export const putInBy = (entries: LedgerEntry[], p: PartnerId) =>
  sum(entries, (e) => e.partner === p && ((e.type === "in" && e.category === "funding") || (e.type === "out" && e.holder === p)));

export function summarize(entries: LedgerEntry[], config: BooksConfig) {
  const income = sum(entries, (e) => e.type === "in" && e.category !== "funding");
  const expenses = sum(entries, (e) => e.type === "out" && e.category !== "repayment" && e.category !== "payout");
  const shares = expenseShares(config);

  const partners = PARTNERS.map((p) => {
    const putIn = putInBy(entries, p.id);
    const paidBack = sum(entries, (e) => e.partner === p.id && e.category === "repayment");
    return { id: p.id, ownership: config.ownership[p.id], share: shares[p.id], putIn, paidBack, net: putIn - paidBack };
  });
  const totalNet = partners.reduce((a, p) => a + p.net, 0);
  const settlement = partners.map((p) => {
    const should = Math.round(p.share * totalNet * 100) / 100;
    return { ...p, should, balance: Math.round((p.net - should) * 100) / 100 };
  });
  const funding = partners.reduce((a, p) => a + p.putIn, 0);

  const debts = config.mentorDebts.map((d) => {
    const used = sum(entries, (e) => e.partner === d.partner && e.method === "mentor_debt");
    return { ...d, used, left: d.owed - used - d.paidCash };
  });

  const budget = config.budget.map((b) => {
    const spent = sum(entries, (e) => e.type === "out" && e.category === b.category && e.date >= b.from && e.date <= b.to);
    return { ...b, spent, left: b.planned - spent };
  });

  const byCategory = CATEGORIES.map((c) => ({ id: c.id, type: c.type, total: sum(entries, (e) => e.category === c.id) }));
  const byProduct = PRODUCTS.map((p) => ({
    id: p.id,
    in: sum(entries, (e) => e.product === p.id && e.type === "in" && e.category !== "funding"),
    out: sum(entries, (e) => e.product === p.id && e.type === "out"),
  }));
  const months = [...new Set(entries.map((e) => e.date.slice(0, 7)))].sort().reverse();
  const byMonth = months.map((m) => {
    const inMonth = (e: LedgerEntry) => e.date.startsWith(m);
    return { month: m, in: sum(entries, (e) => inMonth(e) && e.type === "in"), out: sum(entries, (e) => inMonth(e) && e.type === "out") };
  });

  return {
    income,
    funding,
    expenses,
    profit: Math.round((income - expenses) * 100) / 100,
    cash: sum(entries, (e) => e.type === "in" && e.holder === "company") - sum(entries, (e) => e.type === "out" && e.holder === "company"),
    shares,
    settlement,
    debts,
    budget,
    byCategory,
    byProduct,
    byMonth,
  };
}

export type BooksSummary = ReturnType<typeof summarize>;
