import { expect, test } from "vitest";
import { frameAvailability, productImage } from "./listingPreview";

test("seller framing restrictions keep the preview in Simpi", () => {
  expect(frameAvailability(200, "text/html; charset=utf-8", {})).toBe("available");
  expect(frameAvailability(200, "text/html", { "X-Frame-Options": "SAMEORIGIN" })).toBe("restricted");
  expect(frameAvailability(200, "text/html", {
    "Content-Security-Policy": "default-src https:; frame-ancestors https://merchant.example",
  })).toBe("restricted");
  expect(frameAvailability(200, "text/html", {
    "Content-Security-Policy": "frame-ancestors *; default-src https:",
  })).toBe("available");
  expect(frameAvailability(200, "text/html", {
    "Content-Security-Policy": "frame-ancestors *, script-src https:; frame-ancestors 'none'",
  })).toBe("restricted");
  expect(frameAvailability(302, "text/html", {})).toBe("unavailable");
  expect(frameAvailability(200, "application/pdf", {})).toBe("unavailable");
});

test("an item photo can come from structured product data or the seller's menu", () => {
  const url = "https://seller.com.gh/menu";
  const html = `
    <meta property="og:image" content="/shop-banner.jpg">
    <script type="application/ld+json">
      {"@graph":[{"@type":"Product","name":"Jollof Chicken Classic","image":"/food.jpg"}]}
    </script>
    <img src="/images/JollofChickenClassic-2.png">
  `;
  expect(productImage(html, url, "Jollof Chicken Classic")).toBe("https://seller.com.gh/food.jpg");
  expect(productImage('<img src="/images/JollofChickenClassic-2.png">', url, "Jollof Chicken Classic"))
    .toBe("https://seller.com.gh/images/JollofChickenClassic-2.png");
});

test("a generic banner, an unrelated product image and an insecure image are excluded", () => {
  const html = `
    <meta property="og:image" content="/shop-banner.jpg">
    <img src="/jollof-with-beef.jpg" alt="Jollof with beef">
    <img src="http://seller.com.gh/chicken-jollof.jpg" alt="Jollof with chicken">
  `;
  expect(productImage(html, "https://seller.com.gh/menu", "Jollof with chicken")).toBeUndefined();
});
