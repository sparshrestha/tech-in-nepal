// Opens a pre-filled "Remove a listing" issue for each link that has stayed broken,
// and closes it again if the link recovers. A maintainer settles it with /approve.
//
//   LINK_FAILURES='{...}' GITHUB_TOKEN=... GITHUB_REPOSITORY=owner/repo node scripts/dead-link-issues.mjs
//
// LINK_FAILURES is the "failures" object written by audit-http-urls.mjs.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { formatIssueBody, parseIssueForm } from "../site/assets/listing-rules.js";
import { parseCatalog } from "./catalog.mjs";

const LABEL = "dead-link";
const DEAD_AFTER_DAYS = 7;
// Keeps a fault in the check itself from flooding the tracker.
const MAX_NEW_ISSUES = 5;
const DAY = 24 * 60 * 60 * 1000;

export function removalIssue(item, { since, reason }) {
  const intro = [
    `**${item.name}** in _${item.category}_ has had a broken link since ${since.slice(0, 10)}: ${reason}.`,
    [
      "- **Remove it:** comment `/approve`.",
      "- **Keep it:** close this issue.",
      "- **It moved:** edit this issue. Set the change type to `Update a listing` and fill in the new details."
    ].join("\n"),
    "This issue closes by itself if the link starts working again."
  ].join("\n\n");
  const request = formatIssueBody({
    changeType: "Remove a listing",
    existingUrl: item.url,
    name: item.name,
    category: item.category,
    description: `Broken link: ${reason}.`
  });

  return { title: `[Listing]: Remove ${item.name} (broken link)`, body: `${intro}\n\n${request}`, labels: [LABEL] };
}

/** Decides which issues to open and close. `issues` are all past dead-link issues. */
export function planIssues({ items, failures, issues, now }) {
  const known = issues.map((issue) => ({ ...issue, url: parseIssueForm(issue.body).existingUrl }));

  const toOpen = items.filter((item) => {
    const failure = failures[item.url];
    if (!failure?.reason || now - Date.parse(failure.since) < DEAD_AFTER_DAYS * DAY) return false;
    // An issue closed during this outage was a decision to keep the listing.
    return !known.some(
      (issue) =>
        issue.url === item.url &&
        (issue.state === "open" || Date.parse(issue.closed_at) >= Date.parse(failure.since))
    );
  });

  const listed = new Set(items.map((item) => item.url));
  const toClose = known
    .filter((issue) => issue.state === "open" && issue.url && !(listed.has(issue.url) && failures[issue.url]))
    .map((issue) => ({
      number: issue.number,
      comment: listed.has(issue.url)
        ? "The link works again, so the listing stays. Closing."
        : "This link is no longer in the directory. Closing."
    }));

  return { open: toOpen.slice(0, MAX_NEW_ISSUES).map((item) => removalIssue(item, failures[item.url])), close: toClose };
}

async function main() {
  const { GITHUB_API_URL = "https://api.github.com", GITHUB_REPOSITORY, GITHUB_TOKEN, LINK_FAILURES } = process.env;

  async function github(method, path, body) {
    const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/issues${path}`, {
      method,
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${GITHUB_TOKEN}`,
        "X-GitHub-Api-Version": "2022-11-28"
      },
      body: body && JSON.stringify(body)
    });
    if (!response.ok) throw new Error(`${method} issues${path}: HTTP ${response.status} ${await response.text()}`);
    return response.json();
  }

  const issues = [];
  for (let page = 1; ; page += 1) {
    const batch = await github("GET", `?labels=${LABEL}&state=all&per_page=100&page=${page}`);
    issues.push(...batch.filter((issue) => !issue.pull_request && issue.user?.login === "github-actions[bot]"));
    if (batch.length < 100) break;
  }

  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  const plan = planIssues({
    items: parseCatalog(readme).items,
    failures: JSON.parse(LINK_FAILURES),
    issues,
    now: new Date()
  });

  for (const issue of plan.open) {
    const { html_url: url } = await github("POST", "", issue);
    console.log(`Opened ${url}`);
  }
  for (const { number, comment } of plan.close) {
    await github("POST", `/${number}/comments`, { body: comment });
    await github("PATCH", `/${number}`, { state: "closed", state_reason: "not_planned" });
    console.log(`Closed #${number}`);
  }
  console.log(`${plan.open.length} opened, ${plan.close.length} closed.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
