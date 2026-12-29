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

export const HISTORY_DAYS_LIMIT = 30;

export const STATE_CODES = {
  reachable: "r",
  unconfirmed: "u",
  broken: "b",
  pending: "."
};

export const CODE_STATES = {
  r: "reachable",
  u: "unconfirmed",
  b: "broken",
  ".": "pending"
};

/** Says why a link is broken, or returns null when it works or may only be blocking us. */
export function brokenReason({ status, errorCode }) {
  return BROKEN_STATUSES.get(status) ?? BROKEN_ERROR_CODES.get(errorCode) ?? null;
}

/**
 * Classifies one audit result into an honest public status record.
 * Never marks geo-blocked, rate-limited or timed-out sites as "broken".
 */
export function classifyCheck({ url, status = null, error = "", reason = null, ms = null, redirectsToHttps = false }) {
  let state = "reachable";
  if (reason) state = "broken";
  else if (error || typeof status !== "number" || status < 200 || status >= 300) state = "unconfirmed";

  return {
    state,
    status: typeof status === "number" ? status : null,
    ms: typeof ms === "number" && Number.isFinite(ms) ? Math.max(0, Math.round(ms)) : null,
    https: String(url ?? "").startsWith("https://"),
    redirectsToHttps: Boolean(redirectsToHttps),
    note: reason || error || ""
  };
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

/**
 * Appends or updates today's UTC slot across all active catalog URLs, keeping at most 30 UTC days.
 * Multiple runs on the same UTC day update today's slot in place.
 */
export function updateHistory(checks, previousHistory = {}, previousDays = [], now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const validPrevDays = Array.isArray(previousDays) ? previousDays.filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day)) : [];
  const sameDay = validPrevDays.at(-1) === today;
  const rawDays = sameDay ? validPrevDays : [...validPrevDays, today];
  const historyDays = rawDays.slice(-HISTORY_DAYS_LIMIT);
  const priorSlotCount = sameDay ? Math.max(0, validPrevDays.length - 1) : validPrevDays.length;

  const history = {};
  for (const [url, check] of Object.entries(checks)) {
    const code = STATE_CODES[check.state] ?? ".";
    const priorRaw = typeof previousHistory?.[url] === "string" ? previousHistory[url] : "";
    const trimmedPrior = sameDay
      ? priorRaw.slice(0, priorSlotCount).padStart(priorSlotCount, ".")
      : priorRaw.slice(-priorSlotCount).padStart(priorSlotCount, ".");
    const combined = `${trimmedPrior}${code}`;
    history[url] = combined.slice(-historyDays.length).padStart(historyDays.length, ".");
  }

  return { historyDays, history };
}

/**
 * Builds the backwards-compatible v2 link-status.json payload.
 * Keeps `failures` identical for dead-link-issues.mjs while adding `checkedAt`, `checks`, and 30-day `history`.
 */
export function buildLinkStatusPayload(results, previousStatus = {}, now = new Date()) {
  const failures = trackFailures(
    results.map(({ url, reason, error }) => ({ url, reason, inconclusive: Boolean(error) })),
    previousStatus?.failures ?? {},
    now
  );

  const checks = {};
  for (const result of results) {
    checks[result.url] = classifyCheck(result);
  }

  const { historyDays, history } = updateHistory(
    checks,
    previousStatus?.history ?? {},
    previousStatus?.historyDays ?? [],
    now
  );

  return {
    version: 2,
    checkedAt: now.toISOString(),
    failures,
    checks,
    historyDays,
    history
  };
}
