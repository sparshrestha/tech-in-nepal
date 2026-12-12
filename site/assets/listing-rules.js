// Rules for listing requests, shared by the /add/ page in the browser and by the
// issue bot in Node (scripts/listing-from-issue.mjs). Keep it free of platform APIs.

export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 200;

const NO_RESPONSE = "_No response_";
const FIELD_LABELS = {
  changeType: "Change type",
  existingUrl: "Existing listing URL",
  name: "Listing name",
  url: "Primary URL",
  category: "Category",
  description: "Proposed description or reason"
};
const TRACKING_PARAMETER = /^(utm_.+|fbclid|gclid|igshid|mc_cid|mc_eid)$/i;
const SECOND_LEVEL_LABEL = /^(ac|co|com|edu|gov|info|mil|name|net|org)$/;
// A page on these hosts belongs to someone else, so the domain is not its name.
const PLATFORM_HOST =
  /(^|\.)(facebook|github|google|instagram|linkedin|medium|tiktok|twitter|x|youtube)\.com$|(^|\.)(github\.io|youtu\.be)$/;

export function normalizeUrl(value) {
  const parsed = new URL(value);
  parsed.hash = "";
  parsed.hostname = parsed.hostname.toLowerCase();

  if (parsed.pathname !== "/") {
    parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  }

  return parsed.toString();
}

/** Collapses text to one line that cannot be read as a heading in the issue body. */
export function cleanText(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(#{1,6} )+/, "");
}

/** Turns what people paste ("www.example.com?utm_source=x") into a clean HTTPS URL. */
export function cleanUrl(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed) return "";

  const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(withScheme.replace(/^http:\/\//i, "https://"));
  } catch {
    return trimmed;
  }

  for (const key of [...parsed.searchParams.keys()]) {
    if (TRACKING_PARAMETER.test(key)) parsed.searchParams.delete(key);
  }
  return parsed.toString();
}

/** Guesses a listing name from its domain, or returns "" when the domain says nothing. */
export function suggestName(url) {
  let host;
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
  if (PLATFORM_HOST.test(host) || host.includes("xn--")) return "";

  const labels = host.split(".");
  const suffixLength = labels.length > 2 && SECOND_LEVEL_LABEL.test(labels.at(-2)) ? 2 : 1;
  const label = labels.at(-1 - suffixLength);
  if (!label || labels.length < 2) return "";

  return label
    .split("-")
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

function siteKey(value) {
  try {
    const parsed = new URL(normalizeUrl(value));
    return parsed.hostname.replace(/^www\./, "") + parsed.pathname + parsed.search;
  } catch {
    return null;
  }
}

/** Finds a listing for the same page, ignoring http/https, "www." and trailing slashes. */
export function findSamePage(items, url) {
  const key = siteKey(url);
  return key ? items.find((item) => siteKey(item.url) === key) : undefined;
}

export function nameErrors(name) {
  if (!name) return ["Listing name is required."];
  const errors = [];
  if (name.length > 80) errors.push("Listing name must be 80 characters or fewer.");
  if (/[\r\n[\]()<>`]/.test(name)) {
    errors.push("Listing name cannot contain line breaks or the characters [ ] ( ) < > `.");
  }
  return errors;
}

export function urlErrors(value, label, { httpsOnly }) {
  if (!value) return [`${label} is required.`];
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return [`${label} must be a full URL, for example https://example.com/.`];
  }
  const errors = [];
  const allowed = httpsOnly ? ["https:"] : ["http:", "https:"];
  if (!allowed.includes(parsed.protocol)) errors.push(`${label} must use ${httpsOnly ? "https" : "http or https"}.`);
  else if (!/[^.]\.[^.]/.test(parsed.hostname)) {
    errors.push(`${label} must include a domain, for example https://example.com/.`);
  }
  if (parsed.username || parsed.password) errors.push(`${label} cannot contain credentials.`);
  if (value.length > 300) errors.push(`${label} must be 300 characters or fewer.`);
  if (/[\s()<>[\]]/.test(value)) errors.push(`${label} cannot contain spaces or the characters ( ) < > [ ].`);
  return errors;
}

export function descriptionErrors(description) {
  const errors = [];
  if (description.length < DESCRIPTION_MIN) {
    errors.push(`Description must be at least ${DESCRIPTION_MIN} characters.`);
  }
  if (description.length > DESCRIPTION_MAX) {
    errors.push(`Description must be ${DESCRIPTION_MAX} characters or fewer.`);
  }
  if (/[[\]<>`]|https?:\/\//i.test(description)) {
    errors.push("Description cannot contain links, HTML or the characters [ ] < > `.");
  }
  return errors;
}

export function parseIssueForm(body) {
  const sections = new Map();
  let current = null;

  for (const line of (body ?? "").split(/\r?\n/)) {
    const heading = line.match(/^###\s+(.+?)\s*$/);
    if (heading) {
      current = heading[1];
      sections.set(current, []);
    } else if (current) {
      sections.get(current).push(line);
    }
  }

  const fields = {};
  for (const [key, label] of Object.entries(FIELD_LABELS)) {
    const value = (sections.get(label) ?? []).join("\n").trim();
    fields[key] = value === NO_RESPONSE ? "" : value;
  }
  return fields;
}

/** Writes the same sections a submitted issue form has, so parseIssueForm reads both. */
export function formatIssueBody(fields) {
  return Object.entries(FIELD_LABELS)
    .map(([key, label]) => `### ${label}\n\n${fields[key] || NO_RESPONSE}\n`)
    .join("\n");
}

/** Issue title for a request, for example "Update listing: Example". Null when nothing names it. */
export function issueTitle({ changeType, name, existingUrl, url }) {
  const verb = /^(Add|Update|Remove) a listing$/.exec(changeType)?.[1];
  let subject = cleanText(name);
  for (const address of [existingUrl, url]) {
    if (subject) break;
    try {
      subject = new URL(address).hostname.replace(/^www\./, "");
    } catch {
      // Not a usable address, so try the next one.
    }
  }
  return verb && subject ? `${verb} listing: ${subject.slice(0, 100)}` : null;
}

/** Link to GitHub's new-issue page with an "Add a listing" request filled in. */
export function newListingIssueUrl(repositoryUrl, { name, url, category, description }) {
  const fields = { changeType: "Add a listing", name, url, category, description };
  const query = new URLSearchParams({ title: issueTitle(fields), body: formatIssueBody(fields) });
  return `${repositoryUrl}/issues/new?${query}`;
}
