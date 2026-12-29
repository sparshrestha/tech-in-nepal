import { normalizeSearchText, queryTokens } from "./search-helpers.js";

const searchInput = document.querySelector("[data-status-search]");
const shortcut = document.querySelector("[data-status-shortcut]");
const filterControls = [...document.querySelectorAll("[data-status-filter]")];
const sections = [...document.querySelectorAll("[data-status-section]")];
const rows = [...document.querySelectorAll("[data-status-row]")];
const statusBar = document.querySelector("[data-status-bar]");
const resultText = document.querySelector("[data-status-result-text]");
const clearButtons = [...document.querySelectorAll("[data-status-clear]")];
const emptyState = document.querySelector("[data-status-empty]");
const checkedAtEl = document.querySelector("[data-checked-at]");

const validFilters = new Set(["all", "gov", "reachable", "unconfirmed", "broken", "http"]);
let activeFilter = "all";

if (checkedAtEl?.dataset.checkedAt) {
  const checkedDate = new Date(checkedAtEl.dataset.checkedAt);
  if (!Number.isNaN(checkedDate.getTime())) {
    const diffMinutes = Math.max(0, Math.round((Date.now() - checkedDate.getTime()) / 60_000));
    let relative = "just now";
    if (diffMinutes >= 60 * 24) relative = `${Math.floor(diffMinutes / (60 * 24))}d ago`;
    else if (diffMinutes >= 60) relative = `${Math.floor(diffMinutes / 60)}h ago`;
    else if (diffMinutes >= 1) relative = `${diffMinutes}m ago`;

    const formatted = new Intl.DateTimeFormat(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(checkedDate);
    checkedAtEl.textContent = `Last checked ${formatted} (${relative})`;
  }
}

const searchableRows = new Map(
  rows.map((row) => [row, normalizeSearchText(row.dataset.search)])
);

function matchesFilter(row) {
  if (activeFilter === "gov") return row.dataset.isGov === "true";
  if (activeFilter === "reachable") return row.dataset.state === "reachable";
  if (activeFilter === "unconfirmed") return row.dataset.state === "unconfirmed";
  if (activeFilter === "broken") return row.dataset.state === "broken";
  if (activeFilter === "http") return row.dataset.legacyHttp === "true";
  return true;
}

function filterLabel(filter) {
  const labels = {
    gov: "Official .gov.np",
    reachable: "Available",
    unconfirmed: "Unconfirmed",
    broken: "Broken",
    http: "Legacy HTTP"
  };
  return labels[filter] ?? "";
}

function updateUrl(mode = "replace") {
  const url = new URL(window.location.href);
  const query = searchInput?.value.trim() ?? "";

  if (query) url.searchParams.set("q", query);
  else url.searchParams.delete("q");

  if (activeFilter !== "all") url.searchParams.set("filter", activeFilter);
  else url.searchParams.delete("filter");

  window.history[`${mode}State`]({}, "", `${url.pathname}${url.search}`);
}

function applyFilters() {
  const query = searchInput?.value.trim() ?? "";
  const tokens = queryTokens(query);
  const isSearching = tokens.length > 0;
  let visibleCount = 0;

  for (const section of sections) {
    const sectionRows = [...section.querySelectorAll("[data-status-row]")];
    let sectionVisible = 0;

    for (const row of sectionRows) {
      const searchText = searchableRows.get(row) ?? "";
      const matchesSearch = !isSearching || tokens.every((token) => searchText.includes(token));
      const visible = matchesSearch && matchesFilter(row);
      row.hidden = !visible;
      if (visible) sectionVisible += 1;
    }

    section.hidden = sectionVisible === 0;
    visibleCount += sectionVisible;
  }

  for (const control of filterControls) {
    const isActive = control.dataset.statusFilter === activeFilter;
    control.classList.toggle("is-active", isActive);
    control.setAttribute("aria-pressed", String(isActive));
  }

  const isFiltered = isSearching || activeFilter !== "all";
  if (statusBar) statusBar.hidden = !isFiltered;
  if (emptyState) emptyState.hidden = visibleCount > 0;

  if (resultText && isFiltered) {
    const label = filterLabel(activeFilter);
    const word = visibleCount === 1 ? "listing" : "listings";
    if (query && label) resultText.textContent = `${visibleCount} ${word} for “${query}” in ${label}`;
    else if (query) resultText.textContent = `${visibleCount} ${word} for “${query}”`;
    else resultText.textContent = `${visibleCount} ${word} in ${label}`;
  }
}

filterControls.forEach((control) => {
  control.addEventListener("click", () => {
    const next = control.dataset.statusFilter;
    if (!validFilters.has(next)) return;
    // Clicking an already-active KPI card toggles back to All.
    activeFilter = next === activeFilter && control.classList.contains("status-kpi") ? "all" : next;
    applyFilters();
    updateUrl("push");
  });
});

searchInput?.addEventListener("input", () => {
  applyFilters();
  updateUrl("replace");
});

clearButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (searchInput) searchInput.value = "";
    activeFilter = "all";
    applyFilters();
    updateUrl("push");
    searchInput?.focus();
  });
});

document.addEventListener("keydown", (event) => {
  const target = event.target;
  const isTyping = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
  const slash = event.key === "/" && !isTyping && !event.metaKey && !event.ctrlKey && !event.altKey;
  const commandK = event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey) && !event.altKey;
  if (slash || commandK) {
    event.preventDefault();
    searchInput?.focus();
    searchInput?.select();
  }
  if (event.key === "Escape" && document.activeElement === searchInput && searchInput.value) {
    searchInput.value = "";
    applyFilters();
    updateUrl("replace");
  }
});

if (shortcut) {
  const isApple = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  shortcut.textContent = isApple ? "⌘K" : "Ctrl K";
}

function readUrlState() {
  const url = new URL(window.location.href);
  const filter = url.searchParams.get("filter") ?? "all";
  if (searchInput) searchInput.value = url.searchParams.get("q") ?? "";
  activeFilter = validFilters.has(filter) ? filter : "all";
  applyFilters();
}

window.addEventListener("popstate", readUrlState);
readUrlState();
