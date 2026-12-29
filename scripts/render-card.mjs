import { slugify } from "./catalog.mjs";
import { isOfficialGovDomain } from "../site/assets/search-helpers.js";

export const INITIAL_VISIBLE_CARDS = 9;

const monthYear = new Intl.DateTimeFormat("en", {
  month: "short",
  year: "numeric",
  timeZone: "UTC"
});

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function monogram(name) {
  const letter = String(name).trim().match(/[\p{L}\p{N}]/u)?.[0] ?? "?";
  return letter.toUpperCase();
}

export function renderMonogram(name, className = "monogram") {
  return `<span class="${className}" aria-hidden="true">${escapeHtml(monogram(name))}</span>`;
}

function hostFromUrl(url, fallback) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return fallback;
  }
}

/**
 * Renders one listing card. The whole card is a single link to the listing.
 * options.isBroken marks a URL that failed the automated link check;
 * options.isNew adds a "New" badge for recent additions;
 * options.addedOn attaches the first-seen date for sorting and detail preview.
 */
export function renderCard(
  item,
  index,
  { isBroken = false, isNew = false, brokenReason = "", addedOn = null } = {}
) {
  const searchText = [item.name, item.description, item.category, item.domain]
    .join(" ")
    .toLowerCase();
  const hiddenClass = index >= INITIAL_VISIBLE_CARDS ? " is-initially-hidden" : "";
  const isGov = isOfficialGovDomain(item.url);
  const isOpenSource = item.category === "Open Source";
  const categorySlug = item.categoryId || slugify(item.category || "listing");
  const itemId = `${categorySlug}--${slugify(item.name) || index}`;
  const addedIso = addedOn instanceof Date && !Number.isNaN(addedOn.getTime())
    ? addedOn.toISOString().slice(0, 10)
    : "";
  const addedLabel = addedIso ? monthYear.format(addedOn) : "";
  const host = hostFromUrl(item.url, item.domain);

  const badge = isNew ? `<span class="badge">New</span>` : "";
  const verified = isGov
    ? `
        <span class="listing-card__verified" title="Official Nepal government domain (.gov.np)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 13 3.5v4c0 3.2-2.2 5.7-5 7-2.8-1.3-5-3.8-5-7v-4l5-2Z" /><path d="m5.8 8 1.5 1.5L10.4 6.4" /></svg>
          <span>Official</span>
        </span>`
    : "";
  const warning = isBroken
    ? `
        <span class="listing-card__warning" role="img" aria-label="Link broken when last checked" title="Link broken when last checked">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 14 14H2L8 2Z" /><path d="M8 6v3.5M8 12h.01" /></svg>
        </span>`
    : "";

  return `
    <article
      class="listing-card${hiddenClass}"
      data-card
      data-item-id="${escapeHtml(itemId)}"
      data-order="${index}"
      data-name="${escapeHtml(item.name)}"
      data-url="${escapeHtml(item.url)}"
      data-host="${escapeHtml(host)}"
      data-domain="${escapeHtml(item.domain)}"
      data-category="${escapeHtml(item.category)}"
      data-category-id="${escapeHtml(categorySlug)}"
      data-is-new="${isNew ? "true" : "false"}"
      data-is-gov="${isGov ? "true" : "false"}"
      data-is-open-source="${isOpenSource ? "true" : "false"}"
      data-is-broken="${isBroken ? "true" : "false"}"
      data-broken-reason="${escapeHtml(brokenReason)}"
      data-added="${escapeHtml(addedIso)}"
      data-added-label="${escapeHtml(addedLabel)}"
      data-search="${escapeHtml(searchText)}"
    >
      <div class="listing-card__head">
        ${renderMonogram(item.name)}
        <h3 class="listing-card__title">
          <a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer" data-highlight>${escapeHtml(item.name)}</a>
        </h3>
        ${badge}
      </div>
      <p class="listing-card__description" data-description data-highlight>${escapeHtml(item.description)}</p>
      <button class="listing-card__more" type="button" data-more aria-expanded="false" aria-label="Full description of ${escapeHtml(item.name)}" hidden>
        <span>More</span>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
      </button>
      <div class="listing-card__meta">
        <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" /><path d="M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12" /></svg>
        <span class="listing-card__domain" data-highlight>${escapeHtml(item.domain)}</span>${verified}${warning}
        <button
          class="listing-card__info"
          type="button"
          data-card-info
          aria-label="Details, copy URL and suggest edit for ${escapeHtml(item.name)}"
          title="Details, copy URL &amp; suggest edit"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.25" /><path d="M8 7.2v3.6M8 4.8h.01" /></svg>
        </button>
      </div>
    </article>`;
}
