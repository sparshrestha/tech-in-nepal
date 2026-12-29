import { readFile, writeFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseCatalog } from "./catalog.mjs";
import { brokenReason, buildLinkStatusPayload } from "./link-status.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readme = await readFile(path.join(root, "README.md"), "utf8");
const catalog = parseCatalog(readme);
const requestTimeout = 10_000;
const redirectLimit = 6;
const concurrency = 8;
const recheckDelay = 5_000;
const outputPath = process.argv.find((argument) => argument.startsWith("--output="))?.slice(9);

function describeError(error) {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause;

  if (cause instanceof Error && cause.message && cause.message !== error.message) {
    return `${error.message}: ${cause.message}`;
  }

  return error.message;
}

// The live site carries the previous check's results, so no separate storage is needed.
async function loadPreviousStatus() {
  const config = JSON.parse(await readFile(path.join(root, "site.config.json"), "utf8"));
  const url = `${config.url}${config.basePath}/link-status.json`;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(requestTimeout) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    return {
      failures: payload.failures ?? {},
      history: payload.history ?? {},
      historyDays: payload.historyDays ?? []
    };
  } catch (error) {
    console.log(`\nNo previous results from ${url} (${describeError(error)}). Counting starts today.`);
    return { failures: {}, history: {}, historyDays: [] };
  }
}

async function inspectLink(listing) {
  let currentUrl = new URL(listing.url);
  const chain = [];
  const startedAt = performance.now();

  try {
    for (let redirect = 0; redirect <= redirectLimit; redirect += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), requestTimeout);
      let response;

      try {
        response = await fetch(currentUrl, {
          redirect: "manual",
          signal: controller.signal,
          headers: {
            Accept: "text/html,application/xhtml+xml",
            "User-Agent": "tech-in-nepal-url-audit/1.0"
          }
        });
      } finally {
        clearTimeout(timeout);
      }

      chain.push({ status: response.status, url: currentUrl.toString() });
      const location = response.headers.get("location");
      await response.body?.cancel();

      if (response.status >= 300 && response.status < 400 && location) {
        currentUrl = new URL(location, currentUrl);
        continue;
      }

      return {
        listing,
        chain,
        status: response.status,
        ms: Math.round(performance.now() - startedAt),
        error: response.status >= 300 ? `HTTP ${response.status}` : undefined,
        reason: brokenReason({ status: response.status }),
        finalUrl: currentUrl.toString(),
        redirectsToHttps: listing.url.startsWith("http://") && currentUrl.protocol === "https:"
      };
    }

    return {
      listing,
      chain,
      status: chain.at(-1)?.status ?? null,
      ms: Math.round(performance.now() - startedAt),
      error: `exceeded ${redirectLimit} redirects`,
      finalUrl: currentUrl.toString(),
      redirectsToHttps: false
    };
  } catch (error) {
    return {
      listing,
      chain,
      status: chain.at(-1)?.status ?? null,
      ms: Math.round(performance.now() - startedAt),
      error: describeError(error),
      reason: brokenReason({ errorCode: error.cause?.code }),
      finalUrl: currentUrl.toString(),
      redirectsToHttps: false
    };
  }
}

async function inspectLinks(listings) {
  const results = new Array(listings.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < listings.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await inspectLink(listings[index]);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, listings.length) }, worker));
  return results;
}

console.log(`Link audit: checking ${catalog.items.length} listings.`);

const results = await inspectLinks(catalog.items);

// Check apparently broken links again, so one bad moment does not mark a site as broken.
const suspects = results.filter((result) => result.reason);
if (suspects.length > 0) {
  await delay(recheckDelay);
  for (const result of await inspectLinks(suspects.map(({ listing }) => listing))) {
    results[catalog.items.indexOf(result.listing)] = result;
  }
}

const redirects = results.filter((result) => result.redirectsToHttps);
const insecure = results.filter(
  (result) => result.listing.url.startsWith("http://") && !result.redirectsToHttps && !result.error
);
const broken = results.filter((result) => result.reason);
const unconfirmed = results.filter((result) => result.error && !result.reason);

console.log(`\nRedirects to HTTPS (${redirects.length}):`);
redirects.forEach(({ listing, finalUrl, chain }) => {
  const statuses = chain.map(({ status }) => status).join(" -> ");
  console.log(`- README.md:${listing.line} ${listing.name}: ${listing.url} -> ${finalUrl} (${statuses})`);
});

console.log(`\nRemains on HTTP (${insecure.length}):`);
insecure.forEach(({ listing, finalUrl, chain }) => {
  const status = chain.at(-1)?.status ?? "unknown status";
  console.log(`- README.md:${listing.line} ${listing.name}: ${finalUrl} (${status})`);
});

function reportFailures(title, failures) {
  console.log(`\n${title} (${failures.length}):`);
  failures.forEach(({ listing, error }) => {
    console.log(`- README.md:${listing.line} ${listing.name}: ${listing.url} (${error})`);
  });
}

reportFailures("Broken, marked on the site", broken);
reportFailures("Could not check, not marked", unconfirmed);

if (outputPath) {
  const status = buildLinkStatusPayload(
    results.map(({ listing, status: httpStatus, ms, reason, error, redirectsToHttps }) => ({
      url: listing.url,
      status: httpStatus,
      ms,
      reason,
      error,
      redirectsToHttps
    })),
    await loadPreviousStatus(),
    new Date()
  );

  await writeFile(outputPath, `${JSON.stringify(status, null, 2)}\n`);
}
