(() => {
  const root = document.documentElement;
  const themeToggles = [...document.querySelectorAll("[data-theme-toggle]")];
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const githubLinks = [...document.querySelectorAll("[data-github-repository]")];
  const backToTop = document.querySelector("[data-back-to-top]");
  const searchInput = document.querySelector("[data-search-input]");
  const searchStatus = document.querySelector("[data-search-status]");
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
  let selectedCategory = "";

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

  function normalizeSearchText(value) {
    return String(value)
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
      .trim();
  }

  const searchableCards = new Map(
    cards.map((card) => [card, normalizeSearchText(card.dataset.search)])
  );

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
      for (let at = folded.indexOf(token); at !== -1; at = folded.indexOf(token, at + token.length)) {
        ranges.push([positions[at][0], positions[at + token.length - 1][1]]);
      }
    }
    ranges.sort((a, b) => a[0] - b[0]);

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

  function queryTokens(value) {
    const normalized = normalizeSearchText(value);
    return normalized ? normalized.split(/\s+/) : [];
  }

  function selectedCategoryName() {
    if (!selectedCategory) return "";

    return categoryFilters.find(
      (filter) => filter.dataset.categoryFilter === selectedCategory
    )?.dataset.categoryName;
  }

  function updateUrl(mode = "replace") {
    const url = new URL(window.location.href);
    const query = searchInput.value.trim();

    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");

    if (selectedCategory) url.searchParams.set("category", selectedCategory);
    else url.searchParams.delete("category");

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

  // On phones the chips scroll sideways, so bring the selected one into view.
  function showActiveChip() {
    const chip = categoryRow?.querySelector(".is-active");
    if (!chip) return;
    const offset = chip.getBoundingClientRect().left - categoryRow.getBoundingClientRect().left;
    categoryRow.scrollLeft += offset - (categoryRow.clientWidth - chip.offsetWidth) / 2;
  }

  function updateCatalog() {
    const query = searchInput.value.trim();
    const tokens = queryTokens(query);
    const isSearching = tokens.length > 0;
    const categoryMatchCounts = new Map();
    let resultCount = 0;

    for (const section of sections) {
      const sectionCards = [...section.querySelectorAll("[data-card]")];
      const matchesCategory = !selectedCategory || section.id === selectedCategory;
      let categoryMatchCount = 0;
      let sectionResultCount = 0;

      for (const card of sectionCards) {
        const searchText = searchableCards.get(card);
        const matchesSearch = !isSearching || tokens.every((token) => searchText.includes(token));
        const matches = matchesCategory && matchesSearch;

        card.classList.toggle("is-searching", isSearching);
        card.hidden = !matches;
        for (const element of card.querySelectorAll("[data-highlight]")) {
          highlight(element, matches ? tokens : []);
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
        const total = category ? matchCount : [...categoryMatchCounts.values()].reduce((sum, value) => sum + value, 0);
        count.textContent = isSearching ? String(total) : count.dataset.filterCount;
        filter.classList.toggle("is-empty", isSearching && total === 0);
      }

      filter.classList.toggle("is-active", active);
      filter.classList.toggle("has-matches", hasMatches);
      if (active) filter.setAttribute("aria-current", "true");
      else filter.removeAttribute("aria-current");

      if (hasMatches) {
        const listingLabel = matchCount === 1 ? "listing" : "listings";
        filter.setAttribute(
          "aria-label",
          `${filter.dataset.categoryName}, ${matchCount} matching ${listingLabel}`
        );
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
    clearFilters.hidden = !query && !selectedCategory;
    const isFiltering = isSearching || Boolean(selectedCategory);
    if (overview) overview.hidden = isFiltering;
    if (categoryBar) categoryBar.hidden = !isFiltering;
    showActiveChip();
    root.classList.toggle("has-search-query", isSearching);

    if (query && categoryName) {
      searchStatus.textContent = `${resultCount} ${resultLabel} for “${query}” in ${categoryName}`;
    } else if (query) {
      searchStatus.textContent = `${resultCount} ${resultLabel} for “${query}”`;
    } else if (categoryName) {
      searchStatus.textContent = `${resultCount} ${listingLabel} in ${categoryName}`;
    } else {
      searchStatus.textContent = `Showing all ${cards.length} listings`;
    }
  }

  function readUrlState() {
    const url = new URL(window.location.href);
    const category = url.searchParams.get("category") ?? "";

    searchInput.value = url.searchParams.get("q") ?? "";
    selectedCategory = validCategories.has(category) ? category : "";
    updateCatalog();
  }

  function clearAllFilters(mode = "push") {
    searchInput.value = "";
    selectedCategory = "";
    updateCatalog();
    updateUrl(mode);
    searchInput.focus();
  }

  searchInput?.addEventListener("input", () => {
    updateCatalog();
    updateUrl("replace");
  });

  // After a category change, bring the results to the top when they are out of view.
  function revealResults() {
    if (!directory || !toolbar) return;
    const target = categoryBar?.offsetHeight ? categoryBar : directory;
    const top = target.getBoundingClientRect().top;
    if (top < toolbar.getBoundingClientRect().bottom || top > window.innerHeight * 0.6) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    }
  }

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

        // Keep it visible when the list itself is taller than the screen.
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
    // A late web font can change where lines wrap without resizing the text box.
    document.fonts?.ready.then(() => descriptions.forEach(updateMoreButton));
  }

  document.querySelectorAll("[data-more]").forEach((button) => {
    button.addEventListener("click", () => {
      const expanded = button.closest("[data-card]").classList.toggle("is-full");
      button.setAttribute("aria-expanded", String(expanded));
      button.querySelector("span").textContent = expanded ? "Less" : "More";
    });
  });

  clearSearch?.addEventListener("click", () => {
    clearAllFilters();
  });

  clearFilters?.addEventListener("click", () => clearAllFilters());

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

    if (event.key === "Escape" && navMenu?.open) {
      navMenu.open = false;
      navMenu.querySelector("summary")?.focus();
    }

    if (event.key === "Escape" && document.activeElement === searchInput && searchInput.value) {
      searchInput.value = "";
      updateCatalog();
      updateUrl("replace");
    }
  });

  if (searchInput) window.addEventListener("popstate", readUrlState);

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

  if (searchInput) readUrlState();
})();
