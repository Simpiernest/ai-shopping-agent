import Image from "next/image";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Globe2, MapPin, Maximize2, Minimize2, Search, Store } from "lucide-react";
import type { Product } from "@/components/app/chat/messages";
import { Button } from "@/components/ui/button";
import type { ListingPreview } from "@/convex/listingPreview";
import { cn, formatPrice } from "@/lib/utils";

type SellerPanelProps = {
  product?: Product;
  preview?: ListingPreview;
  activity?: string;
  area: string;
  onContinueCheckout: (listingId: Product["_id"]) => void;
};

export function SellerPanel({ product, preview, activity, area, onContinueCheckout }: SellerPanelProps) {
  const [showSeller, setShowSeller] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const productUrl = product ? new URL(product.url) : undefined;
  const domain = productUrl?.hostname.replace(/^www\./, "");
  const checkoutUrl = productUrl?.protocol === "https:" && !productUrl.username && !productUrl.password
    ? productUrl.href
    : undefined;
  const sellerUrl = preview?.availability === "available" ? preview.url : undefined;
  const frameUrl = sellerUrl && typeof window !== "undefined" && new URL(sellerUrl).origin !== window.location.origin
    ? sellerUrl
    : undefined;
  const imageUrl = preview?.imageUrl || product?.imageUrl;
  const showingPage = showSeller && !!frameUrl && !!product && !activity;
  const expandedPage = showingPage && expanded;

  useEffect(() => {
    if (!expandedPage) return;
    const collapseOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", collapseOnEscape);
    return () => window.removeEventListener("keydown", collapseOnEscape);
  }, [expandedPage]);

  function backToListing() {
    setExpanded(false);
    setShowSeller(false);
  }

  function continueCheckout() {
    if (product) onContinueCheckout(product._id);
    backToListing();
  }

  return (
    <aside
      className={cn(
        "flex h-full min-h-0 flex-col bg-surface",
        expandedPage && "fixed inset-0 z-[60] h-dvh",
      )}
      aria-label="Seller listings"
    >
      <header className="flex min-h-14 shrink-0 items-center gap-3 border-b border-border px-5">
        <Globe2 className="size-4 shrink-0 text-brand" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">{domain ?? "Seller listings"}</h2>
        <span className="flex max-w-[45%] items-center gap-1.5 text-xs text-muted-foreground">
          <MapPin className="size-3.5 shrink-0" />
          <span className="truncate" title={area}>{area}</span>
        </span>
      </header>
      {showingPage && product ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-border px-3 py-2 sm:px-5">
            <Button variant="ghost" size="sm" onClick={backToListing}>
              <ArrowLeft /> Back to listing
            </Button>
            {checkoutUrl && (
              <Button asChild variant="outline" size="sm" className="ml-auto">
                <a href={checkoutUrl} target="_self" rel="noreferrer" onClick={continueCheckout}>
                  Seller checkout <ArrowRight />
                </a>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={expandedPage ? "Collapse seller" : "Expand seller"}
              title={expandedPage ? "Collapse seller" : "Expand seller"}
              aria-pressed={expandedPage}
              onClick={() => setExpanded((current) => !current)}
            >
              {expandedPage ? <Minimize2 /> : <Maximize2 />}
            </Button>
          </div>
          <iframe
            src={frameUrl}
            title={`Seller page for ${product.title}`}
            sandbox="allow-scripts allow-forms allow-same-origin"
            referrerPolicy="no-referrer"
            className="min-h-0 w-full flex-1 border-0 bg-white"
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-5 sm:p-8">
          {product && !activity ? (
            <article className="my-auto w-full max-w-lg space-y-5 rounded-2xl border border-white/10 bg-background/60 p-5 sm:p-7">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Store className="size-4 shrink-0 text-brand" />
                <span className="min-w-0 break-all">{domain}</span>
              </div>
              {imageUrl && <ListingPhoto key={imageUrl} src={imageUrl} title={product.title} />}
              <h3 className="text-xl font-semibold leading-snug">{product.title}</h3>
              <p className="text-sm font-medium text-brand">{formatPrice(product.price, product.currency)}</p>
              {product.description && <p className="text-sm leading-relaxed text-muted-foreground">{product.description}</p>}
              {frameUrl ? (
                <Button className="w-full sm:w-auto" onClick={() => setShowSeller(true)}>
                  <Globe2 /> Open seller page here
                </Button>
              ) : (
                <p role={preview ? undefined : "status"} className="text-xs leading-relaxed text-muted-foreground">
                  {!preview ? "Checking seller page…"
                    : preview.availability === "restricted" ? "This seller restricts embedded pages."
                    : "The seller page is unavailable in the panel right now."}
                </p>
              )}
              {checkoutUrl && (
                <div className="space-y-2 border-t border-border pt-4">
                  <Button asChild variant={frameUrl ? "outline" : "default"} className="w-full sm:w-auto">
                    <a href={checkoutUrl} target="_self" rel="noreferrer" onClick={continueCheckout}>
                      Continue on seller site <ArrowRight />
                    </a>
                  </Button>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Opens in this tab. Use Back to return. The seller may ask you to add the item again.
                  </p>
                </div>
              )}
            </article>
          ) : (
            <div className="max-w-xs space-y-3 text-center" role={activity ? "status" : undefined}>
              <span className="mx-auto grid size-12 place-items-center rounded-xl border border-white/10 bg-white/5 text-brand">
                <Search className="size-5" />
              </span>
              <p className="text-sm font-medium">{activity ?? "Find a seller"}</p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {activity ? "Seller listings will appear here when the search finishes." : "Describe what you want to buy in chat to see listings from the web."}
              </p>
            </div>
          )}
        </div>
      )}
    </aside>
  );
}

function ListingPhoto({ src, title }: { src: string; title: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className="relative aspect-[4/3] max-h-72 overflow-hidden rounded-lg bg-white/5">
      <Image
        src={src}
        alt={title}
        fill
        unoptimized
        referrerPolicy="no-referrer"
        className="object-contain"
        onError={() => setFailed(true)}
      />
    </div>
  );
}
