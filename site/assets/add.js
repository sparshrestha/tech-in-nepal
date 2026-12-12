import {
  cleanText,
  cleanUrl,
  DESCRIPTION_MAX,
  descriptionErrors,
  findSamePage,
  nameErrors,
  newListingIssueUrl,
  suggestName,
  urlErrors
} from "./listing-rules.js";

const DRAFT_KEY = "tech-in-nepal-listing-draft";
const FIELDS = ["url", "name", "category", "description"];

const form = document.querySelector("[data-add-form]");
const count = form.querySelector("[data-count]");
const clearButton = form.querySelector("[data-clear]");
const inputs = form.elements;
let listings = [];
let suggestedName = "";

function values() {
  return {
    url: cleanUrl(inputs.url.value),
    name: cleanText(inputs.name.value),
    category: inputs.category.value,
    description: cleanText(inputs.description.value)
  };
}

function errorFor(field, { url, name, category, description }) {
  if (field === "url") {
    const error = urlErrors(url, "Link", { httpsOnly: true })[0];
    if (error) return error;
    const existing = findSamePage(listings, url);
    return existing ? `Already listed as “${existing.name}” in ${existing.category}.` : "";
  }
  if (field === "name") return nameErrors(name)[0] ?? "";
  if (field === "category") return category ? "" : "Pick a category.";
  return descriptionErrors(description)[0] ?? "";
}

function showError(field, message) {
  form.querySelector(`[data-error="${field}"]`).textContent = message;
  if (field !== "category") inputs[field].setAttribute("aria-invalid", String(Boolean(message)));
}

function checkField(field) {
  const message = errorFor(field, values());
  showError(field, message);
  return !message;
}

function updateForm() {
  count.textContent = `${inputs.description.value.length}/${DESCRIPTION_MAX}`;
  clearButton.hidden = !FIELDS.some((field) => inputs[field].value);
}

// The draft survives signing up for GitHub, or coming back to fix something.
function saveDraft() {
  try {
    const draft = Object.fromEntries(FIELDS.map((field) => [field, inputs[field].value]));
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // The form still works when browser storage is unavailable.
  }
}

function restoreDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY)) ?? {};
    for (const field of FIELDS) {
      if (typeof draft[field] === "string" && !inputs[field].value) inputs[field].value = draft[field];
    }
  } catch {
    // Ignore a missing or unreadable draft.
  }
}

async function loadListings() {
  try {
    const response = await fetch(form.dataset.catalog);
    if (!response.ok) return;
    const catalog = await response.json();
    listings = catalog.categories.flatMap((category) =>
      category.items.map((item) => ({ ...item, category: category.name }))
    );
    if (inputs.url.value && document.activeElement !== inputs.url) checkField("url");
  } catch {
    // The bot checks for duplicates again after submission.
  }
}

form.addEventListener("input", (event) => {
  const field = event.target.name;
  // Clear a shown error as soon as it is fixed, but never nag while typing.
  if (form.querySelector(`[data-error="${field}"]`)?.textContent) checkField(field);
  updateForm();
  saveDraft();
});

inputs.url.addEventListener("change", () => {
  const { url } = values();
  if (!url) return;
  inputs.url.value = url;
  if (checkField("url") && (!inputs.name.value || inputs.name.value === suggestedName)) {
    suggestedName = suggestName(url);
    inputs.name.value = suggestedName;
    if (suggestedName) checkField("name");
  }
  updateForm();
  saveDraft();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const invalid = FIELDS.filter((field) => !checkField(field));
  if (invalid.length > 0) {
    const target = invalid[0] === "category" ? inputs.category[0] : inputs[invalid[0]];
    target.focus();
    return;
  }
  saveDraft();
  window.location.assign(newListingIssueUrl(form.dataset.repository, values()));
});

clearButton.addEventListener("click", () => {
  form.reset();
  suggestedName = "";
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing was stored.
  }
  FIELDS.forEach((field) => showError(field, ""));
  updateForm();
  inputs.url.focus();
});

restoreDraft();
updateForm();
void loadListings();
