import Image from "next/image";
import type { FunctionReturnType } from "convex/server";
import { AlertTriangle, Check, ChevronDown, Hand, Loader2, RotateCw, ShoppingCart, Store, X } from "lucide-react";
import type { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { cn, formatDuration, formatPrice, formatTime } from "@/lib/utils";

export type Chat = NonNullable<FunctionReturnType<typeof api.conversations.get>>;
export type ChatMessage = Chat["messages"][number];
export type Product = Chat["products"][number];
type Run = NonNullable<ChatMessage["run"]>;
type Products = Map<Id<"products">, Product>;
type RunStep = { label: string; status: "done" | "active" | "error" };
type NoticeData = { kind: "help" | "error"; text: string };

export type MessageActions = {
  onRetry: () => void;
  onSelectSeller: (product: Product) => void;
};

/** The last step of a live run is the one in progress. */
function stepsOf(run: Run): RunStep[] {
  const steps = run.steps.map((step, i): RunStep => ({
    label: step.label,
    status: step.kind === "error" ? "error" : run.status === "running" && i === run.steps.length - 1 ? "active" : "done",
  }));
  if (run.status === "cancelled") steps.push({ label: "Stopped by you", status: "error" });
  return steps;
}

function noticeOf(run: Run): NoticeData | undefined {
  if (run.status === "paused_for_user" && run.helpRequest) return { kind: "help", text: run.helpRequest };
  if (run.status === "failed") {
    const refund = run.countsTowardQuota ? "" : " This run wasn’t counted against your monthly runs.";
    return { kind: "error", text: `${run.error ?? "Something went wrong."}${refund}` };
  }
}

export function MessageItem({
  message,
  products,
  isLatest,
  actions,
}: {
  message: ChatMessage;
  products: Products;
  isLatest: boolean;
  actions: MessageActions;
}) {
  if (message.role === "user") {
    return (
      <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-white/[0.08] px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap">
        {message.text}
      </div>
    );
  }

  const { run } = message;
  const steps = run ? stepsOf(run) : [];
  const duration = run?.endedAt ? formatDuration(run.endedAt - run.startedAt) : undefined;
  const isWorking = run?.status === "running" && !message.text;
  const notice = run && noticeOf(run);
  const pick = (ids?: Id<"products">[]) => (ids ?? []).flatMap((id) => products.get(id) ?? []);

  return (
    <div className="flex gap-3">
      <AgentAvatar />
      <div className="min-w-0 flex-1 space-y-4">
        {steps.length > 0 && <RunSteps steps={steps} duration={duration} />}
        {isWorking && <TypingDots />}
        {message.text && <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground/90">{message.text}</p>}
        {message.productIds && (
          <ProductGrid items={pick(message.productIds)} onSelectSeller={actions.onSelectSeller} />
        )}
        {message.comparisonIds && <ComparisonTable items={pick(message.comparisonIds)} />}
        {message.cart && <CartSummary items={message.cart} products={products} />}
        {notice && <Notice notice={notice} actions={actions} showAction={isLatest} />}
      </div>
    </div>
  );
}

function AgentAvatar() {
  return (
    <span className="grid size-7 shrink-0 place-items-center rounded-full border border-white/10 bg-white/5">
      <svg viewBox="0 0 24 24" className="size-3.5" aria-hidden>
        <path d="M12 2 2 22h4.5L12 10l5.5 12H22L12 2Z" fill="currentColor" />
        <path d="M9.2 22 12 16l2.8 6H9.2Z" className="fill-brand" />
      </svg>
    </span>
  );
}

function TypingDots() {
  return (
    <span className="flex gap-1" aria-label="Agent is working">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="size-1.5 animate-bounce rounded-full bg-muted-foreground" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}

function StepIcon({ status }: { status: RunStep["status"] }) {
  if (status === "active") return <Loader2 className="size-3.5 animate-spin text-brand" />;
  if (status === "error")
    return (
      <span className="grid size-3.5 place-items-center rounded-full bg-red-400/15 text-red-300">
        <X className="size-2.5" strokeWidth={3} />
      </span>
    );
  return (
    <span className="grid size-3.5 place-items-center rounded-full bg-brand/15 text-brand">
      <Check className="size-2.5" strokeWidth={3} />
    </span>
  );
}

/** Browsing activity. Live runs show every step; finished runs collapse into one line. */
function RunSteps({ steps, duration }: { steps: RunStep[]; duration?: string }) {
  const list = (
    <ul className="space-y-2 pt-2">
      {steps.map((step, i) => (
        <li key={i} className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <StepIcon status={step.status} />
          <span className={cn(step.status === "active" && "text-foreground", step.status === "error" && "text-red-300")}>{step.label}</span>
        </li>
      ))}
    </ul>
  );

  if (!duration) return <div className="rounded-xl border border-white/5 bg-black/20 px-4 pt-1 pb-3">{list}</div>;

  return (
    <details className="group rounded-xl border border-white/5 bg-black/20 px-4 py-2.5">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-xs text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
        <StepIcon status={steps.some((s) => s.status === "error") ? "error" : "done"} />
        Searched for {duration} · {steps.length} steps
        <ChevronDown className="ml-auto size-3.5 transition-transform group-open:rotate-180" />
      </summary>
      {list}
    </details>
  );
}

function ProductImage({ product, size, className }: { product: Product; size: number; className: string }) {
  if (!product.imageUrl) return <div className={cn(className, "bg-white/5")} />;
  // Unoptimized: product images can come from any host the store uses.
  return <Image src={product.imageUrl} alt="" width={size} height={size} className={className} unoptimized />;
}

function ProductGrid({
  items,
  onSelectSeller,
}: {
  items: Product[];
  onSelectSeller: (product: Product) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="space-y-2">
      <div className="grid gap-2">
        {items.map((product) => (
          <article
            key={product._id}
            className="rounded-xl border border-white/8 bg-white/[0.02] p-3 transition-colors hover:border-white/20"
          >
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Store className="size-3.5 shrink-0 text-brand" />
              <span className="truncate">{new URL(product.url).hostname.replace(/^www\./, "")}</span>
            </div>
            <h4 className="mt-2 text-sm leading-snug font-medium">{product.title}</h4>
            <p className={cn("mt-1.5 text-xs", product.price === null ? "text-muted-foreground" : "font-semibold text-brand")}>
              {formatPrice(product.price, product.currency)}
            </p>
            <Button className="mt-3" variant="outline" size="sm" onClick={() => onSelectSeller(product)}>
              View listing
            </Button>
          </article>
        ))}
      </div>
      {items.some((item) => item.price !== null) && (
        <p className="text-xs text-muted-foreground">Prices found at {formatTime(items[0]._creationTime)}</p>
      )}
    </div>
  );
}

function ComparisonTable({ items }: { items: Product[] }) {
  if (items.length === 0) return null;
  const specKeys = [...new Set(items.flatMap((p) => Object.keys(p.specs ?? {})))];
  const rows: { label: string; value: (p: Product) => string }[] = [
    { label: "Price", value: (p) => formatPrice(p.price, p.currency) },
    { label: "Rating", value: (p) => (p.rating !== undefined ? `${p.rating} ★` : "—") },
    ...specKeys.map((key) => ({ label: key, value: (p: Product) => p.specs?.[key] ?? "—" })),
  ];

  return (
    <div className="overflow-x-auto rounded-xl border border-white/8">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-white/8">
            <th className="w-1/3 p-3" />
            {items.map((p) => (
              <th key={p._id} className="p-3 text-left font-medium">
                <div className="flex items-center gap-2.5">
                  <ProductImage product={p} size={72} className="size-9 rounded-md bg-white object-contain" />
                  <span className="line-clamp-2 text-xs leading-snug">{p.title}</span>
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-white/5 last:border-0">
              <td className="p-3 text-xs text-muted-foreground">{row.label}</td>
              {items.map((p) => (
                <td key={p._id} className="p-3 text-sm">
                  {row.value(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CartSummary({
  items,
  products,
}: {
  items: NonNullable<ChatMessage["cart"]>;
  products: Products;
}) {
  const lines = items.flatMap((item) => {
    const product = products.get(item.productId);
    return product ? [{ ...item, product }] : [];
  });
  const subtotal = lines.reduce((sum, line) => sum + (line.product.price ?? 0) * line.quantity, 0);
  return (
    <div className="rounded-xl border border-white/8 bg-white/[0.02] p-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        <ShoppingCart className="size-4 text-brand" />
        Previous cart
      </div>
      <ul className="mt-3 space-y-3">
        {lines.map(({ productId, quantity, product: p }) => {
          return (
            <li key={productId} className="flex items-center gap-3">
              <ProductImage product={p} size={88} className="size-11 rounded-lg bg-white object-contain" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{p.title}</p>
                <p className="text-xs text-muted-foreground">Qty {quantity}</p>
              </div>
              <span className="text-sm font-medium">{formatPrice(p.price === null ? null : p.price * quantity, p.currency)}</span>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex items-center justify-between border-t border-white/5 pt-3 text-sm">
        <span className="text-muted-foreground">Subtotal</span>
        <span className="font-semibold">{formatPrice(subtotal)}</span>
      </div>
    </div>
  );
}

function Notice({ notice, actions, showAction }: { notice: NoticeData; actions: MessageActions; showAction: boolean }) {
  const help = notice.kind === "help";
  return (
    <div className={cn("rounded-xl border p-4", help ? "border-amber-400/30 bg-amber-400/[0.06]" : "border-red-400/25 bg-red-400/[0.06]")}>
      <div className="flex gap-3">
        {help ? <Hand className="mt-0.5 size-4 shrink-0 text-amber-300" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-red-300" />}
        <p className="text-sm leading-relaxed text-foreground/90">{notice.text}</p>
      </div>
      {showAction && (
        <Button onClick={actions.onRetry} variant="outline" size="sm" className="mt-3 ml-7 gap-1.5">
          <RotateCw />
          Try again
        </Button>
      )}
    </div>
  );
}
