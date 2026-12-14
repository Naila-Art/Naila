import test from "node:test";
import assert from "node:assert/strict";
import { fbclidFrom, isSameOrigin, metaUserData, sha256, visitorFrom } from "../src/lib/meta-capi";
import { metaPurchasePayload } from "../src/lib/meta-purchases";

const req = (headers: Record<string, string>) => new Request("https://naila.cc/api/x", { method: "POST", headers });

test("visitorFrom reads user agent, client IP and country", () => {
  assert.equal(visitorFrom(req({})), null);
  assert.deepEqual(
    visitorFrom(req({ "user-agent": "Safari", "x-forwarded-for": "41.33.1.2, 10.0.0.1", "x-vercel-ip-country": "EG" })),
    { userAgent: "Safari", ip: "41.33.1.2", country: "eg" },
  );
  assert.deepEqual(
    visitorFrom(req({ "user-agent": "Safari", "cf-connecting-ip": "2001:db8::1", "x-forwarded-for": "1.1.1.1", "cf-ipcountry": "XX" })),
    { userAgent: "Safari", ip: "2001:db8::1" },
  );
  assert.deepEqual(visitorFrom(req({ "user-agent": "Safari", "x-forwarded-for": "<script>" })), { userAgent: "Safari" });
});

test("metaUserData hashes identifiers and never sends the receipt in clear", () => {
  const data = metaUserData({ userAgent: "UA", ip: "1.2.3.4", country: "eg", fbp: "fb.1.1700000000000.123" }, "receipt-1", "+201001234567");
  assert.deepEqual(data, {
    client_user_agent: "UA",
    client_ip_address: "1.2.3.4",
    fbp: "fb.1.1700000000000.123",
    country: [sha256("eg")],
    ph: [sha256("201001234567")],
    external_id: [sha256("naila:visitor:receipt-1")],
  });
  assert.ok(!JSON.stringify(data).includes("receipt-1"));
});

test("Purchase payload keeps a deterministic event_id and full match data", () => {
  const payload = metaPurchasePayload(
    { id: "o1", total: 500, paidAt: "2026-12-14T10:00:00.000Z", clientPhone: "+201001234567" },
    { receipt: "r", userAgent: "UA", ip: "1.2.3.4", country: "eg" },
  );
  assert.equal(payload.event_id, sha256("naila:purchase:o1"));
  assert.equal(payload.user_data.client_ip_address, "1.2.3.4");
  assert.deepEqual(payload.user_data.external_id, [sha256("naila:visitor:r")]);
});

test("fbclidFrom and isSameOrigin reject untrusted input", () => {
  assert.equal(fbclidFrom("https://naila.cc/?fbclid=IwAR0abc_-9"), "IwAR0abc_-9");
  assert.equal(fbclidFrom("https://naila.cc/?fbclid=a%20b"), undefined);
  assert.equal(fbclidFrom("not a url"), undefined);
  assert.equal(isSameOrigin(req({ origin: "https://naila.cc", host: "naila.cc" })), true);
  assert.equal(isSameOrigin(req({ origin: "https://evil.example", host: "naila.cc" })), false);
});
