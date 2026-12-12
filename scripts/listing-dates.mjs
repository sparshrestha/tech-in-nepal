import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { normalizeUrl } from "../site/assets/listing-rules.js";

const run = promisify(execFile);
const COMMIT_MARKER = "\u0000commit ";
const ADDED_LISTING = /^\+- \[([^\]]+)\]\(([^)]+)\)/;

function urlKey(value) {
  try {
    return normalizeUrl(value);
  } catch {
    return value;
  }
}

/**
 * Maps each listing URL to the date it first appeared in README.md, walking the
 * file's history oldest first. Changing a
 * description, or the URL under the same name, keeps the original date.
 */
export function parseFirstSeen(log) {
  const firstSeen = new Map();
  const firstSeenByName = new Map();
  let date = null;

  for (const line of log.split("\n")) {
    if (line.startsWith(COMMIT_MARKER)) {
      date = new Date(line.slice(COMMIT_MARKER.length).trim());
      continue;
    }
    const match = line.match(ADDED_LISTING);
    if (!match || !date) continue;

    const [, name, url] = match;
    if (!firstSeenByName.has(name)) firstSeenByName.set(name, date);
    if (!firstSeen.has(urlKey(url))) firstSeen.set(urlKey(url), firstSeenByName.get(name));
  }

  return firstSeen;
}

/**
 * Returns { addedOn(url) } from README.md's git history, or null when
 * history is unavailable or shallow (dates would all collapse onto one commit).
 */
export async function loadListingDates(cwd) {
  try {
    const { stdout: shallow } = await run("git", ["rev-parse", "--is-shallow-repository"], { cwd });
    if (shallow.trim() !== "false") return null;

    const { stdout } = await run(
      "git",
      ["log", "--reverse", "--no-renames", "--format=%x00commit %aI", "-p", "-U0", "--", "README.md"],
      { cwd, maxBuffer: 64 * 1024 * 1024 }
    );
    const firstSeen = parseFirstSeen(stdout);
    return { addedOn: (url) => firstSeen.get(urlKey(url)) ?? null };
  } catch {
    return null;
  }
}
