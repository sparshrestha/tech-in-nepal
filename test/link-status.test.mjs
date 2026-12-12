import test from "node:test";
import assert from "node:assert/strict";
import { brokenReason, trackFailures } from "../scripts/link-status.mjs";

test("treats missing pages, missing domains and wrong certificates as broken", () => {
  for (const status of [404, 410]) assert.ok(brokenReason({ status }), String(status));
  for (const errorCode of ["ENOTFOUND", "ERR_TLS_CERT_ALTNAME_INVALID", "CERT_HAS_EXPIRED"]) {
    assert.ok(brokenReason({ errorCode }), errorCode);
  }
});

test("does not call a link broken when the site may only be blocking the check", () => {
  for (const status of [200, 401, 403, 429, 500, 503]) assert.ok(!brokenReason({ status }), String(status));
  for (const errorCode of [undefined, "EAI_AGAIN", "ECONNRESET", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"]) {
    assert.ok(!brokenReason({ errorCode }), String(errorCode));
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
