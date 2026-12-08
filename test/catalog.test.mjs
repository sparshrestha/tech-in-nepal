import test from "node:test";
import assert from "node:assert/strict";
import {
  displayDomain,
  parseCatalog,
  slugify,
  validateCatalog
} from "../scripts/catalog.mjs";
import { renderCard } from "../scripts/render-card.mjs";

const validReadme = `
## Awesome List of Tech in Nepal

## Table of index
- [Software Companies](#software-companies)
- [Education](#education)

## Software Companies
- [Example Labs](https://example.com/) - Builds useful software.

## Education
- [Learn Nepal](https://learn.example.com/path/) - Technology education resources.

## StarMapper
`;

test("parses README categories and listings", () => {
  const catalog = parseCatalog(validReadme);

  assert.equal(catalog.categories.length, 2);
  assert.equal(catalog.items.length, 2);
  assert.deepEqual(catalog.categories.map(({ name }) => name), ["Software Companies", "Education"]);
  assert.equal(catalog.items[0].domain, "example.com");
  assert.deepEqual(validateCatalog(catalog), []);
});

test("ignores StarMapper after the catalog", () => {
  const catalog = parseCatalog(validReadme);

  assert.deepEqual(catalog.categories.map(({ name }) => name), ["Software Companies", "Education"]);
  assert.deepEqual(validateCatalog(catalog), []);
});

test("renders each card as one safe new-tab link", () => {
  const html = renderCard(
    {
      name: "Example Labs",
      url: "https://example.com/",
      description: "Builds useful software.",
      category: "Software Companies",
      domain: "example.com"
    },
    0
  );
  const links = html.match(/<a\b[^>]*>/g) ?? [];

  assert.equal(links.length, 1);
  for (const link of links) {
    assert.match(link, /href="https:\/\/example\.com\/"/);
    assert.match(link, /target="_blank"/);
    assert.match(link, /rel="noopener noreferrer"/);
  }
});

test("renders a warning icon when an automated link check fails", () => {
  const html = renderCard(
    {
      name: "Example Labs",
      url: "http://example.com/",
      description: "Builds useful software.",
      category: "Software Companies",
      domain: "example.com"
    },
    0,
    { linkCheckFailed: true }
  );

  assert.match(html, /class="listing-card__warning"/);
  assert.match(html, /aria-label="Automated check could not verify this website\. It may still work\."/);
});

test("marks new listings and collapses cards after the first nine", () => {
  const item = {
    name: "example labs",
    url: "https://example.com/",
    description: "Builds useful software.",
    category: "Software Companies",
    domain: "example.com"
  };

  assert.match(renderCard(item, 0, { isNew: true }), /<span class="badge">New<\/span>/);
  assert.match(renderCard(item, 0), /class="monogram" aria-hidden="true">E</);
  assert.doesNotMatch(renderCard(item, 8), /is-initially-hidden/);
  assert.match(renderCard(item, 9), /is-initially-hidden/);
});

test("reports malformed listing rows instead of silently dropping them", () => {
  const malformed = validReadme.replace(
    "- [Example Labs](https://example.com/) - Builds useful software.",
    "- [Example Labs](https://example.com/)"
  );
  const errors = validateCatalog(parseCatalog(malformed));

  assert.ok(errors.some((error) => error.includes("must use")));
  assert.ok(errors.some((error) => error.includes("has no listings")));
});

test("requires the README table of index to match categories", () => {
  const missingTocEntry = validReadme.replace("- [Education](#education)\n", "");
  const errors = validateCatalog(parseCatalog(missingTocEntry));

  assert.ok(errors.some((error) => error.includes("table of index")));
});

test("requires listings within each category to be alphabetical", () => {
  const outOfOrder = validReadme.replace(
    "- [Example Labs](https://example.com/) - Builds useful software.",
    [
      "- [Zulu Labs](https://zulu.example.com/) - Builds useful software.",
      "- [Alpha Labs](https://alpha.example.com/) - Builds useful software."
    ].join("\n")
  );
  const errors = validateCatalog(parseCatalog(outOfOrder));

  assert.ok(
    errors.some((error) =>
      error.includes('category "Software Companies" must be alphabetical')
    )
  );
  assert.ok(errors.some((error) => error.includes('"Alpha Labs" should appear before "Zulu Labs"')));
});

test("rejects duplicate normalized URLs", () => {
  const duplicate = validReadme.replace(
    "https://learn.example.com/path/",
    "https://example.com"
  );
  const errors = validateCatalog(parseCatalog(duplicate));

  assert.ok(errors.some((error) => error.includes("duplicates the listing URL")));
});

test("normalizes slugs and friendly platform domains", () => {
  assert.equal(slugify("ISP Internet Service Providers"), "isp-internet-service-providers");
  assert.equal(
    displayDomain("https://play.google.com/store/apps/details?id=example"),
    "Google Play"
  );
});
