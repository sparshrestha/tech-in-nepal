import test from "node:test";
import assert from "node:assert/strict";
import {
  answerLocalQuestion,
  editDistance,
  isOfficialGovDomain,
  matchListings,
  normalizeSearchText,
  phoneticFold
} from "../site/assets/search-helpers.js";

function prepare(rawItems) {
  return rawItems.map((item) => {
    const searchText = normalizeSearchText(
      [item.name, item.description, item.category, item.domain].join(" ")
    );
    return {
      ...item,
      searchText,
      words: searchText.split(/\s+/).filter(Boolean),
      nameNormalized: normalizeSearchText(item.name),
      isGov: isOfficialGovDomain(item.url)
    };
  });
}

const sampleItems = prepare([
  {
    id: "mobile-apps--esewa",
    name: "eSewa",
    url: "https://play.google.com/store/apps/details?id=com.f1soft.esewa",
    domain: "Google Play",
    category: "Mobile Apps",
    description: "eSewa - Mobile Wallet (Nepal)"
  },
  {
    id: "online-services--fonepay",
    name: "Fonepay",
    url: "https://www.fonepay.com/",
    domain: "fonepay.com",
    category: "Online Services",
    description: "Nepal's first mobile payment network licensed by the central bank."
  },
  {
    id: "government-services--nepal-passport",
    name: "Nepal Passport",
    url: "https://nepalpassport.gov.np/",
    domain: "nepalpassport.gov.np",
    category: "Government Services",
    description: "Apply for an e-passport and find requirements."
  },
  {
    id: "isp--worldlink",
    name: "Worldlink",
    url: "https://worldlink.com.np/",
    domain: "worldlink.com.np",
    category: "ISP Internet Service Providers",
    description: "Worldlink"
  },
  {
    id: "software--leapfrog",
    name: "Leapfrog Technology",
    url: "https://www.lftechnology.com/",
    domain: "lftechnology.com",
    category: "Software Companies",
    description: "We build world-class software for you"
  }
]);

test("detects official .gov.np domains accurately", () => {
  assert.equal(isOfficialGovDomain("https://nepalpassport.gov.np/"), true);
  assert.equal(isOfficialGovDomain("https://enrollment.donidcr.gov.np/PreEnrollment/"), true);
  assert.equal(isOfficialGovDomain("https://gov.np/"), true);
  assert.equal(isOfficialGovDomain("https://fake-gov.np.example.com/"), false);
  assert.equal(isOfficialGovDomain("https://notgov.np/"), false);
  assert.equal(isOfficialGovDomain("https://esewa.com.np/"), false);
});

test("tier 1 performs exact multi-word accent-insensitive matching", () => {
  const result = matchListings(sampleItems, "leapfrog software");
  assert.equal(result.mode, "exact");
  assert.deepEqual([...result.matchedIds], ["software--leapfrog"]);
});

test("tier 2 resolves Roman Nepali and Devanagari everyday intents", () => {
  const nepaliPassport = matchListings(sampleItems, "राहदानी");
  assert.equal(nepaliPassport.mode, "intent");
  assert.ok(nepaliPassport.matchedIds.has("government-services--nepal-passport"));

  const romanWallet = matchListings(sampleItems, "paisa");
  assert.equal(romanWallet.mode, "intent");
  assert.ok(romanWallet.matchedIds.has("mobile-apps--esewa"));
  assert.ok(romanWallet.matchedIds.has("online-services--fonepay"));

  const wifi = matchListings(sampleItems, "wifi");
  assert.equal(wifi.mode, "intent");
  assert.ok(wifi.matchedIds.has("isp--worldlink"));
});

test("tier 3 handles typos and Roman Nepali phonetic spelling", () => {
  assert.equal(editDistance("eswa", "esewa", 2), 1);
  assert.equal(phoneticFold("phonepay"), phoneticFold("fonepay"));

  const typo = matchListings(sampleItems, "lepfrog");
  assert.equal(typo.mode, "fuzzy");
  assert.ok(typo.matchedIds.has("software--leapfrog"));

  const phonetic = matchListings(sampleItems, "phonepay");
  assert.equal(phonetic.mode, "fuzzy");
  assert.ok(phonetic.matchedIds.has("online-services--fonepay"));

  const eseva = matchListings(sampleItems, "eseva");
  assert.equal(eseva.mode, "fuzzy");
  assert.ok(eseva.matchedIds.has("mobile-apps--esewa"));
});

test("local Ask helper answers natural questions and FAQ queries", () => {
  const walletAnswer = answerLocalQuestion(sampleItems, "Which digital wallets work in Nepal?");
  assert.ok(walletAnswer.matches.some((item) => item.id === "mobile-apps--esewa"));
  assert.ok(walletAnswer.matches.some((item) => item.id === "online-services--fonepay"));

  const addAnswer = answerLocalQuestion(sampleItems, "How do I add a listing?");
  assert.equal(addAnswer.actionHref, "add/");
  assert.match(addAnswer.summary, /free/i);
});
