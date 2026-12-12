// Only failures a visitor would hit too. Timeouts, refused connections, 403, 429 and
// 5xx are left out: sites often block or throttle automated checks from CI servers.
const BROKEN_STATUSES = new Map([
  [404, "the page is missing (HTTP 404)"],
  [410, "the page was removed (HTTP 410)"]
]);
const BROKEN_ERROR_CODES = new Map([
  ["ENOTFOUND", "the domain does not exist"], // a resolver outage is EAI_AGAIN
  ["ERR_TLS_CERT_ALTNAME_INVALID", "the security certificate belongs to another site"],
  ["CERT_HAS_EXPIRED", "the security certificate has expired"],
  ["DEPTH_ZERO_SELF_SIGNED_CERT", "the security certificate is not trusted"]
]);

/** Says why a link is broken, or returns null when it works or may only be blocking us. */
export function brokenReason({ status, errorCode }) {
  return BROKEN_STATUSES.get(status) ?? BROKEN_ERROR_CODES.get(errorCode) ?? null;
}

/**
 * Carries each failing link's start date over from the previous check:
 *   { [url]: { since: ISO date, reason: string | null } }
 * A null reason means this check was inconclusive, which neither proves the link
 * broken nor restarts its clock. A working link is dropped.
 */
export function trackFailures(results, previous, now) {
  const failures = {};
  for (const { url, reason, inconclusive } of results) {
    const since = previous[url]?.since;
    if (reason) failures[url] = { since: since ?? now.toISOString(), reason };
    else if (inconclusive && since) failures[url] = { since, reason: null };
  }
  return failures;
}
