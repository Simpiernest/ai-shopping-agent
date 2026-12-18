"use node";

import Browserbase from "@browserbasehq/sdk";
import { browserbase, Stagehand, type StagehandBrowser } from "@browserbasehq/stagehand";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";
import { frameAvailability, productImage, type ListingPreview } from "./listingPreview";
import { parseShoppingRequest, rankListings, readMenuOffer, sellerUrl, type WebListing } from "./shopping";

function apiKey() {
  const key = process.env.BROWSERBASE_API_KEY;
  if (!key) throw new Error("Missing BROWSERBASE_API_KEY in the Convex environment variables.");
  return key;
}

function fetchSellerPage(url: string) {
  return browserbase.fetch({ apiKey: apiKey(), url, format: "raw", allowRedirects: false });
}

export const listingPreview = action({
  args: { productId: v.id("products") },
  handler: async (ctx, { productId }): Promise<ListingPreview> => {
    const product = await ctx.runQuery(internal.conversations.listingForPreview, { productId });
    if (!product) throw new ConvexError("Listing not found.");
    const fallback: ListingPreview = {
      availability: "unavailable",
      imageUrl: sellerUrl(product.imageUrl) ?? undefined,
    };
    const source = sellerUrl(product.url);
    if (!source) return fallback;
    try {
      let url = source;
      let page = await fetchSellerPage(url);
      if (page.statusCode >= 300 && page.statusCode < 400) {
        const location = Object.entries(page.headers).find(([name]) => name.toLowerCase() === "location")?.[1];
        const redirect = location && sellerUrl(new URL(location, url).href);
        if (redirect && new URL(redirect).hostname.replace(/^www\./, "") === new URL(url).hostname.replace(/^www\./, "")) {
          url = redirect;
          page = await fetchSellerPage(url);
        }
      }
      const availability = frameAvailability(page.statusCode, page.contentType, page.headers);
      const imageUrl = page.statusCode === 200 && typeof page.content === "string"
        ? productImage(page.content, url, product.title) ?? fallback.imageUrl
        : fallback.imageUrl;
      return { availability, imageUrl, url: availability === "available" ? url : undefined };
    } catch {
      return fallback;
    }
  },
});

class RunEnded extends Error {}
class SearchError extends Error {}

type Page = NonNullable<Awaited<ReturnType<StagehandBrowser["context"]["activePage"]>>>;

async function openBrowser(runId: string) {
  const options = {
    apiKey: apiKey(),
    keepAlive: false,
    api_timeout: 150,
    clientOptions: { timeout: 12_000, maxRetries: 1 },
    browserSettings: { recordSession: false, logSession: false },
    userMetadata: { runId },
  };
  return browserbase.launch(options).catch(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    return browserbase.launch(options);
  });
}

async function search(page: Page, query: string): Promise<WebListing[]> {
  const endpoint = new URL("https://duckduckgo.com/");
  endpoint.searchParams.set("q", query);
  await page.goto(endpoint.href, { waitUntil: "domcontentloaded", timeout: 18_000 });
  const resultSelector = 'article[data-testid="result"]';
  await page.waitForSelector(resultSelector, { timeout: 9_000 }).catch(() => undefined);

  const response = await page.evaluate((selector) => ({
    noResults: /no results found|no results for/i.test(document.body.innerText),
    listings: [...document.querySelectorAll(selector)].slice(0, 14).flatMap((article) => {
      const link = article.querySelector<HTMLAnchorElement>('a[data-testid="result-title-a"]');
      if (!link?.textContent) return [];
      const snippet = article.querySelector<HTMLElement>('[data-result="snippet"], [data-testid="result-snippet"]');
      return [{ url: link.href, title: link.textContent.trim().slice(0, 180), description: snippet?.innerText.trim().slice(0, 460) ?? "" }];
    }),
  }), resultSelector);
  if (!response.listings.length && !response.noResults) {
    throw new SearchError("Web search is temporarily unavailable. Try again in a moment.");
  }
  return response.listings;
}

/** Search stays available when the provider cannot open a cloud browser. */
async function searchViaApi(query: string, request: ReturnType<typeof parseShoppingRequest>): Promise<WebListing[]> {
  const { results } = await browserbase.search({ apiKey: apiKey(), query, numResults: 12 });
  const listings = results.flatMap(({ url, title }) => {
    const link = sellerUrl(url);
    return link && title ? [{ url: link, title: title.slice(0, 180), description: "" }] : [];
  });
  const inspected = 8;
  const enriched = await Promise.all(listings.slice(0, inspected).map(async (listing) => {
    const response = await browserbase.fetch({
      apiKey: apiKey(),
      url: listing.url,
      format: "markdown",
      allowRedirects: false,
    }).catch(() => undefined);
    if (response?.statusCode !== 200 || typeof response.content !== "string") return listing;
    const offer = readMenuOffer(response.content, request);
    if (offer) return { ...listing, ...offer };
    const description = response.content.replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\s+/g, " ").slice(0, 460);
    return { ...listing, description };
  }));
  return [...enriched, ...listings.slice(inspected)];
}

/** Reads explicit product-price metadata from a verified source page. */
async function checkListing(page: Page, url: string) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 8_000 });
  const data = await page.evaluate(() => {
    const meta = (attribute: string) =>
      document.querySelector<HTMLMetaElement>(`meta[property="${attribute}"], meta[name="${attribute}"]`)?.content;
    const title = meta("og:title") || document.querySelector("h1")?.textContent || document.title;
    const amount = meta("product:price:amount") || meta("og:price:amount");
    const currency = meta("product:price:currency") || meta("og:price:currency");
    return { url: location.href, title: title?.trim().slice(0, 180), amount, currency };
  });
  const current = sellerUrl(data.url);
  if (!current || new URL(current).hostname.replace(/^www\./, "") !== new URL(url).hostname.replace(/^www\./, "")) return;
  if (!data.title || data.currency?.toUpperCase() !== "GHS" || !data.amount?.match(/^\d+(?:\.\d{1,2})?$/)) return;
  return { title: data.title, amount: data.amount };
}

export const runSegment = internalAction({
  args: { runId: v.id("runs") },
  handler: async (ctx, { runId }) => {
    const job = await ctx.runQuery(internal.runs.job, { runId });
    if (job?.status !== "running") return;

    const step = async (kind: string, label: string) => {
      if (await ctx.runMutation(internal.runs.step, { runId, kind, label }) !== "continue") throw new RunEnded();
    };
    let browser: StagehandBrowser | undefined;
    let stagehand: Stagehand | undefined;
    let browserStarted: number | undefined;
    let outcome:
      | { status: "completed"; reply: { text: string }; listings: (WebListing & { price: number | null })[] }
      | { status: "failed"; error: string }
      | undefined;

    try {
      if (job.product) throw new SearchError("Open the seller’s page from the listing to place your order.");
      const request = parseShoppingRequest(job.query, job.shoppingArea);
      if (!request.item) throw new SearchError("Tell me what you want to buy, for example jollof with chicken.");
      const { item, location, budget } = request;
      const query = [
        item.slice(0, 225),
        location,
        /\bghana\b/i.test(location) ? "" : "Ghana",
      ].filter(Boolean).join(" ");
      await step("search", `Searching the web for sellers in ${location}`);
      let page: Page | undefined;
      let results: WebListing[];
      try {
        browser = await openBrowser(runId);
        browserStarted = Date.now();
        stagehand = await Stagehand.create({ browser });
        page = (await browser.context.activePage()) ?? await browser.context.newPage();
        results = await search(page, `${query} buy order price`);
      } catch (cause) {
        console.warn(`Shopping run ${runId} switching search provider`, cause instanceof Error ? cause.name : "Unknown error");
        await step("search", "Trying another web search");
        await stagehand?.close().catch(() => {});
        await browser?.close().catch(() => {});
        browser = undefined;
        stagehand = undefined;
        page = undefined;
        results = await searchViaApi(`${query} buy order price`, request);
      }
      let ranked = rankListings(results, request);
      if (ranked.length < 3 || (budget !== undefined && !ranked.some((listing) => listing.bucket === 0))) {
        await step("compare", "Looking for more sellers and listed prices");
        const secondQuery = `${query} ${budget !== undefined ? "price GHS" : "shop delivery"}`;
        const more = await (page ? search(page, secondQuery) : searchViaApi(secondQuery, request)).catch(() => []);
        ranked = rankListings([...results, ...more], request);
      }
      await step("prices", "Checking seller listings and cedi prices");
      const selected = browser ? ranked.filter((listing) => listing.price === null).slice(0, 3) : [];
      const checked = await Promise.all(selected.map(async (listing) => {
        const tab = await browser?.context.newPage().catch(() => undefined);
        if (!tab) return listing;
        try {
          const offer = await checkListing(tab, listing.url).catch(() => undefined);
          if (!offer) return listing;
          const [verified] = rankListings([{
            url: listing.url,
            title: offer.title,
            description: `GHS ${offer.amount} · ${location}`,
          }], request);
          if (!verified || verified.price === null) return listing;
          return { ...listing, price: verified.price, bucket: verified.bucket };
        } finally {
          await tab.close().catch(() => {});
        }
      }));
      const checkedByUrl = new Map(checked.map((listing) => [listing.url, listing]));
      const candidates = ranked.map((listing) => checkedByUrl.get(listing.url) ?? listing)
        .sort((a, b) => a.bucket - b.bucket || b.score - a.score || a.index - b.index);
      const priced = candidates.filter((listing) => listing.bucket === 0);
      const unpriced = candidates.filter((listing) => listing.bucket === 1);
      const found = [...priced.slice(0, 4), ...unpriced.slice(0, Math.max(0, 4 - priced.length))];
      if (!found.length) {
        const message = candidates.length && budget !== undefined
          ? `The listed prices I found in ${location} were above GH₵${budget.toLocaleString("en-GH")}. Try a higher budget or a different area.`
          : `I couldn’t find matching seller listings in ${location}. Try adding an item name or searching a nearby area.`;
        throw new SearchError(message);
      }

      await step("results", "Preparing your seller links");
      const budgetLabel = budget === undefined ? undefined : `GH₵${budget.toLocaleString("en-GH")}`;
      const summary = budgetLabel
        ? priced.length
          ? `I found ${Math.min(priced.length, found.length)} ${priced.length === 1 ? "listing" : "listings"} at or below ${budgetLabel} for your ${location} search.`
          : `I couldn’t verify a listing at or below ${budgetLabel} for your ${location} search. These sellers may still have options.`
        : `Here are listings for your ${location} search.`;
      outcome = {
        status: "completed",
        listings: found.map(({ url, title, price, description }) => ({ url, title, price, description })),
        reply: {
          text: [
            summary,
            request.foreignBudget ? "Prices are in Ghana cedis. Include a cedi budget to filter by price." : undefined,
            found.some((listing) => listing.price === null) && priced.length ? "Listings without a confirmed price are marked." : undefined,
            "Check stock, delivery to your address, and the final total on the seller’s website.",
          ].filter(Boolean).join(" "),
        },
      };
    } catch (error) {
      if (!(error instanceof RunEnded)) {
        if (!(error instanceof SearchError)) console.error(`Shopping run ${runId} failed`, error instanceof Error ? error.name : "Unknown error");
        outcome = {
          status: "failed",
          error: error instanceof SearchError ? error.message : "Web search couldn’t connect. Try again in a moment.",
        };
      }
    } finally {
      await stagehand?.close().catch(() => {});
      await browser?.close().catch(() => {});
      await ctx.runMutation(internal.runs.finish, {
        runId,
        ...outcome,
        usage: {
          tokensIn: 0,
          tokensOut: 0,
          browserSeconds: browserStarted ? Math.round((Date.now() - browserStarted) / 1000) : 0,
        },
      });
    }
  },
});

/** Ends sessions from conversations created before shopping moved to public web search. */
export const release = internalAction({
  args: { sessionId: v.string() },
  handler: async (_ctx, { sessionId }) => {
    await new Browserbase({ apiKey: apiKey() }).sessions
      .update(sessionId, { status: "REQUEST_RELEASE" })
      .catch(() => console.warn(`Release of ${sessionId} skipped`));
  },
});
