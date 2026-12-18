"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction, useMutation } from "convex/react";
import { MapPin, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import type { ConversationStatus } from "@/convex/lib";
import type { ListingPreview } from "@/convex/listingPreview";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge, StatusDot } from "@/components/app/status";
import { Composer } from "@/components/app/chat/composer";
import { SellerPanel } from "@/components/app/chat/seller-panel";
import { MessageItem, type Chat, type MessageActions } from "@/components/app/chat/messages";
import { errorMessage, useAuthedQuery } from "@/lib/convex";

const promptSuggestions = [
  "Jollof rice with chicken in Accra under 200 cedis",
  "Fresh pineapple delivered in Accra",
  "Men’s polo shirt in Kumasi under GH₵150",
  "Wireless headphones in Ghana under GH₵350",
];

const desktopScreen = "(min-width: 64rem)";

function subscribeToDesktop(change: () => void) {
  const media = window.matchMedia(desktopScreen);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

function rememberReturnListing(listingId?: Id<"products">) {
  const url = new URL(window.location.href);
  if (listingId) url.searchParams.set("listing", listingId);
  else if (url.searchParams.has("listing")) url.searchParams.delete("listing");
  else return;
  window.history.replaceState(null, "", url);
}

/** Chat and seller listings share a split view on desktop and tabs on mobile. */
export function ChatView({ conversationId, returnListingId }: { conversationId?: string; returnListingId?: string }) {
  const chat = useAuthedQuery(api.conversations.get, conversationId ? { conversationId } : "skip");
  const router = useRouter();
  const send = useMutation(api.conversations.send);
  const stop = useMutation(api.runs.stop);
  const retry = useMutation(api.runs.retry);
  const inspectListing = useAction(api.agent.listingPreview);
  const desktop = useSyncExternalStore(subscribeToDesktop, () => window.matchMedia(desktopScreen).matches, () => false);
  const [requestedTab, setTab] = useState<string>();
  const [error, setError] = useState<string>();
  const [areaInput, setAreaInput] = useState("");
  const [selectedId, setSelectedId] = useState<Id<"products"> | null>();
  const [previews, setPreviews] = useState<Partial<Record<Id<"products">, ListingPreview>>>({});

  const runId = chat?.latestRunId;
  const latestMessage = chat?.messages.findLast((m) => m.runId && m.runId === runId);
  const latestRun = latestMessage?.run;
  const area = chat?.shoppingArea || "Ghana";
  const defaultId = latestMessage?.productIds?.[0];
  const returnedListing = returnListingId ? chat?.products.find((product) => product._id === returnListingId) : undefined;
  const activeId = selectedId === undefined ? (returnedListing?._id ?? defaultId) : (selectedId ?? defaultId);
  const selected = chat?.products.find((product) => product._id === activeId);
  const tab = requestedTab ?? (returnedListing ? "sellers" : "chat");
  const previewId = latestRun?.status !== "running" && (desktop || tab === "sellers") ? selected?._id : undefined;
  const preview = previewId ? previews[previewId] : undefined;

  useEffect(() => {
    if (!previewId || preview) return;
    let active = true;
    void inspectListing({ productId: previewId })
      .catch((): ListingPreview => ({ availability: "unavailable" }))
      .then((result) => {
        if (active) setPreviews((current) => ({ ...current, [previewId]: result }));
      });
    return () => { active = false; };
  }, [inspectListing, previewId, preview]);

  if (conversationId && chat === undefined) return <ChatSkeleton />;
  if (conversationId && chat === null) return <ConversationNotFound />;

  /** Runs a mutation, showing its error under the composer. Resolves whether it worked. */
  async function attempt(action: () => Promise<unknown>) {
    setError(undefined);
    try {
      await action();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  }

  const onSend = (text: string) =>
    attempt(async () => {
      const id = await send({ conversationId: chat?._id, text, shoppingArea: areaInput.trim() || undefined });
      setAreaInput("");
      setSelectedId(null);
      rememberReturnListing();
      if (!chat) router.push(`/chat/${id}`);
    });

  const actions: MessageActions = {
    onRetry: () => chat && void attempt(() => retry({ conversationId: chat._id })),
    onSelectSeller: (product) => {
      setSelectedId(product._id);
      setTab("sellers");
      rememberReturnListing();
    },
  };

  const chatPanel = (
    <ChatPanel
      chat={chat ?? undefined}
      error={error}
      actions={actions}
      onSend={onSend}
      onStop={() => runId && void attempt(() => stop({ runId }))}
      area={area}
      areaInput={areaInput}
      onAreaChange={setAreaInput}
    />
  );
  const sellerPanel = (
    <SellerPanel
      key={selected?._id}
      product={selected}
      preview={preview}
      area={area}
      onContinueCheckout={rememberReturnListing}
      activity={latestRun?.status === "running" ? (latestRun.steps.at(-1)?.label ?? "Starting your search") : undefined}
    />
  );

  return (
    <>
      {/* Desktop: resizable split */}
      <div className="hidden min-h-0 flex-1 lg:flex">
        <ResizablePanelGroup>
          <ResizablePanel defaultSize="44" minSize="32">
            {chatPanel}
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize="56" minSize="36">
            {desktop && sellerPanel}
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>

      {/* Mobile and tablet */}
      <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 gap-0 lg:hidden">
        <div className="border-b border-border px-3 py-2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="chat">Chat</TabsTrigger>
            <TabsTrigger value="sellers" className="gap-2">
              Sellers
              {latestRun?.status === "running" && <StatusDot status="running" />}
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="chat" className="min-h-0 flex-1">
          {chatPanel}
        </TabsContent>
        <TabsContent value="sellers" className="min-h-0 flex-1">
          {!desktop && sellerPanel}
        </TabsContent>
      </Tabs>
    </>
  );
}

type ChatPanelProps = {
  chat?: Chat;
  error?: string;
  actions: MessageActions;
  onSend: (text: string) => Promise<boolean>;
  onStop: () => void;
  area: string;
  areaInput: string;
  onAreaChange: (value: string) => void;
};

function ChatPanel({ chat, error, actions, onSend, onStop, area, areaInput, onAreaChange }: ChatPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const messages = chat?.messages ?? [];
  const status: ConversationStatus = chat?.status ?? "idle";
  const products = new Map(chat?.products.map((p) => [p._id, p]));

  // Keep the newest message in view.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages.length]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-5">
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium">{chat?.title ?? "New chat"}</h1>
        <StatusBadge status={status} />
        {chat && <ConversationMenu conversationId={chat._id} title={chat.title} />}
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <EmptyState onPick={onSend} />
        ) : (
          <div className="mx-auto max-w-2xl space-y-6 px-5 py-6">
            {messages.map((message) => (
              <MessageItem
                key={message._id}
                message={message}
                products={products}
                isLatest={message.runId !== undefined && message.runId === chat?.latestRunId}
                actions={actions}
              />
            ))}
          </div>
        )}
      </div>

      <div className="mx-auto w-full max-w-2xl px-4 pb-4">
        <label className="mb-2 flex w-fit max-w-full items-center gap-2 rounded-xl border border-white/10 bg-surface px-3 text-xs text-muted-foreground focus-within:border-white/25">
          <MapPin className="size-3.5 shrink-0 text-brand" />
          Shopping area
          <input
            value={areaInput}
            onChange={(event) => onAreaChange(event.target.value)}
            placeholder={area}
            maxLength={80}
            className="h-8 w-28 min-w-0 bg-transparent text-foreground outline-none placeholder:text-muted-foreground sm:w-36"
          />
        </label>
        <Composer running={status === "running"} onSend={onSend} onStop={onStop} />
        {error && <p role="alert" className="mt-2 px-1 text-xs text-red-300">{error}</p>}
      </div>
    </div>
  );
}

function ConversationMenu({ conversationId, title }: { conversationId: Id<"conversations">; title: string }) {
  const router = useRouter();
  const rename = useMutation(api.conversations.rename);
  const remove = useMutation(api.conversations.remove);
  const [dialog, setDialog] = useState<"rename" | "delete" | null>(null);
  const [name, setName] = useState(title);
  const close = (open: boolean) => !open && setDialog(null);

  return (
    <>
      {/* Non-modal so the dialogs it opens get focus back correctly. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Conversation options">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => {
              setName(title);
              setDialog("rename");
            }}
          >
            <Pencil />
            Rename
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setDialog("delete")}>
            <Trash2 />
            Delete conversation
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={dialog === "rename"} onOpenChange={close}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename conversation</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await rename({ conversationId, title: name });
              setDialog(null);
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              autoFocus
              aria-label="Conversation name"
              className="h-10 w-full rounded-lg border border-white/10 bg-surface px-3 text-sm outline-none focus:border-white/25"
            />
            <Button type="submit" className="mt-4 w-full" disabled={!name.trim()}>
              Save
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={dialog === "delete"} onOpenChange={close}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this conversation?</AlertDialogTitle>
            <AlertDialogDescription>
              Its messages and product results are deleted for good.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                // Leave first so the page doesn't flash "not found".
                router.push("/chat");
                void remove({ conversationId });
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function EmptyState({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
      <h2 className="font-display text-3xl font-semibold uppercase tracking-tight sm:text-4xl">
        What are we <span className="text-chrome">shopping for?</span>
      </h2>
      <p className="mt-3 max-w-sm text-sm text-muted-foreground">
        Tell Simpi what you want, your budget in cedis, and where you’re shopping.
      </p>
      <div className="mt-8 grid w-full max-w-lg gap-2 sm:grid-cols-2">
        {promptSuggestions.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => onPick(prompt)}
            className="rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3 text-left text-sm text-foreground/80 transition-colors hover:border-white/20 hover:text-foreground"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}

export function ChatSkeleton() {
  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex flex-1 flex-col gap-6 p-6 lg:max-w-[44%] lg:border-r lg:border-border">
        <div className="skeleton h-5 w-48 rounded" />
        <div className="skeleton ml-auto h-10 w-2/3 rounded-2xl" />
        <div className="skeleton h-24 w-full rounded-xl" />
        <div className="skeleton h-40 w-full rounded-xl" />
      </div>
      <div className="hidden flex-1 p-3 lg:block">
        <div className="skeleton h-full w-full rounded-xl" />
      </div>
    </div>
  );
}

function ConversationNotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-2xl font-semibold uppercase tracking-tight">Conversation not found</h1>
      <p className="max-w-sm text-sm text-muted-foreground">It may have been deleted, or the link is wrong.</p>
      <Button asChild>
        <Link href="/chat">Start a new chat</Link>
      </Button>
    </div>
  );
}
