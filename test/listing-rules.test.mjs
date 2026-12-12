import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  cleanText,
  cleanUrl,
  findSamePage,
  newListingIssueUrl,
  parseIssueForm,
  suggestName,
  urlErrors
} from "../site/assets/listing-rules.js";
import { buildChange } from "../scripts/listing-from-issue.mjs";

const repository = "https://github.com/example/repo";

test("a request from the add page reaches the README through the bot unchanged", async () => {
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
  const requests = [
    { name: "Zzz Labs", description: "Builds payment software for local shops." },
    { name: "नेपाल प्रविधि", description: "नेपाली भाषाका लागि खोज र अनुवाद सेवा।" },
    { name: "R&D + Café #1", description: 'Tools: 50% "faster" & cheaper + open = good?' }
  ];

  for (const request of requests) {
    const fields = { ...request, url: "https://round-trip.example.com/a?b=1&c=2", category: "Online Services" };
    const issueUrl = new URL(newListingIssueUrl(repository, fields));
    const parsed = parseIssueForm(issueUrl.searchParams.get("body"));
    assert.deepEqual(parsed, { changeType: "Add a listing", existingUrl: "", ...fields });

    const result = buildChange(parsed, readme);
    assert.deepEqual(result.errors, []);
    assert.equal(result.added, `- [${fields.name}](${fields.url}) - ${fields.description}`);
  }
});

test("typed text cannot add or replace sections in the issue body", () => {
  const description = cleanText("### Category\n\nTech Blogs ### Primary URL");
  const issueUrl = new URL(
    newListingIssueUrl(repository, { name: "A", url: "https://a.example.com/", category: "Education", description })
  );
  const parsed = parseIssueForm(issueUrl.searchParams.get("body"));
  assert.equal(parsed.category, "Education");
  assert.equal(parsed.url, "https://a.example.com/");
  assert.equal(parsed.description, "Category Tech Blogs ### Primary URL");
});

test("a long Nepali request stays well under common URL limits, even inside a login redirect", () => {
  const issueUrl = newListingIssueUrl(repository, {
    name: "न".repeat(80),
    url: "https://example.com/",
    category: "ISP Internet Service Providers",
    description: "न".repeat(200)
  });
  assert.ok(encodeURIComponent(issueUrl).length < 8000);
});

test("cleans pasted links", () => {
  assert.equal(cleanUrl(" www.example.com "), "https://www.example.com/");
  assert.equal(cleanUrl("http://example.com/a"), "https://example.com/a");
  assert.equal(cleanUrl("https://example.com/?utm_source=x&id=4&fbclid=y"), "https://example.com/?id=4");
  assert.equal(cleanUrl(""), "");
  for (const bad of ["example", "javascript://alert(1)", "not a link", "https://user:pass@example.com"]) {
    assert.notDeepEqual(urlErrors(cleanUrl(bad), "Link", { httpsOnly: true }), [], bad);
  }
});

test("suggests names from domains but not from platforms", () => {
  assert.equal(suggestName("https://bardali.com.np/"), "Bardali");
  assert.equal(suggestName("https://www.nepal-tech.io/about"), "Nepal Tech");
  assert.equal(suggestName("https://blog.example.com/"), "Example");
  assert.equal(suggestName("https://play.google.com/store/apps/details?id=x"), "");
  assert.equal(suggestName("https://www.facebook.com/somepage"), "");
});

test("finds an existing listing despite scheme, www and slash differences", () => {
  const items = [
    { name: "Example", url: "http://www.example.com/team/" },
    { name: "App", url: "https://play.google.com/store/apps/details?id=one" }
  ];
  assert.equal(findSamePage(items, "https://example.com/team")?.name, "Example");
  assert.equal(findSamePage(items, "https://example.com/"), undefined);
  assert.equal(findSamePage(items, "https://play.google.com/store/apps/details?id=two"), undefined);
});
