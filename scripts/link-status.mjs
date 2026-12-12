// Only failures a visitor would hit too. Timeouts, refused connections, 403, 429 and
// 5xx are left out: sites often block or throttle automated checks from CI servers.
const BROKEN_STATUSES = new Set([404, 410]);
const BROKEN_ERROR_CODES = new Set([
  "ENOTFOUND", // the domain does not exist (a resolver outage is EAI_AGAIN)
  "ERR_TLS_CERT_ALTNAME_INVALID", // the certificate belongs to another site
  "CERT_HAS_EXPIRED",
  "DEPTH_ZERO_SELF_SIGNED_CERT"
]);

export function isBrokenLink({ status, errorCode }) {
  return BROKEN_STATUSES.has(status) || BROKEN_ERROR_CODES.has(errorCode);
}
