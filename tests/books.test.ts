import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BOOKS_CONFIG, expenseShares, parseBooksConfig, parseEntry, summarize, type LedgerEntry } from "../src/lib/books";

const entry = (e: Partial<LedgerEntry>): LedgerEntry => ({
  id: Math.random().toString(36),
  date: "2026-12-13",
  description: "x",
  type: "out",
  category: "ads",
  product: "naila",
  amount: 0,
  holder: "company",
  partner: "",
  method: "",
  notes: "",
  source: "manual",
  createdBy: "t",
  createdAt: "2026-12-13T00:00:00Z",
  ...e,
});

test("expense split scales the 70% to 100%, or the Mentor carries the reserve", () => {
  const s = expenseShares(DEFAULT_BOOKS_CONFIG);
  assert.equal(Math.round(s.mentor * 10000), 2857);
  assert.equal(Math.round(s.hamed * 10000), 1429);
  const c = expenseShares({ ...DEFAULT_BOOKS_CONFIG, mentorCoversReserve: true });
  assert.equal(Math.round(c.mentor * 100), 50);
  assert.equal(Math.round(c.ziad * 100), 20);
});

test("summary matches the Numbers sheet on the same sample rows", () => {
  const rows = [
    entry({ type: "in", category: "funding", amount: 10000, partner: "mentor", method: "instapay", product: "general" }),
    entry({ amount: 3000, method: "card" }),
    entry({ category: "video_tools", amount: 400, holder: "ziad", partner: "ziad" }),
    entry({ type: "in", category: "naila_sales", amount: 600, method: "paymob" }),
    entry({ type: "in", category: "funding", amount: 1000, partner: "abdelrahman", method: "mentor_debt", product: "general" }),
  ];
  const s = summarize(rows, DEFAULT_BOOKS_CONFIG);
  assert.equal(s.income, 600);
  assert.equal(s.funding, 11400);
  assert.equal(s.expenses, 3400);
  assert.equal(s.profit, -2800);
  assert.equal(s.cash, 8600);
  const bal = Object.fromEntries(s.settlement.map((p) => [p.id, Math.round(p.balance)]));
  assert.deepEqual(bal, { mentor: 6743, ziad: -2857, abdelrahman: -2257, hamed: -1629 });
  assert.deepEqual(s.debts.map((d) => d.left), [5000, 9000]);
  assert.equal(s.budget[0].spent, 3000);
  assert.equal(s.budget[1].spent, 400);
});

test("entries are validated before saving", () => {
  const ok = parseEntry({ date: "2026-12-11", description: "ElevenLabs", category: "ai_software", product: "naila", amount: 500, holder: "ziad", partner: "ziad" });
  assert.equal(ok.ok && ok.value.type, "out");
  assert.deepEqual(parseEntry({ date: "2026-12-11", description: "a", category: "ads", product: "naila", amount: 0, holder: "company" }), { ok: false, error: "amount" });
  assert.deepEqual(parseEntry({ date: "2026-12-11", description: "a", category: "funding", product: "general", amount: 5, holder: "company" }), { ok: false, error: "partner_required" });
  assert.deepEqual(parseEntry({ date: "2026-12-11", description: "a", category: "ads", type: "in", product: "naila", amount: 5, holder: "company" }), { ok: false, error: "type" });
  assert.equal(parseBooksConfig(DEFAULT_BOOKS_CONFIG).ok, true);
  assert.deepEqual(parseBooksConfig({ ...DEFAULT_BOOKS_CONFIG, ownership: { mentor: 0.6, ziad: 0.6, abdelrahman: 0, hamed: 0 } }), { ok: false, error: "ownership_total" });
});
