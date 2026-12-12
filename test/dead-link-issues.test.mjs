import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseIssueForm } from "../site/assets/listing-rules.js";
import { parseCatalog } from "../scripts/catalog.mjs";
import { planIssues, removalIssue } from "../scripts/dead-link-issues.mjs";
import { buildChange } from "../scripts/listing-from-issue.mjs";

const now = new Date("2026-12-12T00:00:00Z");
const item = { name: "Example", url: "https://example.com/", category: "Education" };
const failure = { since: "2026-12-01T00:00:00.000Z", reason: "the domain does not exist" };
const plan = (overrides) =>
  planIssues({ items: [item], failures: { [item.url]: failure }, issues: [], now, ...overrides });
const pastIssue = (state, closed_at = null) => ({ number: 7, state, closed_at, body: removalIssue(item, failure).body });

test("a dead-link issue removes its listing when approved", async () => {
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  const listing = parseCatalog(readme).categories.find(({ items }) => items.length > 1).items[0];
  const result = buildChange(parseIssueForm(removalIssue(listing, failure).body), readme);

  assert.deepEqual(result.errors, []);
  assert.equal(result.summary, `Remove listing: ${listing.name}`);
  assert.ok(!result.readme.includes(`](${listing.url})`));
});

test("opens an issue only after a week of confirmed failure", () => {
  assert.equal(plan().open.length, 1);
  assert.equal(plan({ failures: { [item.url]: { ...failure, since: "2026-12-06T00:00:00Z" } } }).open.length, 0);
  assert.equal(plan({ failures: { [item.url]: { ...failure, reason: null } } }).open.length, 0);
});

test("does not repeat an open issue or one a maintainer closed during this outage", () => {
  assert.deepEqual(plan({ issues: [pastIssue("open")] }), { open: [], close: [] });
  assert.equal(plan({ issues: [pastIssue("closed", "2026-12-09T00:00:00Z")] }).open.length, 0);
  assert.equal(plan({ issues: [pastIssue("closed", "2026-05-01T00:00:00Z")] }).open.length, 1);
});

test("closes an issue when the link recovers or leaves the directory, not on an inconclusive check", () => {
  const issues = [pastIssue("open")];
  assert.match(plan({ issues, failures: {} }).close[0].comment, /works again/);
  assert.match(plan({ issues, items: [] }).close[0].comment, /no longer in the directory/);
  assert.deepEqual(plan({ issues, failures: { [item.url]: { ...failure, reason: null } } }).close, []);
});

test("limits how many issues one run can open", () => {
  const items = Array.from({ length: 20 }, (_, index) => ({ ...item, url: `https://example.com/${index}` }));
  const failures = Object.fromEntries(items.map(({ url }) => [url, failure]));
  assert.equal(plan({ items, failures }).open.length, 5);
});
