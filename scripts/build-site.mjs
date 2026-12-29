import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { DESCRIPTION_MAX } from "../site/assets/listing-rules.js";
import { QUICK_SEARCHES } from "../site/assets/search-helpers.js";
import { catalogSummary, parseCatalog, validateCatalog } from "./catalog.mjs";
import { categoryMeta, renderCategoryIcon } from "./category-meta.mjs";
import { avatarUrl, renderContributorsSvg } from "./contributors.mjs";
import { loadListingDates } from "./listing-dates.mjs";
import { escapeHtml, INITIAL_VISIBLE_CARDS, renderCard, renderMonogram } from "./render-card.mjs";
import { renderBadgeSvg } from "./badge-svg.mjs";
import { renderStatsSvg } from "./stats-svg.mjs";

const NEW_LISTING_DAYS = 60;
const RECENT_LISTING_COUNT = 8; // Smaller screens show fewer, see .recent__list in catalog.css.
const RECENT_LISTINGS_PER_CATEGORY = 2;
const monthYear = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });
const fullDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC"
});

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDirectory = path.join(root, "_site");
const sourceDirectory = path.join(root, "site");

function normalizeBasePath(value) {
  const trimmed = String(value ?? "").trim();
  if (!trimmed || trimmed === "/") return "";
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}`;
}

function joinUrl(origin, basePath, suffix = "") {
  const normalizedOrigin = origin.replace(/\/+$/, "");
  const normalizedSuffix = suffix.replace(/^\/+/, "");
  const rootUrl = `${normalizedOrigin}${basePath}/`;
  return normalizedSuffix ? new URL(normalizedSuffix, rootUrl).toString() : rootUrl;
}

function assetRevision(source) {
  let checksum = 0x811c9dc5;

  for (let index = 0; index < source.length; index += 1) {
    checksum ^= source.charCodeAt(index);
    checksum = Math.imul(checksum, 0x01000193);
  }

  return `${source.length.toString(36)}-${(checksum >>> 0).toString(36)}`;
}

function renderCategoryNav(categories) {
  return [{ name: "All", id: "" }, ...categories]
    .map(
      (category) => `
        <li>
          <a
            class="category-chip${category.id ? "" : " is-active"}"
            href="#${escapeHtml(category.id || "catalog")}"
            data-category-filter="${escapeHtml(category.id)}"
            data-category-name="${escapeHtml(category.name)}"${category.id ? "" : ' aria-current="true"'}
          >
            <span>${escapeHtml(category.name)}</span>
          </a>
        </li>`
    )
    .join("");
}

function categoryMetaFor(category) {
  return (
    categoryMeta[category.name] ?? {
      icon: "directory",
      description: "Community-curated projects and resources connected to Nepal."
    }
  );
}

function categoryFilterAttributes(category) {
  return `href="?category=${escapeHtml(category.id)}" data-category-filter="${escapeHtml(
    category.id
  )}" data-category-name="${escapeHtml(category.name)}"`;
}

function renderCategoryMenu(categories) {
  return categories
    .map(
      (category) => `
                <li>
                  <a class="nav-menu__item" ${categoryFilterAttributes(category)}>
                    ${renderCategoryIcon(categoryMetaFor(category).icon)}
                    <span>${escapeHtml(category.name)}</span>
                    <span class="nav-menu__count">${category.items.length}</span>
                  </a>
                </li>`
    )
    .join("");
}

function renderCategorySidebar(catalog) {
  const all = { id: "", name: "All listings", icon: "directory", count: catalog.items.length };
  const categories = catalog.categories.map((category) => ({
    id: category.id,
    name: category.name,
    icon: categoryMetaFor(category).icon,
    count: category.items.length
  }));

  return [all, ...categories]
    .map(
      (entry) => `
                <li>
                  <a class="sidebar__item" ${entry.id ? categoryFilterAttributes(entry) : 'href="?" data-category-filter="" data-category-name="All"'}>
                    ${renderCategoryIcon(entry.icon)}
                    <span>${escapeHtml(entry.name)}</span>
                    <span class="sidebar__count" data-filter-count="${entry.count}">${entry.count}</span>
                  </a>
                </li>`
    )
    .join("");
}

function renderCategoryTiles(categories) {
  return categories
    .map((category) => {
      const count = category.items.length;
      return `
              <li>
                <a class="category-tile" ${categoryFilterAttributes(category)}>
                  <span class="category-tile__icon">${renderCategoryIcon(categoryMetaFor(category).icon)}</span>
                  <span class="category-tile__name">${escapeHtml(category.name)}</span>
                  <span class="category-tile__count">${count} ${count === 1 ? "listing" : "listings"}</span>
                  <svg class="category-tile__arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
                </a>
              </li>`;
    })
    .join("");
}

function renderRecentListings(catalog, dates) {
  if (!dates) return "";

  // Listings added together in one category should not fill the whole strip.
  const perCategory = new Map();
  const recent = catalog.items
    .map((item) => ({ item, addedOn: dates.addedOn(item.url) }))
    .filter(({ addedOn }) => addedOn)
    .sort((a, b) => b.addedOn - a.addedOn)
    .filter(({ item }) => {
      const count = (perCategory.get(item.category) ?? 0) + 1;
      perCategory.set(item.category, count);
      return count <= RECENT_LISTINGS_PER_CATEGORY;
    })
    .slice(0, RECENT_LISTING_COUNT);
  if (recent.length === 0) return "";

  return `
        <section class="recent" aria-labelledby="recent-heading">
          <div class="shell">
            <h2 class="overview__heading" id="recent-heading">Recently added</h2>
            <ul class="recent__list">
              ${recent
                .map(
                  ({ item, addedOn }) => `
              <li>
                <a class="recent__item" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">
                  ${renderMonogram(item.name)}
                  <span class="recent__text">
                    <span class="recent__name">${escapeHtml(item.name)}</span>
                    <span class="recent__meta">${escapeHtml(item.category)} · ${escapeHtml(monthYear.format(addedOn))}</span>
                  </span>
                </a>
              </li>`
                )
                .join("")}
            </ul>
          </div>
        </section>`;
}

function renderContributors(contributors) {
  if (contributors.length === 0) return "";

  return `
        <section class="contributors" aria-labelledby="contributors-heading">
          <h2 id="contributors-heading">Thanks to everyone who helped</h2>
          <ul>${contributors
            .map(
              (contributor) => `
            <li>
              <a href="https://github.com/${escapeHtml(contributor.login)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(contributor.login)}">
                <img src="${escapeHtml(avatarUrl(contributor, 80))}" alt="${escapeHtml(contributor.login)}" width="40" height="40" loading="lazy" />
              </a>
            </li>`
            )
            .join("")}
          </ul>
        </section>`;
}

function renderCategoryChoices(categories) {
  return categories
    .map(
      (category) => `
            <label class="choice">
              <input type="radio" name="category" value="${escapeHtml(category.name)}" />
              <span>${escapeHtml(category.name)}</span>
            </label>`
    )
    .join("");
}

function renderQuickSearchChips() {
  return QUICK_SEARCHES.map(
    (chip) => `
          <button class="quick-chip" type="button" data-quick-search="${escapeHtml(chip.query)}">
            ${escapeHtml(chip.label)}
          </button>`
  ).join("");
}

function renderCategorySections(categories, linkStatus, dates, now) {
  const newSince = now.getTime() - NEW_LISTING_DAYS * 24 * 60 * 60 * 1000;

  return categories
    .map((category) => {
      const cards = category.items
        .map((item, index) => {
          const addedOn = dates?.addedOn(item.url);
          const failureReason = linkStatus.failures[item.url]?.reason ?? "";
          return renderCard(item, index, {
            isBroken: Boolean(failureReason),
            brokenReason: failureReason,
            isNew: Boolean(addedOn && addedOn.getTime() >= newSince),
            addedOn
          });
        })
        .join("");
      const meta = categoryMetaFor(category);
      const showMore =
        category.items.length > INITIAL_VISIBLE_CARDS
          ? `
            <button class="show-more" type="button" data-show-more aria-expanded="false">
              <span>Show all ${category.items.length} listings</span>
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 6 4.5 4 4.5-4" /></svg>
            </button>`
          : "";
      const countLabel = `${category.items.length} ${category.items.length === 1 ? "listing" : "listings"}`;

      return `
        <section class="catalog-section" id="${escapeHtml(category.id)}" data-section>
          <div class="section-heading">
            <h2>${renderCategoryIcon(meta.icon)} ${escapeHtml(category.name)}</h2>
            <span class="section-heading__count">
              <span aria-hidden="true" data-section-count>${category.items.length}</span>
              <span class="visually-hidden" data-section-count-label>${countLabel}</span>
            </span>
          </div>
          <p class="catalog-section__description">${escapeHtml(meta.description)}</p>
          <div class="catalog-grid" data-grid>
            ${cards}
          </div>
          ${showMore}
        </section>`;
    })
    .join("");
}

// llms.txt (https://llmstxt.org): a short Markdown map of the site for AI tools.
function renderLlmsText(catalog, config, siteUrl) {
  const categories = catalog.categories.map((category) => {
    const count = category.items.length;
    return `- [${category.name}](${siteUrl}?category=${category.id}): ${count} ${
      count === 1 ? "listing" : "listings"
    }. ${categoryMetaFor(category).description}`;
  });

  return `# ${config.title}

> ${config.description}

The directory has ${catalog.items.length} listings in ${catalog.categories.length} categories. Each has a name, link and one-line description. Listings are community-maintained and are not endorsements.

## Data

- [Catalog JSON](${siteUrl}catalog.json): every listing, grouped by category
- [Source list](${config.repositoryUrl}/blob/main/README.md): the same listings in Markdown, and the source of truth

## Categories

${categories.join("\n")}

## Contribute

- [Add a listing](${siteUrl}add/): short form, needs a GitHub account
- [Contribution guide](${config.repositoryUrl}/blob/main/CONTRIBUTING.md): what can be listed, and how to correct or remove an entry
- [License](${config.repositoryUrl}/blob/main/LICENSE.md): listings are CC BY 4.0, so credit Tech in Nepal when reusing them; code is MIT
`;
}

function renderStructuredData(catalog, config, canonicalUrl) {
  const payload = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: config.title,
    description: config.description,
    url: canonicalUrl,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: catalog.items.length,
      itemListElement: catalog.items.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.name,
        url: item.url,
        description: item.description
      }))
    }
  };

  return JSON.stringify(payload).replaceAll("<", "\\u003c");
}

function replaceTokens(template, tokens) {
  return Object.entries(tokens).reduce(
    (result, [token, value]) => result.replaceAll(`{{${token}}}`, String(value)),
    template
  );
}

const [
  readme,
  template,
  configSource,
  stylesheetSource,
  clientScriptSource,
  searchHelpersSource,
  listingRulesSource,
  addTemplate,
  addStylesheetSource,
  addScriptSource
] = await Promise.all([
  readFile(path.join(root, "README.md"), "utf8"),
  readFile(path.join(sourceDirectory, "index.html"), "utf8"),
  readFile(path.join(root, "site.config.json"), "utf8"),
  readFile(path.join(sourceDirectory, "assets/catalog.css"), "utf8"),
  readFile(path.join(sourceDirectory, "assets/main.js"), "utf8"),
  readFile(path.join(sourceDirectory, "assets/search-helpers.js"), "utf8"),
  readFile(path.join(sourceDirectory, "assets/listing-rules.js"), "utf8"),
  readFile(path.join(sourceDirectory, "add/index.html"), "utf8"),
  readFile(path.join(sourceDirectory, "assets/add.css"), "utf8"),
  readFile(path.join(sourceDirectory, "assets/add.js"), "utf8")
]);

const config = JSON.parse(configSource);
const catalog = parseCatalog(readme);
const validationErrors = validateCatalog(catalog);
const linkStatus = process.env.LINK_STATUS_FILE
  ? JSON.parse(await readFile(process.env.LINK_STATUS_FILE, "utf8"))
  : { failures: {} };

if (validationErrors.length > 0) {
  throw new Error(`Catalog validation failed:\n${validationErrors.map((error) => `- ${error}`).join("\n")}`);
}

const contributors = process.env.CONTRIBUTORS_FILE
  ? JSON.parse(await readFile(process.env.CONTRIBUTORS_FILE, "utf8"))
  : [];
const listingDates = await loadListingDates(root);
const buildTime = new Date();

const basePath = normalizeBasePath(process.env.BASE_PATH ?? config.basePath);
const siteOrigin = (process.env.SITE_ORIGIN ?? config.url).replace(/\/+$/, "");
const canonicalUrl = joinUrl(siteOrigin, basePath);
const addPageUrl = joinUrl(siteOrigin, basePath, "add/");
const socialImageUrl = joinUrl(siteOrigin, basePath, "assets/tech-in-nepal-readme-hero.webp");
const assetBase = basePath;
const sharedTokens = {
  ASSET_BASE: escapeHtml(assetBase),
  OG_IMAGE_URL: escapeHtml(socialImageUrl),
  REPOSITORY_URL: escapeHtml(config.repositoryUrl),
  SCRIPT_REVISION: assetRevision(clientScriptSource + searchHelpersSource + listingRulesSource),
  SITE_TITLE: escapeHtml(config.title),
  STYLESHEET_REVISION: assetRevision(stylesheetSource)
};
const renderedHtml = replaceTokens(template, {
  ...sharedTokens,
  CANONICAL_URL: escapeHtml(canonicalUrl),
  CATEGORY_MENU: renderCategoryMenu(catalog.categories),
  CATEGORY_NAV: renderCategoryNav(catalog.categories),
  CATEGORY_SECTIONS: renderCategorySections(catalog.categories, linkStatus, listingDates, buildTime),
  CATEGORY_SIDEBAR: renderCategorySidebar(catalog),
  CATEGORY_TILES: renderCategoryTiles(catalog.categories),
  CONTRIBUTORS: renderContributors(contributors),
  DESCRIPTION: escapeHtml(config.description),
  QUICK_SEARCH_CHIPS: renderQuickSearchChips(),
  RECENT_LISTINGS: renderRecentListings(catalog, listingDates),
  STRUCTURED_DATA: renderStructuredData(catalog, config, canonicalUrl),
  TOTAL_CATEGORIES: catalog.categories.length,
  TOTAL_LISTINGS: catalog.items.length,
  UPDATED_DATE: escapeHtml(fullDate.format(buildTime)),
  YEAR: buildTime.getUTCFullYear()
});

const renderedAddPage = replaceTokens(addTemplate, {
  ...sharedTokens,
  ADD_PAGE_URL: escapeHtml(addPageUrl),
  ADD_SCRIPT_REVISION: assetRevision(addScriptSource),
  ADD_STYLESHEET_REVISION: assetRevision(addStylesheetSource),
  CATEGORY_CHOICES: renderCategoryChoices(catalog.categories),
  DESCRIPTION_MAX
});

const stats = [
  [catalog.items.length, "listings"],
  [catalog.categories.length, "categories"],
  ...(contributors.length > 0 ? [[contributors.length, "contributors"]] : [])
];

const publicCatalog = {
  version: 1,
  counts: {
    listings: catalog.items.length,
    categories: catalog.categories.length
  },
  categories: catalog.categories.map((category) => ({
    name: category.name,
    id: category.id,
    items: category.items.map(({ name, url, description, domain }) => ({
      name,
      url,
      description,
      domain
    }))
  }))
};

await rm(outputDirectory, { recursive: true, force: true });
await mkdir(path.join(outputDirectory, "add"), { recursive: true });
await cp(path.join(sourceDirectory, "assets"), path.join(outputDirectory, "assets"), {
  recursive: true
});
await cp(
  path.join(root, ".github/assets/tech-in-nepal-readme-hero.webp"),
  path.join(outputDirectory, "assets/tech-in-nepal-readme-hero.webp")
);

await Promise.all([
  writeFile(path.join(outputDirectory, "index.html"), renderedHtml),
  writeFile(path.join(outputDirectory, "add/index.html"), renderedAddPage),
  writeFile(path.join(outputDirectory, "catalog.json"), `${JSON.stringify(publicCatalog, null, 2)}\n`),
  // Read back by the next link check to tell how long each link has been broken.
  writeFile(path.join(outputDirectory, "link-status.json"), `${JSON.stringify(linkStatus, null, 2)}\n`),
  ...(contributors.length > 0
    ? [writeFile(path.join(outputDirectory, "contributors.svg"), renderContributorsSvg(contributors))]
    : []),
  writeFile(path.join(outputDirectory, "stats-light.svg"), renderStatsSvg(stats, "light")),
  writeFile(path.join(outputDirectory, "stats-dark.svg"), renderStatsSvg(stats, "dark")),
  writeFile(path.join(outputDirectory, "badge-light.svg"), renderBadgeSvg("light")),
  writeFile(path.join(outputDirectory, "badge-dark.svg"), renderBadgeSvg("dark")),
  writeFile(path.join(outputDirectory, "llms.txt"), renderLlmsText(catalog, config, canonicalUrl)),
  writeFile(path.join(outputDirectory, ".nojekyll"), ""),
  writeFile(
    path.join(outputDirectory, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${joinUrl(siteOrigin, basePath, "sitemap.xml")}\n`
  ),
  writeFile(
    path.join(outputDirectory, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${escapeHtml(
      canonicalUrl
    )}</loc></url>\n  <url><loc>${escapeHtml(addPageUrl)}</loc></url>\n</urlset>\n`
  )
]);

console.log(`Built _site: ${catalogSummary(catalog)}.`);
