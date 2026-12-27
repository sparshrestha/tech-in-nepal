// Turns a "Propose a listing change" issue form into a README change.
//
//   node scripts/listing-from-issue.mjs preview
//   node scripts/listing-from-issue.mjs apply
//
// Both modes read the issue from GITHUB_EVENT_PATH and write the bot comment to
// $RUNNER_TEMP/listing-comment.md. "apply" also rewrites README.md and exits non-zero when the
// request cannot be applied. Issue text is untrusted: it is only ever parsed here,
// never interpolated into a shell command.
import { appendFile, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  descriptionErrors,
  issueTitle,
  nameErrors,
  normalizeUrl,
  parseIssueForm,
  urlErrors
} from "../site/assets/listing-rules.js";
import { parseCatalog, slugify, validateCatalog } from "./catalog.mjs";

export const COMMENT_MARKER = "<!-- listing-bot:preview -->";

const NAME_COLLATOR = new Intl.Collator("en", { sensitivity: "base", numeric: true });

function findByUrl(catalog, url) {
  let normalized;
  try {
    normalized = normalizeUrl(url);
  } catch {
    return undefined;
  }
  return catalog.items.find((item) => {
    try {
      return normalizeUrl(item.url) === normalized;
    } catch {
      return false;
    }
  });
}

function insertListing(lines, catalog, categoryName, name, line) {
  const category = catalog.categories.find((entry) => entry.name === categoryName);
  const before = category.items.find((item) => NAME_COLLATOR.compare(item.name, name) > 0);
  const index = before
    ? before.line - 1
    : (category.items.at(-1)?.line ?? category.line);
  lines.splice(index, 0, line);
}

/**
 * Applies the requested change to the README text.
 * Returns { errors, warnings, summary, removed, added, readme }.
 */
export function buildChange(fields, readme) {
  const errors = [];
  const warnings = [];
  const catalog = parseCatalog(readme);
  const changeType = fields.changeType;
  const isRemove = changeType === "Remove a listing";
  const isUpdate = changeType === "Update a listing";
  const isAdd = changeType === "Add a listing";

  if (!isAdd && !isUpdate && !isRemove) {
    return { errors: [`Unknown change type "${changeType}".`], warnings, readme };
  }

  const description = fields.description.replace(/\s+/g, " ").trim();
  let existing;

  if (isUpdate || isRemove) {
    errors.push(...urlErrors(fields.existingUrl, "Existing listing URL", { httpsOnly: false }));
    if (errors.length === 0) {
      existing = findByUrl(catalog, fields.existingUrl);
      if (!existing) errors.push(`No listing in README.md uses ${fields.existingUrl}.`);
    }
  }

  let line;
  if (!isRemove) {
    errors.push(...nameErrors(fields.name));
    errors.push(...urlErrors(fields.url, "Primary URL", { httpsOnly: true }));
    errors.push(...descriptionErrors(description));

    if (fields.category === "New category proposal") {
      errors.push("New categories need a maintainer. A maintainer will follow up on this issue.");
    } else if (!catalog.categories.some((entry) => entry.name === fields.category)) {
      errors.push(`Unknown category "${fields.category}".`);
    }

    line = `- [${fields.name}](${fields.url}) - ${description}`;

    if (isAdd && errors.length === 0) {
      const host = new URL(fields.url).hostname.replace(/^www\./, "");
      const sameHost = catalog.items.filter(
        (item) => URL.canParse(item.url) && new URL(item.url).hostname.replace(/^www\./, "") === host
      );
      for (const item of sameHost) {
        warnings.push(`${host} is already listed as "${item.name}" (${item.url}) in ${item.category}.`);
      }
    }
  }

  if (errors.length > 0) return { errors, warnings, readme };

  const lines = readme.split("\n");
  if (existing) lines.splice(existing.line - 1, 1);

  if (line) insertListing(lines, parseCatalog(lines.join("\n")), fields.category, fields.name, line);

  const nextReadme = lines.join("\n");
  const validation = validateCatalog(parseCatalog(nextReadme));
  if (validation.length > 0) {
    return { errors: validation.map((error) => `After this change: ${error}`), warnings, readme };
  }

  const verb = isAdd ? "Add" : isUpdate ? "Update" : "Remove";
  const subject = isRemove ? existing.name : fields.name;
  const category = isRemove ? existing.category : fields.category;
  return {
    errors,
    warnings,
    summary: `${verb} listing: ${subject}`,
    name: subject,
    category,
    categoryId: slugify(category),
    removed: existing ? readme.split("\n")[existing.line - 1] : undefined,
    added: line,
    readme: nextReadme
  };
}

function diffBlock(result) {
  const lines = [];
  if (result.removed) lines.push(`- ${result.removed}`);
  if (result.added) lines.push(`+ ${result.added}`);
  return ["```diff", ...lines, "```"].join("\n");
}

function bulletList(items) {
  return items.map((item) => `- ${item}`).join("\n");
}

export function previewComment(result) {
  const parts = [COMMENT_MARKER];
  if (result.errors.length > 0) {
    parts.push(
      "### Needs changes",
      "This request can't be added yet. Edit the issue to fix the following; this check runs again automatically.",
      bulletList(result.errors)
    );
  } else {
    parts.push(
      "### Ready for review",
      `**${result.summary}** in _${result.category}_.`,
      diffBlock(result),
      "A maintainer can comment `/approve` to apply this change."
    );
  }
  if (result.warnings.length > 0) parts.push("**Please check**", bulletList(result.warnings));
  return parts.join("\n\n") + "\n";
}

function listingUrl(siteUrl, result) {
  if (!siteUrl || !result.added || !result.name) return "";
  try {
    const url = new URL(siteUrl);
    if (result.categoryId) url.searchParams.set("category", result.categoryId);
    url.searchParams.set("q", result.name);
    return url.toString();
  } catch {
    return "";
  }
}

export function appliedComment(result, { siteUrl = "", repositoryUrl = "" } = {}) {
  const parts = [`Applied: **${result.summary}** in _${result.category}_.`, diffBlock(result)];
  if (result.added) {
    const shareUrl = listingUrl(siteUrl, result);
    const repoLink = repositoryUrl ? `[the repository](${repositoryUrl})` : "the repository";
    const actions = repositoryUrl
      ? `starring ${repoLink}, sharing your listing, or adding the [Listed on Tech in Nepal badge](${repositoryUrl}/blob/main/CONTRIBUTING.md#badge) to your site or README`
      : `starring ${repoLink} or sharing your listing`;
    parts.push(
      shareUrl
        ? `The site redeploys in a few minutes — once live, you can view and share it at [Tech in Nepal](${shareUrl}).`
        : "The site redeploys in a few minutes.",
      `Thank you for contributing! If you'd like to help more people discover Tech in Nepal, consider ${actions}.`
    );
  } else {
    parts.push("The site redeploys in a few minutes. Thank you!");
  }
  return parts.join("\n\n") + "\n";
}

// The GitHub form starts every title with "[Listing]: " whatever the change type.
const GENERATED_TITLE = /^(\[Listing\]|(Add|Update|Remove) listing:)/;

/** Title the issue should have, or null to keep it: a title someone wrote by hand stays. */
export function retitle(currentTitle, fields, result) {
  const title = result.summary ?? issueTitle(fields);
  if (!title || !GENERATED_TITLE.test(currentTitle) || currentTitle.startsWith(title)) return null;
  return title.replace(/[\r\n]+/g, " ");
}

async function setOutput(name, value) {
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
}

async function main() {
  const mode = process.argv[2];
  if (mode !== "preview" && mode !== "apply") {
    console.error("Usage: listing-from-issue.mjs preview|apply");
    process.exit(2);
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const readmePath = path.join(root, "README.md");
  const [eventSource, readme, configSource] = await Promise.all([
    readFile(process.env.GITHUB_EVENT_PATH, "utf8"),
    readFile(readmePath, "utf8"),
    readFile(path.join(root, "site.config.json"), "utf8")
  ]);
  const event = JSON.parse(eventSource);
  const config = JSON.parse(configSource);
  const fields = parseIssueForm(event.issue.body);
  const result = buildChange(fields, readme);
  const commentPath = path.join(process.env.RUNNER_TEMP ?? os.tmpdir(), "listing-comment.md");

  if (mode === "preview" || result.errors.length > 0) {
    await writeFile(commentPath, previewComment(result));
    const title = retitle(event.issue.title, fields, result);
    if (title) await setOutput("title", title);
    console.log(result.errors.length > 0 ? "Request needs changes." : "Request is ready.");
    if (mode === "apply" && result.errors.length > 0) process.exitCode = 1;
    return;
  }

  await writeFile(readmePath, result.readme);
  await writeFile(
    commentPath,
    appliedComment(result, { siteUrl: config.url, repositoryUrl: config.repositoryUrl })
  );
  await setOutput("summary", result.summary.replace(/[\r\n]/g, " "));
  console.log(result.summary);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
