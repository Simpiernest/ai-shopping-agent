const AMOUNT = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\d.,]\d)`;
const CEDI_PREFIX = String.raw`(?:GH\s*[₵¢]|GH[SC]\b|₵)`;
const CEDI_SUFFIX = String.raw`(?:GHS\b|(?:Ghanaian\s+)?cedis?\b|pesewas?\b)`;
const GHANA_PRICE = new RegExp(`${CEDI_PREFIX}\\s*${AMOUNT}|${AMOUNT}\\s*${CEDI_SUFFIX}`, "gi");
const BUDGET_LANGUAGE = /\b(?:with(?:in)?\s+(?:a\s+)?budget\s+of|budget(?:\s+is|\s+of)?|no\s+more\s+than|up\s+to|less\s+than|at\s+most|under|around|about|for)\s*[:=]?\s*$/i;
const BARE_BUDGET = new RegExp(String.raw`\b(?:budget(?:\s+is|\s+of)?|under|up\s+to|at\s+most|no\s+more\s+than)\s*[:=]?\s*${AMOUNT}(?=\s*$|\s*[,;!?](?!\d))`, "i");
const OTHER_CURRENCY = new RegExp(String.raw`(?:US\$|\$|€|£|\b(?:USD|EUR|GBP|NGN)\s*)${AMOUNT}|${AMOUNT}\s+(?:USD|EUR|GBP|NGN|dollars?|pounds?|euros?|naira)\b`, "i");
const REGIONS = [
  "Greater Accra", "East Legon", "Airport Residential", "Cantonments", "North Legon",
  "Dansoman", "Adenta", "Spintex", "Madina", "Labone", "Achimota", "Sakumono",
  "Ashaley Botwe", "West Hills", "Kasoa", "Lapaz", "Dome", "Abeka", "Dzorwulu",
  "Osu", "Tema", "Accra", "Kumasi", "Takoradi", "Cape Coast", "Tamale", "Koforidua",
  "Ho", "Sunyani", "Wa", "Techiman", "Bolgatanga", "Ghana",
];
const IN_PROMPT = new RegExp(`\\b(?:in|near|around|within|at|across|to)\\s+(${REGIONS.join("|")})\\b`, "i");

export const shoppingAreaIn = (text: string) => text.match(IN_PROMPT)?.[1];

function amount(value: string) {
  return Number(value.replaceAll(",", ""));
}

export function parseShoppingRequest(text: string, area?: string) {
  const location = area?.trim() || shoppingAreaIn(text) || "Ghana";
  const withoutLocation = text.replace(IN_PROMPT, "");
  const price = [...withoutLocation.matchAll(GHANA_PRICE)].at(-1);
  const bare = withoutLocation.match(BARE_BUDGET);
  const foreign = withoutLocation.match(OTHER_CURRENCY);
  const match = price ?? bare ?? foreign;
  let item = withoutLocation;
  if (match?.index !== undefined) {
    const before = item.slice(0, match.index).replace(BUDGET_LANGUAGE, "");
    item = `${before} ${item.slice(match.index + match[0].length)}`;
  }
  const ghsBudget = price
    ? amount(price[1] ?? price[2]) / (/pesewas?/i.test(price[0]) ? 100 : 1)
    : bare && !foreign ? amount(bare[1]) : undefined;
  return {
    item: item
      .replace(/^\s*(?:(?:can you |please )?(?:find(?: me)?|look for|search for|show me)|i (?:want to buy|need|want|am looking for)|where (?:can|do) i (?:buy|get))\s+/i, "")
      .replace(/[,;.!?]+\s*$/, "")
      .replace(/\s+/g, " ")
      .trim(),
    location,
    budget: Number.isFinite(ghsBudget) && ghsBudget! > 0 ? ghsBudget : undefined,
    foreignBudget: !price && !!foreign,
  };
}

export type WebListing = { url: string; title: string; description: string; offerPrice?: number };
type ShoppingRequest = ReturnType<typeof parseShoppingRequest>;

export function sellerUrl(value: string) {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.port || !hostname.includes(".")
      || /^(?:\d+\.){3}\d+$/.test(hostname) || /\.(?:localhost|local|internal|test|invalid|onion)$/.test(hostname)
      || /(?:^|\.)(?:google\.[a-z.]+|bing\.com|duckduckgo\.com|brave\.com|wikipedia\.org|youtube\.com|reddit\.com|tiktok\.com|facebook\.com|instagram\.com|tripadvisor\.[a-z.]+)$/.test(hostname)) return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^utm_|^(?:fbclid|gclid|msclkid)$/.test(key)) url.searchParams.delete(key);
    }
    return url.href;
  } catch {
    return null;
  }
}

const STOP_WORDS = new Set("a an and any buy delivered delivery find for good i is me my of one or please some the to with want need looking get online cheap best near nearby something".split(" "));
const words = (value: string) => value.toLowerCase().replace(/['’]s\b/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];
const stem = (word: string) => word.length > 4 ? word.replace(/(?:ie)?s$/, "") : word;
const searchTerms = (item: string) => [...new Set(words(item).filter((word) => !STOP_WORDS.has(word)).map(stem))];

function priceIn(text: string) {
  // A range, a crossed-out price, or several different prices needs manual confirmation.
  if (/\b(?:from|between|starting at)\s+(?:GH\s*[₵¢]|GH[SC]\b|₵)\s*\d/i.test(text)
    || /(?:GH\s*[₵¢]|GH[SC]\b|₵)\s*[\d,.]+\s*(?:[-–—]|\bto\b)\s*(?:(?:GH\s*[₵¢]|GH[SC]\b|₵)\s*)?\d/i.test(text)) return null;
  const prices = new Set([...text.matchAll(GHANA_PRICE)].map((match) =>
    amount(match[1] ?? match[2]) / (/pesewas?/i.test(match[0]) ? 100 : 1),
  ));
  const price = [...prices][0];
  return prices.size === 1 && price > 0 && Number.isFinite(price) ? price : null;
}

/** Pairs individual merchant menu entries with their own explicit cedi price. */
export function readMenuOffer(markdown: string, request: ShoppingRequest) {
  const lines = markdown.slice(0, 35_000)
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .split("\n").map((line) => line.replace(/[*_]/g, "").trim()).filter(Boolean);
  const terms = searchTerms(request.item);
  if (!terms.length) return undefined;
  let heading = "";
  let entry: string[] = [];
  let aboveBudget: { title: string; description: string; offerPrice: number } | undefined;
  for (const line of lines) {
    if (/^#{1,6}\s/.test(line)) {
      heading = line.replace(/^#+\s+/, "").slice(0, 100);
      entry = [];
      continue;
    }
    if (/^(?:order now|add to (?:cart|basket)|view menu|buy now)\b/i.test(line)) continue;
    const price = priceIn(line);
    if (price === null) {
      entry.push(line);
      if (entry.length > 3) entry.shift();
      continue;
    }
    const [label, ...details] = entry;
    entry = [];
    if (!label && !heading) continue;
    const context = [heading, label, ...details, line].filter(Boolean).join(" ");
    if (/\b(?:sold out|out of stock|shipping fee|delivery fee|service fee)\b/i.test(context)) continue;
    const matched = new Set(words(context).map(stem));
    if (!terms.every((term) => matched.has(term))) continue;
    const shortLabel = label && (label.length <= 55 && !/[,!?]|[.:]$/.test(label));
    const title = [heading, (!heading || shortLabel) ? label : undefined].filter(Boolean).join(" · ").slice(0, 180);
    const offer = { title, description: context.slice(0, 400), offerPrice: price };
    if (request.budget === undefined || price <= request.budget) return offer;
    aboveBudget ??= offer;
  }
  return aboveBudget;
}

export function rankListings(listings: WebListing[], request: ShoppingRequest) {
  const terms = searchTerms(request.item);
  const seen = new Set<string>();
  return listings.flatMap((listing, index) => {
    const url = sellerUrl(listing.url);
    if (!url || !listing.title || seen.has(url)) return [];
    const titleWords = new Set(words(listing.title).map(stem));
    const allWords = new Set([...titleWords, ...words(listing.description).map(stem)]);
    const hits = terms.filter((term) => allWords.has(term)).length;
    if (hits < Math.max(1, Math.ceil(terms.length * 0.65))) return [];
    const merchant = new URL(url).hostname.replace(/^www\./, "");
    const local = merchant.endsWith(".gh") || [...words(request.location), "ghana", "ghanaian", "accra"].some((term) => allWords.has(term))
      || /(?:ghana|accra)/i.test(url) || listing.offerPrice !== undefined || priceIn(`${listing.title} ${listing.description}`) !== null;
    if (!local) return [];
    if (/^(?:how (?:much|to|does)|where to)\b/i.test(listing.title)
      || /\b(?:market overview|price trends|price trends and trade|weekly prices)\b/i.test(listing.title)
      || /\b(?:sold out|out of stock)\b/i.test(listing.description)) return [];
    if (!/\b(?:buy|order|shop|add to cart|marketplace|restaurant|grocery|groceries|list(?:ed|ing)|sale|pay|pick\s?up|delive\w*|sellers?|menu|for sale)\b/i
      .test(`${listing.title} ${listing.description} ${url}`) && listing.offerPrice === undefined
      && priceIn(`${listing.title} ${listing.description}`) === null) return [];
    seen.add(url);
    const price = listing.offerPrice ?? priceIn(listing.title) ?? (terms.every((term) => titleWords.has(term))
      ? priceIn(`${listing.title} ${listing.description}`)
      : null);
    const score = hits * 3 + terms.filter((term) => titleWords.has(term)).length * 2
      + words(request.location).filter((word) => allWords.has(word)).length * 2;
    const bucket = price === null ? 1 : request.budget !== undefined && price > request.budget ? 2 : 0;
    return [{ ...listing, url, merchant, price, score, bucket, index }];
  }).sort((a, b) => a.bucket - b.bucket || b.score - a.score || a.index - b.index);
}
