import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { sellerUrl } from "./shopping";

export type ListingPreview = {
  availability: "available" | "restricted" | "unavailable";
  imageUrl?: string;
  url?: string;
};

type Element = DefaultTreeAdapterTypes.Element;

function* elements(root: DefaultTreeAdapterTypes.Node): Generator<Element> {
  const next = [root];
  while (next.length) {
    const node = next.pop()!;
    if ("tagName" in node) yield node;
    if ("childNodes" in node) {
      for (let index = node.childNodes.length - 1; index >= 0; index--) next.push(node.childNodes[index]);
    }
  }
}

function attribute(element: Element, name: string) {
  return element.attrs.find((attribute) => attribute.name === name)?.value;
}

function publicImage(value: unknown, base: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 2_500) return undefined;
  try {
    return sellerUrl(new URL(value, base).href) ?? undefined;
  } catch {
    return undefined;
  }
}

const COMMON_WORDS = new Set(["and", "the", "with", "for", "from", "buy", "order", "online"]);
const imageWords = (text: string) => new Set(
  (text.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((word) => word.length > 2 && !COMMON_WORDS.has(word)),
);

function hasAll(words: Set<string>, text: string) {
  const candidate = imageWords(text);
  return words.size > 0 && [...words].every((word) => candidate.has(word));
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function* productMetadata(value: unknown, depth = 0): Generator<Record<string, unknown>> {
  if (depth > 5) return;
  if (Array.isArray(value)) {
    for (const item of value) yield* productMetadata(item, depth + 1);
    return;
  }
  const node = record(value);
  if (!node) return;
  const types = Array.isArray(node["@type"]) ? node["@type"] : [node["@type"]];
  if (types.some((type) => typeof type === "string" && /(?:^|\/)(?:Product|ProductGroup)$/.test(type))) yield node;
  yield* productMetadata(node["@graph"], depth + 1);
  yield* productMetadata(node.mainEntity, depth + 1);
}

function schemaImage(value: unknown, url: string) {
  for (const item of Array.isArray(value) ? value : [value]) {
    const image = record(item);
    const imageUrl = publicImage(image ? (image.contentUrl ?? image.url) : item, url);
    if (imageUrl) return imageUrl;
  }
}

export function productImage(html: string, url: string, title: string) {
  const wanted = imageWords(title);
  const meta = new Map<string, string>();
  let matchedPhoto: string | undefined;

  for (const element of elements(parse(html.slice(0, 1_000_000)))) {
    if (element.tagName === "script" && attribute(element, "type")?.toLowerCase() === "application/ld+json") {
      try {
        const json = element.childNodes.find((node) => "value" in node);
        for (const product of productMetadata(JSON.parse(json && "value" in json ? json.value : ""))) {
          if (typeof product.name !== "string" || !hasAll(wanted, product.name)) continue;
          const source = schemaImage(product.image, url);
          if (source) return source;
        }
      } catch {
        // A seller can publish malformed structured data. Other photo sources still apply.
      }
    }

    if (element.tagName === "meta") {
      const name = attribute(element, "property") ?? attribute(element, "name");
      const content = attribute(element, "content");
      if (name && content && !meta.has(name.toLowerCase())) meta.set(name.toLowerCase(), content);
    }

    if (element.tagName === "img" && !matchedPhoto) {
      for (const name of ["data-src", "src"]) {
        const source = publicImage(attribute(element, name), url);
        if (!source) continue;
        const filename = new URL(source).pathname.split("/").at(-1) ?? "";
        if (hasAll(wanted, `${attribute(element, "alt") ?? ""} ${filename}`)) {
          matchedPhoto = source;
          break;
        }
      }
    }
  }

  const isProductPage = meta.get("og:type") === "product" || meta.has("product:price:amount");
  if (isProductPage && hasAll(wanted, meta.get("og:title") ?? "")) {
    const source = publicImage(meta.get("og:image:secure_url") ?? meta.get("og:image") ?? meta.get("twitter:image"), url);
    if (source) return source;
  }
  return matchedPhoto;
}

export function frameAvailability(status: number, contentType: string, headers: Record<string, string>) {
  const normalized = new Map(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
  const policies = normalized.get("content-security-policy")?.split(/[;,]/) ?? [];
  const restricted = normalized.get("x-frame-options")?.trim()
    || policies.some((policy) => /^\s*frame-ancestors\b/i.test(policy) && !/^\s*frame-ancestors\s+\*\s*$/i.test(policy));

  if (restricted) return "restricted";
  if (status !== 200 || !/^text\/html\b/i.test(contentType)) return "unavailable";
  return "available";
}
