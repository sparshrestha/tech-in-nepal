// 3-tier client-side search & local quick-finder helpers for Tech in Nepal.
// Shared between the browser (site/assets/main.js) and Node tests. Keep free of DOM APIs.

export const QUICK_SEARCHES = [
  { label: "digital wallet", query: "wallet" },
  { label: "government (.gov.np)", query: "government" },
  { label: "passport", query: "passport" },
  { label: "ISP / fiber", query: "isp" },
  { label: "AI & data", query: "ai" },
  { label: "cybersecurity", query: "cybersecurity" },
  { label: "open source", query: "open source" },
  { label: "Pokhara", query: "pokhara" },
  { label: "jobs", query: "jobs" },
  { label: "food & grocery", query: "food" }
];

export const ASK_STARTERS = [
  "Which digital wallets work in Nepal?",
  "Passport, PAN & government portals",
  "Internet service providers (ISPs)",
  "Open source projects from Nepal",
  "Tech jobs, courses & blogs",
  "How do I add a listing?"
];

/**
 * Curated everyday-need intents (English, Roman Nepali & Devanagari).
 * Used as Tier 2 when exact token matching returns 0 hits, and for the local Ask helper.
 */
export const INTENT_ALIASES = [
  {
    id: "payments",
    label: "Digital wallets & payments",
    triggers: [
      "wallet", "wallets", "payment", "payments", "pay", "qr", "fintech",
      "paisa", "bhuktani", "भुक्तानी", "पैसा", "वालेट", "remittance", "money", "banking"
    ],
    terms: ["wallet", "payment", "fonepay", "esewa", "khalti", "ime pay", "f1soft", "fintech"],
    summary: "Digital wallets, QR networks and payment platforms operating in Nepal.",
    followUps: ["Passport, PAN & government portals", "Ecommerce & shopping"]
  },
  {
    id: "passport-visa",
    label: "Passport, visa & foreign employment",
    triggers: [
      "passport", "epassport", "e-passport", "rahadani", "राहदानी",
      "visa", "immigration", "bidesh", "विदेश", "abroad", "shram", "श्रम",
      "labour", "labor", "feims", "foreign employment"
    ],
    terms: ["passport", "immigration", "visa", "foreign employment", "dofe", "labour"],
    summary: "Official portals for Nepali e-passports, visas and foreign employment permits.",
    followUps: ["National ID & Nagarik App", "Tax, PAN & company registration"]
  },
  {
    id: "transport",
    label: "Driving licence, bus tickets & rides",
    triggers: [
      "driving", "license", "licence", "लाइसेन्स", "yatayat", "यातायात",
      "dotm", "trial", "bus", "ticket", "ticketing", "ride", "taxi", "cab", "travel"
    ],
    terms: ["driving licence", "shuvmarg", "tootle", "bus", "ride"],
    summary: "Driving licence portals, intercity bus ticketing and local ride-sharing apps.",
    followUps: ["Passport, visa & foreign employment", "Digital wallets & payments"]
  },
  {
    id: "government",
    label: "Government services & official portals",
    triggers: [
      "gov", "government", "sarkari", "सरकारी", "nagarik", "नागरिक",
      "citizenship", "nagarikta", "नागरिकता", "nid", "national id", "parichayapatra",
      "loksewa", "लोकसेवा", "psc", "ssf", "social security", "complaint", "gunaso", "गुनासो",
      "neb", "grade 12", "exam", "ministry", "sdoc", "gov np"
    ],
    terms: ["government services", "gov.np", "nagarik", "national id", "public service", "hello sarkar", "social security", "examinations", "sdoc"],
    summary: "Official Nepal government websites and online public services — verify that addresses end in .gov.np.",
    followUps: ["Tax, PAN & company registration", "Passport, visa & foreign employment"]
  },
  {
    id: "tax-company",
    label: "Tax, PAN, VAT & company registration",
    triggers: [
      "tax", "pan", "vat", "kar", "कर", "ird", "inland revenue",
      "company register", "company registration", "darta", "दर्ता", "ocr", "business register"
    ],
    terms: ["taxpayer", "pan", "vat", "company registrar", "ocr"],
    summary: "Official portals for PAN/VAT tax filing (IRD) and company registration (OCR).",
    followUps: ["Open source projects from Nepal", "Government services & official portals"]
  },
  {
    id: "isp",
    label: "Internet service providers (ISPs)",
    triggers: [
      "isp", "internet", "wifi", "wi-fi", "fiber", "fibre", "broadband",
      "net", "इन्टरनेट", "वाइफाइ", "telecom"
    ],
    terms: ["isp internet service providers", "worldlink", "vianet", "subisu", "ntc", "cg net", "classic tech", "websurfer", "pokhara internet"],
    summary: "Major fiber and broadband internet providers serving homes and businesses in Nepal.",
    followUps: ["Digital wallets & payments", "Tech news & reviews"]
  },
  {
    id: "shopping-food",
    label: "Food, grocery & online marketplaces",
    triggers: [
      "food", "khana", "खाना", "grocery", "kirana", "किराना", "shopping",
      "ecommerce", "e-commerce", "marketplace", "bazar", "bazaar", "kinmel",
      "gift", "cake", "property", "real estate", "house", "ghar", "घर", "delivery", "logistics", "courier"
    ],
    terms: ["foodmandu", "merokirana", "ecommerce", "daraz", "hamrobazar", "basobaas", "sastodeal", "ug bazaar", "gaaubesi", "pasal", "thulo", "yarsa bazar", "kinumna"],
    summary: "Food delivery, online groceries, property and e-commerce marketplaces across Nepal.",
    followUps: ["Digital wallets & payments", "Driving licence, bus tickets & rides"]
  },
  {
    id: "jobs-learning",
    label: "Jobs, courses & learning",
    triggers: [
      "job", "jobs", "jagir", "जागिर", "career", "vacancy", "vacancies", "hiring",
      "learn", "learning", "coding", "programming", "course", "courses", "academy",
      "bootcamp", "padhai", "पढाइ", "book", "books", "kitab", "किताब", "tutorial", "qa", "testing", "istqb"
    ],
    terms: ["merojob", "public service", "education", "programiz", "saarathi", "mentors", "booksmandala", "nstqb"],
    summary: "Job portals, Lok Sewa vacancies, coding tutorials, tech academies and online bookstores.",
    followUps: ["Tech blogs & communities", "Software companies"]
  },
  {
    id: "security",
    label: "Cybersecurity & infosec",
    triggers: [
      "cyber", "cybersecurity", "security", "infosec", "hacking", "bug bounty", "soc", "pentest", "vulnerability"
    ],
    terms: ["cybersecurity", "security", "bugv", "vairav", "cryptogen", "cynical", "saycure", "eminence"],
    summary: "Nepal-based cybersecurity firms, SOC teams and crowdsourced security platforms.",
    followUps: ["Software companies", "Open source projects from Nepal"]
  },
  {
    id: "games",
    label: "Games & game studios",
    triggers: ["game", "games", "gaming", "khel", "खेल", "ludo", "callbreak", "baghchal"],
    terms: ["games studios", "baghchal", "ludo", "callbreak", "bhoos", "yarsa games", "teslatech", "sroth"],
    summary: "Nepali game studios and mobile games including Baghchal, Ludo and Callbreak.",
    followUps: ["Software companies", "Mobile apps"]
  },
  {
    id: "open-source",
    label: "Open source & developer blogs",
    triggers: [
      "open source", "opensource", "foss", "github", "erp", "compliance",
      "blog", "blogs", "dev", "developer", "engineering", "community", "communities"
    ],
    terms: ["open source", "tech blogs", "developer", "github", "erp", "compliance"],
    summary: "Open-source projects built for Nepal alongside independent engineering blogs and developer communities.",
    followUps: ["Jobs, courses & learning", "How do I add a listing?"]
  },
  {
    id: "news-media",
    label: "Tech news, gadgets & YouTube",
    triggers: [
      "news", "samachar", "समाचार", "gadget", "gadgets", "smartphone", "laptop",
      "review", "reviews", "youtube", "video", "videos", "podcast", "car", "cars", "media"
    ],
    terms: ["tech news", "news apps", "youtube", "gadgetbyte", "techlekh", "techpana", "eparewa"],
    summary: "Nepali tech publications, gadget reviewers, podcasts and video creators.",
    followUps: ["Internet service providers (ISPs)", "Open source & developer blogs"]
  },
  {
    id: "utilities",
    label: "Nepali calendar & mobile utilities",
    triggers: [
      "calendar", "patro", "पात्रो", "date", "miti", "मिति", "forex", "radio",
      "recharge", "ntc", "ncell", "sim", "sms"
    ],
    terms: ["hamropatro", "nepali patro", "recharge card", "sparrow sms"],
    summary: "Everyday Nepali mobile utilities for Bikram Sambat dates, forex rates, radio and telecom tools.",
    followUps: ["Digital wallets & payments", "Internet service providers (ISPs)"]
  },
  {
    id: "software-ai-cloud",
    label: "Software, AI & cloud companies",
    triggers: [
      "ai", "ml", "artificial intelligence", "data", "analytics", "cloud",
      "hosting", "vps", "domain", "software", "agency", "startup", "startups", "outsource", "it company"
    ],
    terms: ["software companies", "ai", "cloud", "hosting", "analytics", "data", "rovixcloud", "fusemachines", "leapfrog", "cloudfactory", "deerwalk", "yarsa"],
    summary: "Product companies, AI & data engineering teams, cloud consultancies and local hosting providers.",
    followUps: ["Cybersecurity & infosec", "Open source & developer blogs"]
  }
];

/**
 * Normalizes text for accent-insensitive, punctuation-free search while keeping Devanagari intact.
 */
export function normalizeSearchText(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

export function queryTokens(value) {
  const normalized = normalizeSearchText(value);
  return normalized ? normalized.split(/\s+/) : [];
}

/**
 * Light Roman-Nepali & Latin phonetic folding (e.g. eseva -> esewa, phonepay -> fonepay, vikas -> bikas).
 */
export function phoneticFold(token) {
  return String(token ?? "")
    .toLowerCase()
    .replace(/ph/g, "f")
    .replace(/sh/g, "s")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/[vw]/g, "b")
    .replace(/z/g, "s")
    .replace(/(.)\1+/g, "$1");
}

/**
 * Bounded Levenshtein edit distance. Returns maxDist + 1 early when strings exceed the threshold.
 */
export function editDistance(a, b, maxDist = 2) {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  let prev = new Array(lenB + 1);
  let curr = new Array(lenB + 1);
  for (let j = 0; j <= lenB; j += 1) prev[j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const charA = a[i - 1];
    for (let j = 1; j <= lenB; j += 1) {
      const cost = charA === b[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    [prev, curr] = [curr, prev];
  }

  return prev[lenB];
}

export function isOfficialGovDomain(urlOrDomain) {
  if (!urlOrDomain) return false;
  try {
    const raw = String(urlOrDomain).trim();
    const host = /^[a-z][a-z\d+.-]*:\/\//i.test(raw)
      ? new URL(raw).hostname.toLowerCase()
      : raw.toLowerCase().replace(/^www\./, "").split("/")[0];
    return host === "gov.np" || host.endsWith(".gov.np");
  } catch {
    return false;
  }
}

export function findMatchingIntents(rawQuery) {
  const normalized = normalizeSearchText(rawQuery);
  if (!normalized) return [];
  const tokens = normalized.split(/\s+/);

  return INTENT_ALIASES.filter((intent) =>
    intent.triggers.some((trigger) => {
      const normTrigger = normalizeSearchText(trigger);
      if (!normTrigger) return false;
      if (normalized === normTrigger) return true;
      if (normTrigger.includes(" ") && normalized.includes(normTrigger)) return true;
      return tokens.some(
        (token) =>
          token === normTrigger ||
          (token.length >= 4 && normTrigger.length >= 4 && normTrigger.startsWith(token))
      );
    })
  );
}

function fuzzyTokenMatchesWords(token, words) {
  if (token.length < 3) return false;
  const maxDist = token.length >= 6 ? 2 : 1;
  const foldedToken = phoneticFold(token);

  for (const word of words) {
    if (word.includes(token)) return true;
    const foldedWord = phoneticFold(word);
    if (foldedToken.length >= 3 && foldedWord.includes(foldedToken)) return true;
    if (word.length >= 3 && editDistance(token, word, maxDist) <= maxDist) return true;
    if (foldedToken.length >= 3 && foldedWord.length >= 3 && editDistance(foldedToken, foldedWord, 1) <= 1) {
      return true;
    }
  }
  return false;
}

/**
 * 3-tier search across prepared items:
 *   each item: { id, searchText, words }
 * Returns { mode: "none" | "exact" | "intent" | "fuzzy", matchedIds: Set, intentLabels: string[], highlightTokens: string[] }
 */
export function matchListings(items, rawQuery) {
  const tokens = queryTokens(rawQuery);
  if (tokens.length === 0) {
    return {
      mode: "none",
      matchedIds: new Set(items.map((item) => item.id)),
      intentLabels: [],
      highlightTokens: []
    };
  }

  // Tier 1: exact accent-folded multi-word substring match
  const exactIds = new Set();
  for (const item of items) {
    if (tokens.every((token) => item.searchText.includes(token))) {
      exactIds.add(item.id);
    }
  }
  if (exactIds.size > 0) {
    return {
      mode: "exact",
      matchedIds: exactIds,
      intentLabels: [],
      highlightTokens: tokens
    };
  }

  // Tier 2: curated everyday-need & Nepali/Roman-Nepali intent match
  const intents = findMatchingIntents(rawQuery);
  if (intents.length > 0) {
    const terms = [...new Set(intents.flatMap((intent) => intent.terms.map(normalizeSearchText)))].filter(Boolean);
    const intentIds = new Set();
    for (const item of items) {
      if (terms.some((term) => item.searchText.includes(term))) {
        intentIds.add(item.id);
      }
    }
    if (intentIds.size > 0) {
      return {
        mode: "intent",
        matchedIds: intentIds,
        intentLabels: intents.map((intent) => intent.label),
        highlightTokens: [...new Set([...tokens, ...terms.flatMap((term) => term.split(/\s+/))])]
      };
    }
  }

  // Tier 3: phonetic & edit-distance fuzzy fallback
  const meaningfulTokens = tokens.filter((token) => token.length >= 3);
  if (meaningfulTokens.length > 0) {
    const fuzzyIds = new Set();
    for (const item of items) {
      if (meaningfulTokens.every((token) => fuzzyTokenMatchesWords(token, item.words))) {
        fuzzyIds.add(item.id);
      }
    }
    if (fuzzyIds.size > 0) {
      return {
        mode: "fuzzy",
        matchedIds: fuzzyIds,
        intentLabels: [],
        highlightTokens: tokens
      };
    }
  }

  return {
    mode: "exact",
    matchedIds: new Set(),
    intentLabels: [],
    highlightTokens: tokens
  };
}

const FAQ_INTENTS = [
  {
    triggers: ["add", "submit", "list my", "include", "contribute", "new listing", "thapne", "थप्ने"],
    title: "How to add a listing",
    answer:
      "Adding a listing is free and takes about a minute. Open the short submission form (/add/), enter the link, name, category and a one-line description, then submit with your GitHub account. Once a maintainer approves it, it goes live within minutes.",
    actionLabel: "Open submission form",
    actionHref: "add/"
  },
  {
    triggers: ["cost", "free", "price", "fee", "paid", "charge", "paisa lagcha"],
    title: "Is Tech in Nepal free?",
    answer:
      "Yes — Tech in Nepal is completely free and open source. Listings are curated by the community and are never paid placements or endorsements."
  },
  {
    triggers: ["fix", "wrong", "update", "remove", "delete", "edit", "correction", "out of date", "broken"],
    title: "Updating or fixing a listing",
    answer:
      "Open any listing's info button to jump straight to a prefilled GitHub correction request, or open a listing request on GitHub explaining what changed. Broken links are also checked automatically every day."
  },
  {
    triggers: ["license", "reuse", "api", "json", "data", "cc by", "mit", "copyright"],
    title: "Reusing the directory data & code",
    answer:
      "Listings and catalog.json are licensed under CC BY 4.0 (credit Tech in Nepal and its contributors), and the site source code is MIT licensed. You can also download the full structured catalog at /catalog.json."
  }
];

/**
 * Local privacy-first Q&A resolver for the Ask drawer.
 */
export function answerLocalQuestion(items, rawQuestion) {
  const normalized = normalizeSearchText(rawQuestion);
  if (!normalized) {
    return {
      title: "Ask about Nepal's tech ecosystem",
      summary: "Type a topic in English, Roman Nepali or Devanagari — everything runs locally in your browser.",
      matches: [],
      followUps: ASK_STARTERS.slice(0, 4)
    };
  }

  const faqHit = FAQ_INTENTS.find((entry) =>
    entry.triggers.some((trigger) => normalized.includes(normalizeSearchText(trigger)))
  );

  const intents = findMatchingIntents(rawQuestion);
  const result = matchListings(items, rawQuestion);
  let matchedItems = items.filter((item) => result.matchedIds.has(item.id));

  // If direct search matched nothing (e.g. a long sentence like "Which digital wallets work in Nepal?"),
  // fall back to intent terms directly.
  if (matchedItems.length === 0 && intents.length > 0) {
    const terms = [...new Set(intents.flatMap((intent) => intent.terms.map(normalizeSearchText)))].filter(Boolean);
    matchedItems = items.filter((item) => terms.some((term) => item.searchText.includes(term)));
  }

  // Rank official .gov.np and name matches higher for concise display.
  const qTokens = queryTokens(rawQuestion);
  const ranked = [...matchedItems].sort((a, b) => {
    const aNameHit = qTokens.some((t) => a.nameNormalized.includes(t)) ? 2 : 0;
    const bNameHit = qTokens.some((t) => b.nameNormalized.includes(t)) ? 2 : 0;
    const aGov = a.isGov ? 1 : 0;
    const bGov = b.isGov ? 1 : 0;
    return bNameHit + bGov - (aNameHit + aGov);
  });

  if (faqHit && ranked.length === 0) {
    return {
      title: faqHit.title,
      summary: faqHit.answer,
      actionLabel: faqHit.actionLabel,
      actionHref: faqHit.actionHref,
      matches: [],
      followUps: ["Digital wallets & payments", "Open source projects from Nepal"]
    };
  }

  if (ranked.length > 0) {
    const primaryIntent = intents[0];
    const summary = faqHit
      ? faqHit.answer
      : primaryIntent
        ? `${primaryIntent.summary} Found ${ranked.length} matching ${ranked.length === 1 ? "listing" : "listings"}.`
        : result.mode === "fuzzy"
          ? `Showing ${ranked.length} closest ${ranked.length === 1 ? "match" : "matches"} for “${rawQuestion.trim()}”.`
          : `Found ${ranked.length} matching ${ranked.length === 1 ? "listing" : "listings"} in the directory.`;

    return {
      title: primaryIntent?.label ?? `Matches for “${rawQuestion.trim()}”`,
      summary,
      totalMatches: ranked.length,
      searchQuery: primaryIntent ? primaryIntent.triggers[0] : rawQuestion.trim(),
      matches: ranked.slice(0, 6),
      followUps: primaryIntent?.followUps ?? ASK_STARTERS.slice(0, 3)
    };
  }

  return {
    title: "No direct matches found",
    summary: `We couldn't find “${rawQuestion.trim()}” in the directory yet. Try a broader term like wallet, ISP, passport, or cybersecurity — or suggest adding it.`,
    actionLabel: "Suggest a listing",
    actionHref: "add/",
    matches: [],
    followUps: ASK_STARTERS.slice(0, 4)
  };
}
