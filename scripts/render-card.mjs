export const INITIAL_VISIBLE_CARDS = 9;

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

/**
 * Renders one listing card. The whole card is a single link to the listing.
 * options.isBroken marks a URL that failed the automated link check;
 * options.isNew adds a "New" badge for recent additions.
 */
export function renderCard(item, index, { isBroken = false, isNew = false } = {}) {
  const searchText = [item.name, item.description, item.category, item.domain]
    .join(" ")
    .toLowerCase();
  const hiddenClass = index >= INITIAL_VISIBLE_CARDS ? " is-initially-hidden" : "";
  const badge = isNew ? `<span class="badge">New</span>` : "";
  const warning = isBroken
    ? `
        <span class="listing-card__warning" role="img" aria-label="Link broken when last checked" title="Link broken when last checked">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2 14 14H2L8 2Z" /><path d="M8 6v3.5M8 12h.01" /></svg>
        </span>`
    : "";

  return `
    <article class="listing-card${hiddenClass}" data-card data-search="${escapeHtml(searchText)}">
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
        <span class="listing-card__domain" data-highlight>${escapeHtml(item.domain)}</span>${warning}
      </div>
    </article>`;
}
