import test from "node:test";
import assert from "node:assert/strict";
import { isBrokenLink } from "../scripts/link-status.mjs";

test("treats missing pages, missing domains and wrong certificates as broken", () => {
  for (const status of [404, 410]) assert.ok(isBrokenLink({ status }), String(status));
  for (const errorCode of ["ENOTFOUND", "ERR_TLS_CERT_ALTNAME_INVALID", "CERT_HAS_EXPIRED"]) {
    assert.ok(isBrokenLink({ errorCode }), errorCode);
  }
});

test("does not call a link broken when the site may only be blocking the check", () => {
  for (const status of [200, 401, 403, 429, 500, 503]) assert.ok(!isBrokenLink({ status }), String(status));
  for (const errorCode of [undefined, "EAI_AGAIN", "ECONNRESET", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"]) {
    assert.ok(!isBrokenLink({ errorCode }), String(errorCode));
  }
});
