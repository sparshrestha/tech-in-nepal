import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { DESCRIPTION_MAX, formatIssueBody, issueTitle } from "../site/assets/listing-rules.js";
import { isOfficialGovDomain, QUICK_SEARCHES } from "../site/assets/search-helpers.js";
import { catalogSummary, parseCatalog, validateCatalog } from "./catalog.mjs";
import { categoryMeta, renderCategoryIcon } from "./category-meta.mjs";
import { avatarUrl, renderContributorsSvg } from "./contributors.mjs";
import { CODE_STATES } from "./link-status.mjs";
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
const fullDateTimeUtc = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC"
});
const DAY_MS = 24 * 60 * 60 * 1000;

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

function buildUpdateIssueUrl(repositoryUrl, item, note) {
  const fields = {
    changeType: "Update a listing",
    existingUrl: item.url,
    name: item.name,
    url: item.url.startsWith("http://") ? item.url.replace(/^http:\/\//i, "https://") : item.url,
    category: item.category,
    description: note
  };
  const query = new URLSearchParams({
    title: issueTitle(fields) || `Update listing: ${item.name}`,
    body: formatIssueBody(fields)
  });
  return `${repositoryUrl}/issues/new?${query}`;
}

function resolveItemCheck(item, linkStatus) {
  const check = linkStatus.checks?.[item.url];
  const failure = linkStatus.failures?.[item.url];
  if (check) {
    return {
      state: check.state,
      status: check.status ?? null,
      ms: check.ms ?? null,
      https: Boolean(check.https),
      redirectsToHttps: Boolean(check.redirectsToHttps),
      note: check.note ?? "",
      since: failure?.since ?? null
    };
  }
  if (failure?.reason) {
    return {
      state: "broken",
      status: null,
      ms: null,
      https: item.url.startsWith("https://"),
      redirectsToHttps: false,
      note: failure.reason,
      since: failure.since ?? null
    };
  }
  return {
    state: "pending",
    status: null,
    ms: null,
    https: item.url.startsWith("https://"),
    redirectsToHttps: false,
    note: "",
    since: null
  };
}

function renderSparkbar(historyStr, historyDays) {
  if (!historyDays || historyDays.length === 0) return "";
  const padded = String(historyStr ?? "").slice(-historyDays.length).padStart(historyDays.length, ".");
  const labels = {
    reachable: "Available",
    unconfirmed: "Unconfirmed",
    broken: "Broken",
    pending: "Pending"
  };

  const ticks = historyDays
    .map((day, idx) => {
      const ch = padded[idx] || ".";
      const state = CODE_STATES[ch] ?? "pending";
      const cls = ch === "." ? "p" : ch;
      return `<span class="sparkbar__tick sparkbar__tick--${cls}" title="${escapeHtml(day)}: ${labels[state]}"></span>`;
    })
    .join("");

  return `<span class="sparkbar" aria-label="${historyDays.length}-day check history">${ticks}</span>`;
}

function friendlyCheckNote(note) {
  const raw = String(note ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  if (/operation was aborted|timeout/i.test(raw)) return "Timed out (10s)";
  if (/ssl\/tls alert|handshake failure|ssl routines/i.test(raw)) return "TLS handshake blocked";
  if (/^HTTP \d{3}$/.test(raw)) return raw;
  return raw.replace(/^fetch failed:\s*/i, "").slice(0, 90);
}

function renderStatusSections(catalog, linkStatus, repositoryUrl, now) {
  const orderedCategories = [
    ...catalog.categories.filter((category) => category.name === "Government Services"),
    ...catalog.categories.filter((category) => category.name !== "Government Services")
  ];
  const historyDays = Array.isArray(linkStatus.historyDays) ? linkStatus.historyDays : [];

  return orderedCategories
    .map((category) => {
      const isSpotlight = category.name === "Government Services";
      const meta = categoryMetaFor(category);
      let reachableCount = 0;

      const rowsHtml = category.items
        .map((item) => {
          const check = resolveItemCheck(item, linkStatus);
          if (check.state === "reachable") reachableCount += 1;

          const isGov = isOfficialGovDomain(item.url);
          const legacyHttp = !check.https;
          const brokenDays =
            check.state === "broken" && check.since
              ? Math.max(1, Math.floor((now.getTime() - Date.parse(check.since)) / DAY_MS))
              : 0;

          let stateLabel = "Pending";
          let noteText = "Pending next check";
          if (check.state === "reachable") {
            stateLabel = check.status ? `${check.status} OK` : "Available";
            noteText = check.ms !== null ? `${check.ms} ms` : "Responded";
          } else if (check.state === "unconfirmed") {
            stateLabel = "Unconfirmed";
            const cleanNote = friendlyCheckNote(check.note);
            noteText = cleanNote
              ? `${cleanNote} · may work in Nepal`
              : "Blocked or timed out";
          } else if (check.state === "broken") {
            stateLabel = brokenDays > 0 ? `Broken (${brokenDays}d)` : "Broken";
            noteText = friendlyCheckNote(check.note) || "Check failed";
          }

          const govTag = isGov ? `<span class="listing-card__verified">Official .gov.np</span>` : "";
          const httpTag = legacyHttp
            ? `<span class="status-row__tag">${check.redirectsToHttps ? "HTTP → HTTPS" : "HTTP only"}</span>`
            : "";
          const actionHtml =
            check.state === "broken"
              ? `<a class="status-row__action" href="${escapeHtml(
                  buildUpdateIssueUrl(repositoryUrl, item, `Broken link reported on /status/: ${check.note || "check failed"}.`)
                )}" target="_blank" rel="noopener noreferrer">Fix link</a>`
              : legacyHttp
                ? `<a class="status-row__action" href="${escapeHtml(
                    buildUpdateIssueUrl(repositoryUrl, item, "Upgrade legacy HTTP URL to HTTPS.")
                  )}" target="_blank" rel="noopener noreferrer">Use HTTPS</a>`
                : `<span></span>`;

          const searchData = [item.name, item.domain, item.category, check.state, check.note].join(" ");
          const sparkbar = renderSparkbar(linkStatus.history?.[item.url], historyDays);

          return `
              <li
                class="status-row"
                data-status-row
                data-state="${escapeHtml(check.state)}"
                data-is-gov="${isGov ? "true" : "false"}"
                data-legacy-http="${legacyHttp ? "true" : "false"}"
                data-search="${escapeHtml(searchData)}"
              >
                <span class="status-dot status-dot--${escapeHtml(check.state)}" aria-hidden="true"></span>
                <div class="status-row__identity">
                  <a class="status-row__name" href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name)}</a>
                  <span class="status-row__domain">${escapeHtml(item.domain)}</span>
                  ${govTag}${httpTag}
                </div>
                <div class="status-row__detail">
                  <span class="status-row__state status-row__state--${escapeHtml(check.state)}">${escapeHtml(stateLabel)}</span>
                  <span class="status-row__note" title="${escapeHtml(noteText)}">${escapeHtml(noteText)}</span>
                </div>
                ${sparkbar}
                ${actionHtml}
              </li>`;
        })
        .join("");

      const hasChecks = Boolean(linkStatus.checks && Object.keys(linkStatus.checks).length > 0);
      const countText = hasChecks
        ? `${reachableCount}/${category.items.length} available`
        : `${category.items.length} ${category.items.length === 1 ? "listing" : "listings"}`;

      return `
          <section class="status-section${isSpotlight ? " status-section--spotlight" : ""}" data-status-section>
            <div class="status-section__head">
              <h2>${renderCategoryIcon(meta.icon)} ${escapeHtml(isSpotlight ? "Government Services (.gov.np)" : category.name)}</h2>
              <span class="status-section__count">${escapeHtml(countText)}</span>
            </div>
            <ul class="status-list">${rowsHtml}</ul>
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
- [Link health status](${siteUrl}status/): automated 6-hour reachability checks including official .gov.np portals
- [Raw link status JSON](${siteUrl}link-status.json): latest check results and 30-day rolling history
- [Source list](${config.repositoryUrl}/blob/main/README.md): the same listings in Markdown, and the source of truth

## Categories

${categories.join("\n")}

## Contribute

- [Add a listing](${siteUrl}add/): short form, needs a GitHub account
- [Contribution guide](${config.repositoryUrl}/blob/main/CONTRIBUTING.md): what can be listed, and how to correct or remove an entry
- [License](${config.repositoryUrl}/blob/main/LICENSE.md): listings are CC BY 4.0, so credit Tech in Nepal when reusing them; code is MIT
`;
}

function serializeJsonLd(payload) {
  return JSON.stringify(payload).replaceAll("<", "\\u003c");
}

function renderStructuredData(catalog, config, canonicalUrl, buildTime) {
  const payload = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${canonicalUrl}#website`,
        name: config.title,
        description: config.description,
        url: canonicalUrl,
        inLanguage: "en",
        potentialAction: {
          "@type": "SearchAction",
          target: `${canonicalUrl}?q={search_term_string}`,
          "query-input": "required name=search_term_string"
        }
      },
      {
        "@type": "CollectionPage",
        "@id": `${canonicalUrl}#collection`,
        name: `${config.title} — Nepal Tech Companies, Startups, Apps & .gov.np Directory`,
        description: config.description,
        url: canonicalUrl,
        inLanguage: "en",
        dateModified: buildTime.toISOString(),
        license: "https://creativecommons.org/licenses/by/4.0/",
        isPartOf: { "@id": `${canonicalUrl}#website` },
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
      },
      {
        "@type": "FAQPage",
        "@id": `${canonicalUrl}#faq`,
        mainEntity: [
          {
            "@type": "Question",
            name: "Who can be listed on Tech in Nepal?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Anything real and tech-related with a clear link to Nepal: software companies, startups, apps, government services, open-source projects, communities, blogs, and YouTube channels."
            }
          },
          {
            "@type": "Question",
            name: "Does listing on Tech in Nepal cost anything?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "No — Tech in Nepal is completely free and open source."
            }
          },
          {
            "@type": "Question",
            name: "How do I add a company, app, or resource to Tech in Nepal?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Fill in the short submission form with a link, name, category, and one-line description using a free GitHub account. Once reviewed by a maintainer, it goes live within minutes."
            }
          },
          {
            "@type": "Question",
            name: "How does search work on Tech in Nepal?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Search runs 100% locally in your browser with zero tracking. It checks exact words first, then everyday topics in English, Roman Nepali, and Devanagari, and finally phonetic or close typo matches."
            }
          },
          {
            "@type": "Question",
            name: "Can I reuse the Tech in Nepal directory listings or code?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Yes, even commercially. Directory listings and catalog.json are licensed under CC BY 4.0 (credit Tech in Nepal and its contributors), and website code is MIT licensed."
            }
          }
        ]
      }
    ]
  };

  return serializeJsonLd(payload);
}

function renderSubpageStructuredData({ title, description, pageUrl, homeUrl, siteTitle, breadcrumbName, buildTime }) {
  return serializeJsonLd({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: title,
        description,
        url: pageUrl,
        inLanguage: "en",
        dateModified: buildTime.toISOString(),
        isPartOf: { "@id": `${homeUrl}#website` }
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: siteTitle, item: homeUrl },
          { "@type": "ListItem", position: 2, name: breadcrumbName, item: pageUrl }
        ]
      }
    ]
  });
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
  addScriptSource,
  statusTemplate,
  statusStylesheetSource,
  statusScriptSource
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
  readFile(path.join(sourceDirectory, "assets/add.js"), "utf8"),
  readFile(path.join(sourceDirectory, "status/index.html"), "utf8"),
  readFile(path.join(sourceDirectory, "assets/status.css"), "utf8"),
  readFile(path.join(sourceDirectory, "assets/status.js"), "utf8")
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
const statusPageUrl = joinUrl(siteOrigin, basePath, "status/");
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
  STRUCTURED_DATA: renderStructuredData(catalog, config, canonicalUrl, buildTime),
  TOTAL_CATEGORIES: catalog.categories.length,
  TOTAL_LISTINGS: catalog.items.length,
  UPDATED_DATE: escapeHtml(fullDate.format(buildTime)),
  YEAR: buildTime.getUTCFullYear()
});

const renderedAddPage = replaceTokens(addTemplate, {
  ...sharedTokens,
  ADD_PAGE_URL: escapeHtml(addPageUrl),
  ADD_SCRIPT_REVISION: assetRevision(addScriptSource),
  ADD_STRUCTURED_DATA: renderSubpageStructuredData({
    title: `Add a Listing — ${config.title} Directory`,
    description:
      "Submit a software company, startup, app, open-source project, or community to Nepal's technology directory.",
    pageUrl: addPageUrl,
    homeUrl: canonicalUrl,
    siteTitle: config.title,
    breadcrumbName: "Add a listing",
    buildTime
  }),
  ADD_STYLESHEET_REVISION: assetRevision(addStylesheetSource),
  CATEGORY_CHOICES: renderCategoryChoices(catalog.categories),
  DESCRIPTION_MAX
});

const statusRecords = catalog.items.map((item) => ({
  item,
  check: resolveItemCheck(item, linkStatus)
}));
const hasLiveStatus = Boolean(linkStatus.checks && Object.keys(linkStatus.checks).length > 0);
const reachableCount = statusRecords.filter(({ check }) => check.state === "reachable").length;
const unconfirmedCount = statusRecords.filter(({ check }) => check.state === "unconfirmed").length;
const brokenCount = statusRecords.filter(({ check }) => check.state === "broken").length;
const legacyHttpCount = statusRecords.filter(({ check }) => !check.https).length;
const govCount = catalog.items.filter((item) => isOfficialGovDomain(item.url)).length;
const httpsPercent = catalog.items.length
  ? Math.round(((catalog.items.length - legacyHttpCount) / catalog.items.length) * 100)
  : 100;
const checkedDate = linkStatus.checkedAt ? new Date(linkStatus.checkedAt) : null;
const hasCheckedDate = Boolean(checkedDate && !Number.isNaN(checkedDate.getTime()));
const historyDaysCount = Array.isArray(linkStatus.historyDays) ? linkStatus.historyDays.length : 0;

const renderedStatusPage = replaceTokens(statusTemplate, {
  ...sharedTokens,
  BROKEN_COUNT: brokenCount,
  CHECKED_AT_ISO: hasCheckedDate ? escapeHtml(checkedDate.toISOString()) : "",
  CHECKED_AT_LABEL: hasCheckedDate
    ? `Last checked ${escapeHtml(fullDateTimeUtc.format(checkedDate))} UTC`
    : "Live checks populate on the 6-hour automated build",
  GOV_COUNT: govCount,
  HISTORY_CAPTION:
    historyDaysCount > 0
      ? `${historyDaysCount}-day history`
      : "30-day history",
  HTTPS_PERCENT: httpsPercent,
  LEGACY_HTTP_COUNT: legacyHttpCount,
  LEGACY_HTTP_LABEL: legacyHttpCount === 1 ? "link" : "links",
  REACHABLE_COUNT: reachableCount,
  STATUS_LOCAL_NOTICE: hasLiveStatus
    ? ""
    : `<p class="status-local-notice"><strong>Local build preview:</strong> no <code>LINK_STATUS_FILE</code> was passed. Run <code>npm run audit:http -- --output=/tmp/link-status.json</code> and rebuild with <code>LINK_STATUS_FILE=/tmp/link-status.json npm run build</code> to inspect live check results.</p>`,
  STATUS_PAGE_URL: escapeHtml(statusPageUrl),
  STATUS_SCRIPT_REVISION: assetRevision(statusScriptSource + searchHelpersSource),
  STATUS_SECTIONS: renderStatusSections(catalog, linkStatus, config.repositoryUrl, buildTime),
  STATUS_STRUCTURED_DATA: renderSubpageStructuredData({
    title: `Status Page — Nepal Tech & .gov.np Link Health | ${config.title}`,
    description:
      "Automated 6-hour link availability checks for Nepal's technology directory, ISPs, apps, and official .gov.np portals.",
    pageUrl: statusPageUrl,
    homeUrl: canonicalUrl,
    siteTitle: config.title,
    breadcrumbName: "Status Page",
    buildTime
  }),
  STATUS_STYLESHEET_REVISION: assetRevision(statusStylesheetSource),
  TOTAL_LISTINGS: catalog.items.length,
  UNCONFIRMED_COUNT: unconfirmedCount,
  UPDATED_DATE: escapeHtml(fullDate.format(buildTime)),
  YEAR: buildTime.getUTCFullYear()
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
await mkdir(path.join(outputDirectory, "status"), { recursive: true });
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
  writeFile(path.join(outputDirectory, "status/index.html"), renderedStatusPage),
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
    )}</loc><lastmod>${buildTime.toISOString().slice(0, 10)}</lastmod></url>\n  <url><loc>${escapeHtml(
      statusPageUrl
    )}</loc><lastmod>${buildTime.toISOString().slice(0, 10)}</lastmod></url>\n  <url><loc>${escapeHtml(
      addPageUrl
    )}</loc><lastmod>${buildTime.toISOString().slice(0, 10)}</lastmod></url>\n</urlset>\n`
  )
]);

console.log(`Built _site: ${catalogSummary(catalog)}.`);
