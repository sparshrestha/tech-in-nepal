import { formatIssueBody, issueTitle } from "./listing-rules.js";
import {
  answerLocalQuestion,
  ASK_STARTERS,
  matchListings,
  normalizeSearchText
} from "./search-helpers.js";

const root = document.documentElement;
const themeToggles = [...document.querySelectorAll("[data-theme-toggle]")];
const themeColor = document.querySelector('meta[name="theme-color"]');
const githubLinks = [...document.querySelectorAll("[data-github-repository]")];
const backToTop = document.querySelector("[data-back-to-top]");

function setTheme(theme) {
  root.dataset.theme = theme;
  try {
    localStorage.setItem("tech-in-nepal-theme", theme);
  } catch {
    // Theme switching still works when browser storage is unavailable.
  }
  themeColor?.setAttribute("content", theme === "dark" ? "#0f0f0f" : "#ffffff");
  const label = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
  for (const toggle of themeToggles) {
    const text = toggle.querySelector("[data-theme-label]");
    if (text) text.textContent = label;
    else toggle.setAttribute("aria-label", label);
  }
}

setTheme(root.dataset.theme === "dark" ? "dark" : "light");

themeToggles.forEach((toggle) => {
  toggle.addEventListener("click", () => setTheme(root.dataset.theme === "dark" ? "light" : "dark"));
});

async function loadGithubStars() {
  if (githubLinks.length === 0) return;

  try {
    const response = await fetch("https://api.github.com/repos/sparshrestha/tech-in-nepal");
    if (!response.ok) return;

    const payload = await response.json();
    const count = Number(payload.stargazers_count);
    if (!Number.isInteger(count) || count < 0) return;

    const formattedCount = count.toLocaleString("en-US");
    const starWord = count === 1 ? "star" : "stars";

    for (const link of githubLinks) {
      const stars = link.querySelector("[data-github-stars]");
      const starCount = link.querySelector("[data-github-star-count]");
      if (stars && starCount) {
        starCount.textContent = formattedCount;
        stars.classList.add("is-visible");
      }
      const label = link.dataset.githubLabel || "Tech in Nepal on GitHub";
      link.setAttribute("aria-label", `${label}, ${formattedCount} ${starWord}`);
    }
  } catch {
    // Keep the GitHub link usable when the request fails.
  }
}

void loadGithubStars();

function updateBackToTop() {
  if (!backToTop) return;
  const revealAfter = Math.min(600, window.innerHeight * 0.8);
  backToTop.hidden = window.scrollY <= revealAfter;
}

window.addEventListener("scroll", updateBackToTop, { passive: true });
window.addEventListener("resize", updateBackToTop);
backToTop?.addEventListener("click", () => {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
});
updateBackToTop();

// Directory-specific interactive logic (not present on /add/).
const searchInput = document.querySelector("[data-search-input]");

if (searchInput) {
  const repositoryUrl = document.body.dataset.repository || "https://github.com/sparshrestha/tech-in-nepal";
  const assetBase = document.body.dataset.assetBase || "";
  const directoryStatus = document.querySelector("[data-directory-status]");
  const searchStatus = document.querySelector("[data-search-status]");
  const searchModePill = document.querySelector("[data-search-mode]");
  const emptyState = document.querySelector("[data-empty-state]");
  const emptyStateMessage = document.querySelector("[data-empty-state-message]");
  const clearSearch = document.querySelector("[data-clear-search]");
  const clearFilters = document.querySelector("[data-clear-filters]");
  const cards = [...document.querySelectorAll("[data-card]")];
  const sections = [...document.querySelectorAll("[data-section]")];
  const categoryFilters = [...document.querySelectorAll("[data-category-filter]")];
  const validCategories = new Set(sections.map((section) => section.id));
  const overview = document.querySelector("[data-overview]");
  const categoryBar = document.querySelector("[data-category-bar]");
  const categoryRow = document.querySelector("[data-category-row]");
  const directory = document.querySelector("[data-directory]");
  const toolbar = document.querySelector("[data-toolbar]");
  const navMenu = document.querySelector("[data-nav-menu]");
  const sidebar = document.querySelector("[data-sidebar]");
  const searchShortcut = document.querySelector("[data-search-shortcut]");
  const quickSearches = document.querySelector("[data-quick-searches]");
  const quickSearchButtons = [...document.querySelectorAll("[data-quick-search]")];
  const searchJumps = document.querySelector("[data-search-jumps]");
  const searchJumpsList = document.querySelector("[data-search-jumps-list]");

  let selectedCategory = "";
  let activeItemId = "";

  const preparedItems = cards.map((card) => {
    const id = card.dataset.itemId;
    const searchText = normalizeSearchText(card.dataset.search);
    return {
      id,
      card,
      name: card.dataset.name,
      url: card.dataset.url,
      host: card.dataset.host,
      domain: card.dataset.domain,
      category: card.dataset.category,
      categoryId: card.dataset.categoryId,
      description: card.querySelector("[data-description]")?.textContent ?? "",
      isNew: card.dataset.isNew === "true",
      isGov: card.dataset.isGov === "true",
      isBroken: card.dataset.isBroken === "true",
      brokenReason: card.dataset.brokenReason || "",
      addedLabel: card.dataset.addedLabel || "",
      searchText,
      words: searchText.split(/\s+/).filter(Boolean),
      nameNormalized: normalizeSearchText(card.dataset.name)
    };
  });
  const itemById = new Map(preparedItems.map((item) => [item.id, item]));

  // Marks every match of the search words, ignoring case and accents like the search does.
  function highlight(element, tokens) {
    const text = element.textContent;
    if (tokens.length === 0) {
      if (element.firstElementChild) element.textContent = text;
      return;
    }

    let folded = "";
    const positions = [];
    let index = 0;
    for (const character of text) {
      const plain = character.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      for (let unit = 0; unit < plain.length; unit += 1) positions.push([index, index + character.length]);
      folded += plain;
      index += character.length;
    }

    const ranges = [];
    for (const token of tokens) {
      if (!token) continue;
      for (let at = folded.indexOf(token); at !== -1; at = folded.indexOf(token, at + token.length)) {
        ranges.push([positions[at][0], positions[at + token.length - 1][1]]);
      }
    }
    ranges.sort((a, b) => a[0] - b[0]);

    if (ranges.length === 0) {
      if (element.firstElementChild) element.textContent = text;
      return;
    }

    const content = document.createDocumentFragment();
    let end = 0;
    for (const [from, to] of ranges) {
      if (to <= end) continue;
      const start = Math.max(from, end);
      content.append(text.slice(end, start));
      const mark = document.createElement("mark");
      mark.textContent = text.slice(start, to);
      content.append(mark);
      end = to;
    }
    content.append(text.slice(end));
    element.replaceChildren(content);
  }

  function selectedCategoryName() {
    if (!selectedCategory) return "";
    return categoryFilters.find((filter) => filter.dataset.categoryFilter === selectedCategory)?.dataset.categoryName;
  }

  function updateUrl(mode = "replace") {
    const url = new URL(window.location.href);
    const query = searchInput.value.trim();

    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");

    if (selectedCategory) url.searchParams.set("category", selectedCategory);
    else url.searchParams.delete("category");

    if (activeItemId) url.searchParams.set("item", activeItemId);
    else url.searchParams.delete("item");

    url.hash = "";
    window.history[`${mode}State`]({}, "", `${url.pathname}${url.search}`);
  }

  function updateSectionCount(section, matchCount, total) {
    const listings = total === 1 ? "listing" : "listings";
    section.querySelector("[data-section-count]").textContent =
      matchCount === null ? String(total) : `${matchCount} of ${total}`;
    section.querySelector("[data-section-count-label]").textContent =
      matchCount === null ? `${total} ${listings}` : `${matchCount} of ${total} ${listings} match`;
  }

  function showActiveChip() {
    const chip = categoryRow?.querySelector(".is-active");
    if (!chip) return;
    const offset = chip.getBoundingClientRect().left - categoryRow.getBoundingClientRect().left;
    categoryRow.scrollLeft += offset - (categoryRow.clientWidth - chip.offsetWidth) / 2;
  }

  function renderSearchJumps(categoryMatchCounts, isSearching) {
    if (!searchJumps || !searchJumpsList) return;
    if (!isSearching || selectedCategory) {
      searchJumps.hidden = true;
      searchJumpsList.replaceChildren();
      return;
    }

    const matchingSections = sections
      .map((section) => ({
        id: section.id,
        name: section.querySelector("h2")?.textContent?.trim() ?? section.id,
        count: categoryMatchCounts.get(section.id) ?? 0
      }))
      .filter((entry) => entry.count > 0);

    if (matchingSections.length < 2) {
      searchJumps.hidden = true;
      searchJumpsList.replaceChildren();
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const entry of matchingSections) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "search-jump-pill";
      button.textContent = `${entry.name} `;
      const count = document.createElement("span");
      count.textContent = String(entry.count);
      button.append(count);
      button.addEventListener("click", () => {
        selectedCategory = entry.id;
        updateCatalog();
        updateUrl("push");
        revealResults();
      });
      fragment.append(button);
    }

    searchJumpsList.replaceChildren(fragment);
    searchJumps.hidden = false;
  }

  function updateCatalog() {
    const query = searchInput.value.trim();
    const searchResult = matchListings(preparedItems, query);
    const isSearching = query.length > 0;
    const categoryMatchCounts = new Map();
    let resultCount = 0;

    for (const section of sections) {
      const sectionCards = [...section.querySelectorAll("[data-card]")];
      const matchesCategory = !selectedCategory || section.id === selectedCategory;
      let categoryMatchCount = 0;
      let sectionResultCount = 0;

      for (const card of sectionCards) {
        const item = itemById.get(card.dataset.itemId);
        const matchesSearch = !isSearching || searchResult.matchedIds.has(item.id);
        const matches = matchesCategory && matchesSearch;

        card.classList.toggle("is-searching", isSearching);
        card.hidden = !matches;
        for (const element of card.querySelectorAll("[data-highlight]")) {
          highlight(element, matches && isSearching ? searchResult.highlightTokens : []);
        }
        if (matchesSearch) categoryMatchCount += 1;
        if (matches) sectionResultCount += 1;
      }

      categoryMatchCounts.set(section.id, categoryMatchCount);
      resultCount += sectionResultCount;
      section.hidden = !matchesCategory || (isSearching && sectionResultCount === 0);
      updateSectionCount(section, isSearching ? sectionResultCount : null, sectionCards.length);

      const showMore = section.querySelector("[data-show-more]");
      if (showMore) showMore.hidden = isSearching;
    }

    for (const filter of categoryFilters) {
      const category = filter.dataset.categoryFilter;
      const matchCount = categoryMatchCounts.get(category) ?? 0;
      const active = category === selectedCategory;
      const hasMatches = Boolean(category) && isSearching && matchCount > 0;

      const count = filter.querySelector("[data-filter-count]");
      if (count) {
        const total = category
          ? matchCount
          : [...categoryMatchCounts.values()].reduce((sum, value) => sum + value, 0);
        count.textContent = isSearching ? String(total) : count.dataset.filterCount;
        filter.classList.toggle("is-empty", isSearching && total === 0);
      }

      filter.classList.toggle("is-active", active);
      filter.classList.toggle("has-matches", hasMatches);
      if (active) filter.setAttribute("aria-current", "true");
      else filter.removeAttribute("aria-current");

      if (hasMatches) {
        const listingLabel = matchCount === 1 ? "listing" : "listings";
        filter.setAttribute("aria-label", `${filter.dataset.categoryName}, ${matchCount} matching ${listingLabel}`);
      } else {
        filter.removeAttribute("aria-label");
      }
    }

    const categoryName = selectedCategoryName();
    const listingLabel = resultCount === 1 ? "listing" : "listings";
    const resultLabel = resultCount === 1 ? "result" : "results";

    emptyState.hidden = resultCount !== 0;
    if (resultCount === 0) {
      emptyStateMessage.textContent = categoryName
        ? `Not found in ${categoryName}.`
        : "Not found in any category.";
    }

    const isFiltering = isSearching || Boolean(selectedCategory);
    if (directoryStatus) directoryStatus.hidden = !isFiltering;
    clearFilters.hidden = !isFiltering;
    if (overview) overview.hidden = isFiltering;
    if (categoryBar) categoryBar.hidden = !isFiltering;
    if (quickSearches) quickSearches.hidden = isSearching;
    showActiveChip();
    root.classList.toggle("has-search-query", isSearching);
    renderSearchJumps(categoryMatchCounts, isSearching);

    if (searchModePill) {
      if (isSearching && resultCount > 0 && searchResult.mode === "intent") {
        searchModePill.textContent = `Topic match: ${searchResult.intentLabels[0]}`;
        searchModePill.hidden = false;
      } else if (isSearching && resultCount > 0 && searchResult.mode === "fuzzy") {
        searchModePill.textContent = "Closest spelling matches";
        searchModePill.hidden = false;
      } else {
        searchModePill.hidden = true;
      }
    }

    if (query && categoryName) {
      searchStatus.textContent = `${resultCount} ${resultLabel} for “${query}” in ${categoryName}`;
    } else if (query) {
      searchStatus.textContent = `${resultCount} ${resultLabel} for “${query}”`;
    } else if (categoryName) {
      searchStatus.textContent = `${resultCount} ${listingLabel} in ${categoryName}`;
    } else {
      searchStatus.textContent = "";
    }
  }

  function revealResults() {
    if (!directory || !toolbar) return;
    const target = categoryBar?.offsetHeight ? categoryBar : directory;
    const top = target.getBoundingClientRect().top;
    if (top < toolbar.getBoundingClientRect().bottom || top > window.innerHeight * 0.6) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    }
  }

  function clearAllFilters(mode = "push") {
    searchInput.value = "";
    selectedCategory = "";
    updateCatalog();
    updateUrl(mode);
    searchInput.focus();
  }

  searchInput.addEventListener("input", () => {
    updateCatalog();
    updateUrl("replace");
  });

  quickSearchButtons.forEach((button) => {
    button.addEventListener("click", () => {
      searchInput.value = button.dataset.quickSearch || "";
      updateCatalog();
      updateUrl("push");
      revealResults();
    });
  });

  categoryFilters.forEach((filter) => {
    filter.addEventListener("click", (event) => {
      event.preventDefault();
      if (navMenu) navMenu.open = false;
      const category = filter.dataset.categoryFilter;
      if (category !== selectedCategory) {
        selectedCategory = category;
        updateCatalog();
        updateUrl("push");
      }
      revealResults();
    });
  });

  document.addEventListener("click", (event) => {
    if (navMenu?.open && !navMenu.contains(event.target)) navMenu.open = false;
  });

  navMenu?.querySelector("[data-nav-more]")?.addEventListener("click", (event) => {
    if (event.target.closest("a")) navMenu.open = false;
  });

  // Keep scroll-padding in step with the sticky toolbar's height.
  if (toolbar) {
    const setToolbarHeight = () => root.style.setProperty("--toolbar-height", `${toolbar.offsetHeight}px`);
    setToolbarHeight();
    if ("ResizeObserver" in window) new ResizeObserver(setToolbarHeight).observe(toolbar);
  }

  // Highlight the sidebar entry of the category in view.
  if (sidebar && "IntersectionObserver" in window) {
    const links = new Map(
      [...sidebar.querySelectorAll("[data-category-filter]")].map((link) => [link.dataset.categoryFilter, link])
    );
    const visible = new Set();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (isIntersecting) visible.add(target);
          else visible.delete(target);
        }
        const current = links.get(sections.find((section) => visible.has(section))?.id);
        for (const link of links.values()) link.classList.toggle("is-current", link === current);
        if (!current) return;

        const top = current.offsetTop;
        const bottom = top + current.offsetHeight;
        if (top < sidebar.scrollTop) sidebar.scrollTop = top;
        else if (bottom > sidebar.scrollTop + sidebar.clientHeight) sidebar.scrollTop = bottom - sidebar.clientHeight;
      },
      { rootMargin: "-35% 0px -60% 0px" }
    );
    sections.forEach((section) => observer.observe(section));
  }

  // Offer "More" only where the description is cut off.
  const descriptions = cards.map((card) => card.querySelector("[data-description]"));

  function updateMoreButton(description) {
    const card = description.closest("[data-card]");
    if (card.classList.contains("is-full")) return;
    card.querySelector("[data-more]").hidden = description.scrollHeight <= description.clientHeight + 1;
  }

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver((entries) => entries.forEach(({ target }) => updateMoreButton(target)));
    descriptions.forEach((description) => observer.observe(description));
    document.fonts?.ready.then(() => descriptions.forEach(updateMoreButton));
  }

  document.querySelectorAll("[data-more]").forEach((button) => {
    button.addEventListener("click", () => {
      const expanded = button.closest("[data-card]").classList.toggle("is-full");
      button.setAttribute("aria-expanded", String(expanded));
      button.querySelector("span").textContent = expanded ? "Less" : "More";
    });
  });

  // URL-synced Listing Detail, Anti-Phishing & Share Dialog
  const detailDialog = document.querySelector("[data-detail-dialog]");
  const detailMonogram = detailDialog?.querySelector("[data-detail-monogram]");
  const detailTitle = detailDialog?.querySelector("[data-detail-title]");
  const detailCategory = detailDialog?.querySelector("[data-detail-category]");
  const detailBadges = detailDialog?.querySelector("[data-detail-badges]");
  const detailDescription = detailDialog?.querySelector("[data-detail-description]");
  const detailTrust = detailDialog?.querySelector("[data-detail-trust]");
  const detailHost = detailDialog?.querySelector("[data-detail-host]");
  const detailTrustNote = detailDialog?.querySelector("[data-detail-trust-note]");
  const detailVisit = detailDialog?.querySelector("[data-detail-visit]");
  const detailStatus = detailDialog?.querySelector("[data-detail-status]");
  const detailAdded = detailDialog?.querySelector("[data-detail-added]");
  const detailCopyUrl = detailDialog?.querySelector("[data-detail-copy-url]");
  const detailCopyUrlLabel = detailDialog?.querySelector("[data-detail-copy-url-label]");
  const detailCopy = detailDialog?.querySelector("[data-detail-copy]");
  const detailCopyLabel = detailDialog?.querySelector("[data-detail-copy-label]");
  const detailEdit = detailDialog?.querySelector("[data-detail-edit]");
  const detailClose = detailDialog?.querySelector("[data-detail-close]");
  const detailRelated = detailDialog?.querySelector("[data-detail-related]");
  const detailRelatedLabel = detailDialog?.querySelector("[data-detail-related-label]");
  const detailRelatedList = detailDialog?.querySelector("[data-detail-related-list]");

  const SHARED_PLATFORM_HOSTS =
    /(^|\.)(play\.google\.com|youtube\.com|youtu\.be|github\.com|facebook\.com|twitter\.com|x\.com)$/;

  function formatDestinationAddress(item) {
    try {
      const parsed = new URL(item.url);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (SHARED_PLATFORM_HOSTS.test(host)) {
        const pathAndQuery = `${parsed.pathname}${parsed.search}`.replace(/\/$/, "");
        return `${host}${pathAndQuery}`;
      }
      return parsed.hostname.toLowerCase();
    } catch {
      return item.host || item.domain;
    }
  }

  function findRelatedItems(item, limit = 3) {
    const peers = preparedItems.filter((candidate) => candidate.categoryId === item.categoryId && candidate.id !== item.id);
    if (peers.length <= limit) return peers;
    const itemWords = new Set(item.words.filter((word) => word.length >= 4));
    return peers
      .map((candidate, index) => {
        let overlap = 0;
        for (const word of candidate.words) {
          if (itemWords.has(word)) overlap += 1;
        }
        return { candidate, overlap, index };
      })
      .sort((a, b) => b.overlap - a.overlap || a.index - b.index)
      .slice(0, limit)
      .map(({ candidate }) => candidate);
  }

  function buildEditIssueUrl(item) {
    const fields = {
      changeType: "Update a listing",
      existingUrl: item.url,
      name: item.name,
      url: item.url,
      category: item.category,
      description: ""
    };
    const query = new URLSearchParams({
      title: issueTitle(fields) || `Update listing: ${item.name}`,
      body: formatIssueBody(fields)
    });
    return `${repositoryUrl}/issues/new?${query}`;
  }

  function openDetail(itemId, syncUrl = true) {
    const item = itemById.get(itemId);
    if (!item || !detailDialog) return;

    activeItemId = item.id;
    detailMonogram.textContent = item.card.querySelector(".monogram")?.textContent ?? "?";
    detailTitle.textContent = item.name;
    detailCategory.textContent = item.category;
    detailDescription.textContent = item.description;
    detailHost.textContent = formatDestinationAddress(item);
    detailVisit.href = item.url;
    detailVisit.querySelector("span").textContent = item.isGov ? "Open official .gov.np site" : "Open website";
    detailTrust.classList.toggle("is-gov", item.isGov);
    detailTrustNote.textContent = item.isGov
      ? "Official Nepal government domain (.gov.np). Confirm the address in your browser bar before entering personal details or making payments."
      : "External third-party site. Check the address bar independently before signing in or sharing sensitive details.";
    detailStatus.textContent = item.isBroken
      ? `Flagged: ${item.brokenReason || "Link broken when last checked"}`
      : "Active · Checked daily";
    detailAdded.textContent = item.addedLabel ? `Added ${item.addedLabel}` : "Community catalog";
    detailEdit.href = buildEditIssueUrl(item);
    if (detailCopyUrlLabel) detailCopyUrlLabel.textContent = "Copy URL";
    if (detailCopyLabel) detailCopyLabel.textContent = "Share listing";

    if (detailRelated && detailRelatedList && detailRelatedLabel) {
      const related = findRelatedItems(item, 3);
      if (related.length > 0) {
        detailRelatedLabel.textContent = `More in ${item.category}`;
        const relFragment = document.createDocumentFragment();
        for (const peer of related) {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "detail-dialog__related-chip";
          chip.textContent = peer.name;
          chip.addEventListener("click", () => openDetail(peer.id, true));
          relFragment.append(chip);
        }
        detailRelatedList.replaceChildren(relFragment);
        detailRelated.hidden = false;
      } else {
        detailRelatedList.replaceChildren();
        detailRelated.hidden = true;
      }
    }

    const badges = document.createDocumentFragment();
    if (item.isGov) {
      const govBadge = document.createElement("span");
      govBadge.className = "listing-card__verified";
      govBadge.textContent = "Official .gov.np";
      badges.append(govBadge);
    }
    if (item.isNew) {
      const newBadge = document.createElement("span");
      newBadge.className = "badge";
      newBadge.textContent = "New";
      badges.append(newBadge);
    }
    if (item.isBroken) {
      const brokenBadge = document.createElement("span");
      brokenBadge.className = "search-mode-pill";
      brokenBadge.style.color = "var(--danger)";
      brokenBadge.textContent = "Link warning";
      badges.append(brokenBadge);
    }
    detailBadges.replaceChildren(badges);

    if (syncUrl) updateUrl("push");
    if (!detailDialog.open && typeof detailDialog.showModal === "function") {
      detailDialog.showModal();
    }
  }

  function closeDetail(syncUrl = true) {
    if (!detailDialog) return;
    if (detailDialog.open) detailDialog.close();
    if (activeItemId) {
      activeItemId = "";
      if (syncUrl) updateUrl("replace");
    }
  }

  document.querySelectorAll("[data-card-info]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const card = button.closest("[data-card]");
      if (card) openDetail(card.dataset.itemId, true);
    });
  });

  detailClose?.addEventListener("click", () => closeDetail(true));
  detailDialog?.addEventListener("cancel", () => {
    activeItemId = "";
    updateUrl("replace");
  });
  detailDialog?.addEventListener("click", (event) => {
    if (event.target === detailDialog) closeDetail(true);
  });

  async function copyDirectUrl() {
    const item = itemById.get(activeItemId);
    if (!item || !detailCopyUrlLabel) return;
    try {
      await navigator.clipboard.writeText(item.url);
      detailCopyUrlLabel.textContent = "Copied!";
      setTimeout(() => {
        detailCopyUrlLabel.textContent = "Copy URL";
      }, 1800);
    } catch {
      detailCopyUrlLabel.textContent = "Copy unavailable";
    }
  }

  detailCopyUrl?.addEventListener("click", () => void copyDirectUrl());

  detailCopy?.addEventListener("click", async () => {
    const shareUrl = new URL(window.location.href);
    shareUrl.search = "";
    shareUrl.searchParams.set("item", activeItemId);
    try {
      await navigator.clipboard.writeText(shareUrl.toString());
      detailCopyLabel.textContent = "Link copied!";
      setTimeout(() => {
        detailCopyLabel.textContent = "Share listing";
      }, 1800);
    } catch {
      detailCopyLabel.textContent = "Copied from address bar";
    }
  });

  // Local privacy-first Quick Finder ("Ask") drawer
  const askToggle = document.querySelector("[data-ask-toggle]");
  const askDrawer = document.querySelector("[data-ask-drawer]");
  const askClose = document.querySelector("[data-ask-close]");
  const askForm = document.querySelector("[data-ask-form]");
  const askInput = document.querySelector("[data-ask-input]");
  const askBody = document.querySelector("[data-ask-body]");

  function renderAskResult(question) {
    if (!askBody) return;
    const answer = answerLocalQuestion(preparedItems, question);
    const fragment = document.createDocumentFragment();

    const header = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "ask-answer__title";
    title.textContent = answer.title;
    const summary = document.createElement("p");
    summary.className = "ask-answer__summary";
    summary.textContent = answer.summary;
    header.append(title, summary);
    fragment.append(header);

    if (answer.matches.length > 0) {
      const list = document.createElement("ul");
      list.className = "ask-matches";
      for (const item of answer.matches) {
        const li = document.createElement("li");
        const link = document.createElement("a");
        link.className = "ask-match";
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";

        const main = document.createElement("span");
        main.className = "ask-match__main";
        const name = document.createElement("span");
        name.className = "ask-match__name";
        name.textContent = item.name;
        const meta = document.createElement("span");
        meta.className = "ask-match__meta";
        meta.textContent = `${item.category} · ${item.domain}`;
        main.append(name, meta);
        link.append(main);

        if (item.isGov) {
          const badge = document.createElement("span");
          badge.className = "listing-card__verified";
          badge.textContent = ".gov.np";
          link.append(badge);
        }

        li.append(link);
        list.append(li);
      }
      fragment.append(list);

      if (answer.totalMatches > answer.matches.length && answer.searchQuery) {
        const filterBtn = document.createElement("button");
        filterBtn.type = "button";
        filterBtn.className = "ask-answer__cta";
        filterBtn.textContent = `Show all ${answer.totalMatches} in directory`;
        filterBtn.addEventListener("click", () => {
          setAskOpen(false);
          searchInput.value = answer.searchQuery;
          selectedCategory = "";
          updateCatalog();
          updateUrl("push");
          revealResults();
        });
        fragment.append(filterBtn);
      }
    }

    if (answer.actionHref && answer.actionLabel) {
      const actionLink = document.createElement("a");
      actionLink.className = "ask-answer__cta";
      actionLink.href = `${assetBase}/${answer.actionHref}`;
      actionLink.textContent = answer.actionLabel;
      fragment.append(actionLink);
    }

    const chipsList = answer.followUps?.length ? answer.followUps : ASK_STARTERS;
    const chipsWrap = document.createElement("div");
    chipsWrap.className = "ask-chips";
    for (const prompt of chipsList) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "ask-chip";
      chip.textContent = prompt;
      chip.addEventListener("click", () => {
        if (askInput) askInput.value = prompt;
        renderAskResult(prompt);
      });
      chipsWrap.append(chip);
    }
    fragment.append(chipsWrap);

    askBody.replaceChildren(fragment);
  }

  function setAskOpen(open) {
    if (!askDrawer || !askToggle) return;
    askDrawer.hidden = !open;
    askToggle.setAttribute("aria-expanded", String(open));
    if (open) {
      if (!askBody.childElementCount) renderAskResult("");
      askInput?.focus();
    }
  }

  askToggle?.addEventListener("click", () => setAskOpen(askDrawer?.hidden));
  askClose?.addEventListener("click", () => setAskOpen(false));
  askForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    renderAskResult(askInput?.value ?? "");
  });

  clearSearch?.addEventListener("click", () => clearAllFilters());
  clearFilters?.addEventListener("click", () => clearAllFilters());

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

    if (detailDialog?.open && !isTyping && !event.metaKey && !event.ctrlKey && !event.altKey && event.key.toLowerCase() === "c") {
      event.preventDefault();
      void copyDirectUrl();
      return;
    }

    const slash = event.key === "/" && !isTyping && !event.metaKey && !event.ctrlKey && !event.altKey;
    const commandK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey;
    if (slash || commandK) {
      event.preventDefault();
      if (askDrawer && !askDrawer.hidden) setAskOpen(false);
      searchInput.focus();
      searchInput.select();
    }

    if (event.key === "Escape") {
      if (askDrawer && !askDrawer.hidden) {
        setAskOpen(false);
        askToggle?.focus();
        return;
      }
      if (navMenu?.open) {
        navMenu.open = false;
        navMenu.querySelector("summary")?.focus();
        return;
      }
      if (document.activeElement === searchInput && searchInput.value) {
        searchInput.value = "";
        updateCatalog();
        updateUrl("replace");
      }
    }
  });

  if (searchShortcut) {
    const isApple = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    searchShortcut.textContent = isApple ? "⌘K" : "Ctrl K";
  }

  document.querySelectorAll("[data-show-more]").forEach((button) => {
    const section = button.closest("[data-section]");
    const count = section.querySelectorAll("[data-card]").length;

    button.addEventListener("click", () => {
      const expanded = button.getAttribute("aria-expanded") === "true";
      button.setAttribute("aria-expanded", String(!expanded));
      section.classList.toggle("is-expanded", !expanded);
      button.querySelector("span").textContent = expanded ? `Show all ${count} listings` : "Show less";
    });
  });

  function readUrlState() {
    const url = new URL(window.location.href);
    const category = url.searchParams.get("category") ?? "";
    const itemId = url.searchParams.get("item") ?? "";

    searchInput.value = url.searchParams.get("q") ?? "";
    selectedCategory = validCategories.has(category) ? category : "";

    updateCatalog();

    if (itemId && itemById.has(itemId)) {
      openDetail(itemId, false);
    } else if (detailDialog?.open) {
      closeDetail(false);
    }
  }

  window.addEventListener("popstate", readUrlState);
  readUrlState();
}
