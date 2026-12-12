import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { normalizeUrl } from "../site/assets/listing-rules.js";

const run = promisify(execFile);
const COMMIT_MARKER = "\u0000commit ";
const ADDED_LISTING = /^\+- \[[^\]]+\]\(([^)]+)\)/;

function urlKey(value) {
  try {
    return normalizeUrl(value);
  } catch {
    return value;
  }
}

/**
 * Maps each listing URL to the date it first appeared in README.md, walking the
 * file's history oldest first. Edits to a description keep the original date.
 */
export function parseFirstSeen(log) {
  const firstSeen = new Map();
  let date = null;

  for (const line of log.split("\n")) {
    if (line.startsWith(COMMIT_MARKER)) {
      date = new Date(line.slice(COMMIT_MARKER.length).trim());
      continue;
    }
    const match = line.match(ADDED_LISTING);
    if (match && date && !firstSeen.has(urlKey(match[1]))) firstSeen.set(urlKey(match[1]), date);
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
