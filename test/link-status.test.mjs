import test from "node:test";
import assert from "node:assert/strict";
import {
  brokenReason,
  buildLinkStatusPayload,
  classifyCheck,
  HISTORY_DAYS_LIMIT,
  trackFailures,
  updateHistory
} from "../scripts/link-status.mjs";

test("treats missing pages, missing domains and wrong certificates as broken", () => {
  for (const status of [404, 410]) assert.ok(brokenReason({ status }), String(status));
  for (const errorCode of ["ENOTFOUND", "ERR_TLS_CERT_ALTNAME_INVALID", "CERT_HAS_EXPIRED"]) {
    assert.ok(brokenReason({ errorCode }), errorCode);
  }
});

test("does not call a link broken when the site may only be blocking the check", () => {
  for (const status of [200, 401, 403, 429, 500, 503]) assert.ok(!brokenReason({ status }), String(status));
  for (const errorCode of [undefined, "EAI_AGAIN", "ECONNRESET", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"]) {
    assert.ok(!brokenReason({ errorCode }), errorCode);
  }
});

test("keeps a failing link's start date until the link works again", () => {
  const now = new Date("2026-12-12T00:00:00Z");
  const since = "2026-12-01T00:00:00.000Z";
  const previous = Object.fromEntries(["a", "b", "c"].map((url) => [url, { since, reason: "gone" }]));
  const failures = trackFailures(
    [
      { url: "a", reason: "gone", inconclusive: true },
      { url: "b", reason: null, inconclusive: true },
      { url: "c", reason: null, inconclusive: false },
      { url: "d", reason: "gone", inconclusive: true },
      { url: "e", reason: null, inconclusive: true }
    ],
    previous,
    now
  );

  assert.deepEqual(failures, {
    a: { since, reason: "gone" },
    b: { since, reason: null },
    d: { since: now.toISOString(), reason: "gone" }
  });
});

test("classifies reachable, unconfirmed, and broken checks honestly", () => {
  const ok = classifyCheck({ url: "https://nepalpassport.gov.np/", status: 200, ms: 342.4 });
  assert.equal(ok.state, "reachable");
  assert.equal(ok.status, 200);
  assert.equal(ok.ms, 342);
  assert.equal(ok.https, true);

  const blocked = classifyCheck({ url: "https://edlvrs.dotm.gov.np/", status: 403, error: "HTTP 403", ms: 210 });
  assert.equal(blocked.state, "unconfirmed");
  assert.equal(blocked.note, "HTTP 403");

  const broken = classifyCheck({
    url: "http://dead.example.com/",
    status: 404,
    error: "HTTP 404",
    reason: "the page is missing (HTTP 404)",
    ms: 120
  });
  assert.equal(broken.state, "broken");
  assert.equal(broken.https, false);
  assert.equal(broken.note, "the page is missing (HTTP 404)");
});

test("updates 30-day rolling history once per UTC day and caps at 30 days", () => {
  const day1 = new Date("2026-12-28T06:17:00Z");
  const day1Later = new Date("2026-12-28T18:17:00Z");
  const day2 = new Date("2026-12-29T00:17:00Z");

  const run1 = updateHistory({ "https://a.np/": { state: "unconfirmed" } }, {}, [], day1);
  assert.deepEqual(run1.historyDays, ["2026-12-28"]);
  assert.equal(run1.history["https://a.np/"], "u");

  // Same UTC day updates today's slot in place instead of duplicating the day.
  const run1b = updateHistory({ "https://a.np/": { state: "reachable" } }, run1.history, run1.historyDays, day1Later);
  assert.deepEqual(run1b.historyDays, ["2026-12-28"]);
  assert.equal(run1b.history["https://a.np/"], "r");

  // Next UTC day appends a slot and pads newly added URLs on the left.
  const run2 = updateHistory(
    { "https://a.np/": { state: "broken" }, "https://new.np/": { state: "reachable" } },
    run1b.history,
    run1b.historyDays,
    day2
  );
  assert.deepEqual(run2.historyDays, ["2026-12-28", "2026-12-29"]);
  assert.equal(run2.history["https://a.np/"], "rb");
  assert.equal(run2.history["https://new.np/"], ".r");

  // Caps history at 30 UTC days.
  const manyDays = Array.from({ length: 35 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
  const capped = updateHistory(
    { "https://a.np/": { state: "reachable" } },
    { "https://a.np/": "r".repeat(35) },
    manyDays,
    day2
  );
  assert.equal(capped.historyDays.length, HISTORY_DAYS_LIMIT);
  assert.equal(capped.history["https://a.np/"].length, HISTORY_DAYS_LIMIT);
});

test("builds backwards-compatible v2 payload preserving failures for dead-link-issues", () => {
  const now = new Date("2026-12-29T06:17:00Z");
  const payload = buildLinkStatusPayload(
    [
      { url: "https://ok.gov.np/", status: 200, ms: 180, reason: null, error: undefined, redirectsToHttps: false },
      { url: "https://gone.np/", status: 404, ms: 95, reason: "the page is missing (HTTP 404)", error: "HTTP 404", redirectsToHttps: false }
    ],
    { failures: { "https://gone.np/": { since: "2026-12-20T00:00:00.000Z", reason: "the page is missing (HTTP 404)" } } },
    now
  );

  assert.equal(payload.version, 2);
  assert.equal(payload.checkedAt, "2026-12-29T06:17:00.000Z");
  assert.equal(payload.failures["https://gone.np/"].since, "2026-12-20T00:00:00.000Z");
  assert.equal(payload.checks["https://ok.gov.np/"].state, "reachable");
  assert.equal(payload.checks["https://gone.np/"].state, "broken");
  assert.equal(payload.history["https://ok.gov.np/"], "r");
  assert.equal(payload.history["https://gone.np/"], "b");
});
