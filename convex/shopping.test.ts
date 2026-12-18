import { expect, test } from "vitest";
import { parseShoppingRequest, rankListings, readMenuOffer, sellerUrl } from "./shopping";

test("shopping requests parse cedi budgets and default to Ghana", () => {
  expect(parseShoppingRequest("Find jollof rice with chicken in Accra under 200 cedis")).toMatchObject({
    item: "jollof rice with chicken",
    location: "Accra",
    budget: 200,
  });
  expect(parseShoppingRequest("a polo shirt near Kumasi for GH₵1,200.50")).toMatchObject({
    item: "a polo shirt",
    location: "Kumasi",
    budget: 1200.5,
  });
  expect(parseShoppingRequest("pineapple, budget 20", "  Osu ")).toMatchObject({ location: "Osu", budget: 20 });
  expect(parseShoppingRequest("wireless headphones around $40")).toMatchObject({
    item: "wireless headphones",
    location: "Ghana",
    budget: undefined,
    foreignBudget: true,
  });
});

test("seller links are direct, public-looking HTTPS URLs", () => {
  expect(sellerUrl("https://food.bolt.eu/en/p/jollof?utm_source=search#menu")).toBe("https://food.bolt.eu/en/p/jollof");
  for (const url of ["http://seller.com.gh/", "https://user@merchant.com/", "https://127.0.0.1/", "https://server.internal/", "https://duckduckgo.com/l/"]) {
    expect(sellerUrl(url)).toBeNull();
  }
});

test("Accra matches sort by known budget fit and mark prices from ranges as unknown", () => {
  const request = parseShoppingRequest("jollof rice with chicken in Accra under 50 cedis");
  const ranked = rankListings([
    { url: "https://high.com.gh/order", title: "Jollof rice with chicken", description: "Order in Accra for GH₵65" },
    { url: "https://menu.com.gh/order", title: "Jollof rice with chicken", description: "Order in Accra, prices from GH₵20" },
    { url: "https://takeout.com.gh/order", title: "Jollof rice with chicken", description: "Pick up in Accra for GH₵45" },
    { url: "https://range.com.gh/order", title: "Jollof rice with chicken", description: "Accra delivery GH₵20–85" },
    { url: "https://store.com.gh/order", title: "Office desk", description: "Buy with Accra delivery for GH₵115" },
    { url: "https://news.com.gh/food", title: "How much does jollof rice with chicken cost?", description: "Accra report on prices, GH₵10" },
    { url: "https://sold.com.gh/order", title: "Jollof rice with chicken", description: "Accra restaurant, GH₵20, sold out" },
  ], request);
  expect(ranked.map(({ price, bucket }) => [price, bucket])).toEqual([[45, 0], [null, 1], [null, 1], [65, 2]]);
});

test("merchant menu prices stay attached to the matching dish", () => {
  const request = parseShoppingRequest("jollof rice with chicken in Accra under 200 cedis");
  const menu = [
    "## JOLLOF RICE",
    "With Pork Chops",
    "GH¢ 85.00",
    "With Grilled Chicken",
    "GH¢ 60.00",
    "## DRINKS",
    "Orange juice",
    "GHS 12.00",
  ].join("\n");
  expect(readMenuOffer(menu, request)).toMatchObject({
    title: "JOLLOF RICE · With Grilled Chicken",
    offerPrice: 60,
  });
  expect(readMenuOffer(menu, { ...request, budget: 20 })?.offerPrice).toBe(60);
  expect(readMenuOffer(menu, { ...request, item: "pineapple" })).toBeUndefined();
});

test("a price in a relevant product title is still used when some terms are missing", () => {
  const request = parseShoppingRequest("men’s black polo shirt in Kumasi under GH₵150");
  const result = rankListings([{
    url: "https://shop.com.gh/clothing/black-polo",
    title: "Black Graphic Half-Zip Polo Shirt · GH₵200",
    description: "Buy in Ghana",
  }], request);
  expect(result[0]).toMatchObject({ price: 200, bucket: 2 });
});
