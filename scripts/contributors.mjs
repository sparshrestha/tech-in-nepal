// Collects everyone to credit, for the site footer and the image in README.md:
// commit authors from the GitHub API, plus people named in Co-authored-by lines,
// which is how /approve credits whoever opened the listing request.
//
//   node scripts/contributors.mjs --output=contributors.json
//
// GITHUB_TOKEN is optional and only raises the API rate limit.
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { escapeHtml, monogram } from "./render-card.mjs";

const CO_AUTHOR = /^Co-authored-by:.*<(\d+)\+([a-z\d-]+)@users\.noreply\.github\.com>\s*$/gim;
const AVATAR_TYPES = new Set(["image/gif", "image/jpeg", "image/png", "image/webp"]);
const REQUEST_TIMEOUT = 15_000;

/** Merges API contributors with co-authors found in commit messages, most active first. */
export function mergeContributors(apiContributors, commitMessages) {
  const people = new Map();
  for (const { id, login, type, contributions } of apiContributors) {
    if (type === "User") people.set(id, { id, login, count: contributions });
  }
  for (const [, id, login] of commitMessages.matchAll(CO_AUTHOR)) {
    const person = people.get(Number(id)) ?? { id: Number(id), login, count: 0 };
    person.count += 1;
    people.set(person.id, person);
  }
  return [...people.values()]
    .sort((a, b) => b.count - a.count || a.login.localeCompare(b.login))
    .map(({ id, login }) => ({ id, login }));
}

export function avatarUrl({ id }, size) {
  return `https://avatars.githubusercontent.com/u/${id}?s=${size}&v=4`;
}

/** Draws one image of all avatars. GitHub only shows README images with no outside requests. */
export function renderContributorsSvg(contributors) {
  const size = 56;
  const gap = 10;
  const perRow = 12;
  const step = size + gap;
  const width = Math.min(contributors.length, perRow) * step - gap;
  const height = Math.ceil(contributors.length / perRow) * step - gap;

  const avatars = contributors.map(({ login, avatar }, index) => {
    const x = (index % perRow) * step;
    const y = Math.floor(index / perRow) * step;
    const picture = avatar
      ? `<image href="${escapeHtml(avatar)}" width="${size}" height="${size}" clip-path="url(#circle)" />`
      : `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#71717a" /><text x="${size / 2}" y="${
          size / 2
        }" fill="#ffffff" font-family="sans-serif" font-size="22" text-anchor="middle" dominant-baseline="central">${escapeHtml(
          monogram(login)
        )}</text>`;
    return `  <g transform="translate(${x} ${y})"><title>${escapeHtml(login)}</title>${picture}</g>`;
  });

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Contributors">
  <defs><clipPath id="circle"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" /></clipPath></defs>
${avatars.join("\n")}
</svg>
`;
}

async function fetchAvatar(contributor) {
  try {
    const response = await fetch(avatarUrl(contributor, 112), { signal: AbortSignal.timeout(REQUEST_TIMEOUT) });
    const type = response.headers.get("content-type")?.split(";")[0];
    if (!response.ok || !AVATAR_TYPES.has(type)) return null;
    return `data:${type};base64,${Buffer.from(await response.arrayBuffer()).toString("base64")}`;
  } catch {
    return null; // The image falls back to the person's initial.
  }
}

async function main() {
  const outputPath = process.argv.find((argument) => argument.startsWith("--output="))?.slice(9);
  if (!outputPath) {
    console.error("Usage: contributors.mjs --output=contributors.json");
    process.exit(2);
  }

  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const config = JSON.parse(await readFile(path.join(root, "site.config.json"), "utf8"));
  const repository = new URL(config.repositoryUrl).pathname;
  const { GITHUB_API_URL = "https://api.github.com", GITHUB_TOKEN } = process.env;

  const apiContributors = [];
  for (let page = 1; ; page += 1) {
    const response = await fetch(`${GITHUB_API_URL}/repos${repository}/contributors?per_page=100&page=${page}`, {
      headers: {
        Accept: "application/vnd.github+json",
        ...(GITHUB_TOKEN && { Authorization: `Bearer ${GITHUB_TOKEN}` })
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT)
    });
    if (!response.ok) throw new Error(`Could not list contributors: HTTP ${response.status}`);
    const batch = await response.json();
    apiContributors.push(...batch);
    if (batch.length < 100) break;
  }

  const { stdout: messages } = await promisify(execFile)("git", ["log", "--format=%B"], {
    cwd: root,
    maxBuffer: 64 * 1024 * 1024
  });
  const contributors = mergeContributors(apiContributors, messages);
  const avatars = await Promise.all(contributors.map(fetchAvatar));
  const output = contributors.map((contributor, index) => ({ ...contributor, avatar: avatars[index] }));

  await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`);
  console.log(`${output.length} contributors: ${output.map(({ login }) => login).join(", ")}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
