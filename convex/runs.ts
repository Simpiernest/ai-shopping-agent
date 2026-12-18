import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { cartItem } from "./schema";
import { ensureUser, finishRun, getOwnedConversation, requireOwnedRun, startRun, startSegment } from "./lib";

// ---- Called by the UI ----

/** Runs the conversation's last message again (after a failure). */
export const retry = mutation({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const user = await ensureUser(ctx);
    const conversation = await getOwnedConversation(ctx, user, args.conversationId);
    if (!conversation) throw new ConvexError("Conversation not found.");
    await startRun(ctx, user, conversation._id);
  },
});

/** The "Add to cart" button on a product card. */
export const addToCart = mutation({
  args: { productId: v.id("products") },
  handler: async (ctx, args) => {
    const user = await ensureUser(ctx);
    const product = await ctx.db.get("products", args.productId);
    const conversation = product && (await getOwnedConversation(ctx, user, product.conversationId));
    if (!product || !conversation) throw new ConvexError("Product not found.");
    await ctx.db.insert("messages", { conversationId: conversation._id, role: "user", text: `Add the ${product.title} to my cart.` });
    await startRun(ctx, user, conversation._id, product._id);
  },
});

/** The "Close browser" button: stops any active run and ends the browser session. */
export const closeBrowser = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await ensureUser(ctx);
    const latest = await ctx.db
      .query("runs")
      .withIndex("by_user_startedAt", (q) => q.eq("userId", user._id))
      .order("desc")
      .first();
    if (latest?.status === "running" || latest?.status === "paused_for_user") await finishRun(ctx, latest, "cancelled");
    if (user.browserbaseSessionId) {
      await ctx.scheduler.runAfter(0, internal.agent.release, { sessionId: user.browserbaseSessionId });
      await ctx.db.patch("users", user._id, { browserbaseSessionId: undefined, liveViewUrl: undefined });
    }
  },
});

export const stop = mutation({
  args: { runId: v.id("runs") },
  handler: async (ctx, args) => {
    const run = await requireOwnedRun(ctx, args.runId);
    if (run.status === "running" || run.status === "paused_for_user") await finishRun(ctx, run, "cancelled");
  },
});

/** The agent pauses at its next step; the user drives until they hand back. */
export const takeControl = mutation({
  args: { runId: v.id("runs") },
  handler: async (ctx, args) => {
    const run = await requireOwnedRun(ctx, args.runId);
    if (run.status === "running" || run.status === "paused_for_user") {
      await ctx.db.patch("runs", run._id, { pauseRequested: true });
    }
  },
});

export const handBack = mutation({
  args: { runId: v.id("runs") },
  handler: async (ctx, args) => {
    const run = await requireOwnedRun(ctx, args.runId);
    if (run.status === "running") {
      // The agent hadn't reached a pause point yet, so it just keeps going.
      await ctx.db.patch("runs", run._id, { pauseRequested: false });
    } else if (run.status === "paused_for_user") {
      const now = Date.now();
      await ctx.db.patch("runs", run._id, { status: "running", pauseRequested: false, helpRequest: undefined, segmentStartedAt: now });
      await startSegment(ctx, run._id, now);
    }
  },
});

// ---- Called by the agent action ----

/** What the agent should do: search for the last message, or add a product to the cart. */
export const job = internalQuery({
  args: { runId: v.id("runs") },
  handler: async (ctx, { runId }) => {
    const run = await ctx.db.get("runs", runId);
    if (!run) return null;
    const conversation = await ctx.db.get("conversations", run.conversationId);
    const user = await ctx.db.get("users", run.userId);
    let query = "";
    for await (const m of ctx.db.query("messages").withIndex("by_conversation", (q) => q.eq("conversationId", run.conversationId)).order("desc")) {
      if (m.role === "user") {
        query = m.text ?? "";
        break;
      }
    }
    const product = run.addToCartProductId ? await ctx.db.get("products", run.addToCartProductId) : null;
    const steps = await ctx.db.query("runSteps").withIndex("by_run", (q) => q.eq("runId", runId)).collect();
    return {
      status: run.status,
      query,
      shoppingArea: conversation?.shoppingArea,
      product: product && { title: product.title, url: product.url },
      browserbaseSessionId: user?.browserbaseSessionId,
      contextId: user?.browserbaseContextId,
      doneKinds: steps.map((s) => s.kind),
    };
  },
});

export const attachBrowser = internalMutation({
  args: { runId: v.id("runs"), sessionId: v.string(), liveViewUrl: v.string(), contextId: v.string() },
  handler: async (ctx, args) => {
    const run = await ctx.db.get("runs", args.runId);
    if (!run) return;
    await ctx.db.patch("users", run.userId, {
      browserbaseSessionId: args.sessionId,
      liveViewUrl: args.liveViewUrl,
      browserbaseContextId: args.contextId,
    });
  },
});

/**
 * Call before every agent step. Records the step and says whether to go on.
 * "pause": the user took control; save state and exit (hand back starts a new segment).
 * "stop": the run was cancelled or deleted; exit.
 */
export const step = internalMutation({
  args: { runId: v.id("runs"), kind: v.string(), label: v.string() },
  handler: async (ctx, args) => {
    const run = await ctx.db.get("runs", args.runId);
    if (!run || run.status !== "running") return "stop" as const;
    if (run.pauseRequested) {
      await ctx.db.patch("runs", run._id, { status: "paused_for_user" });
      return "pause" as const;
    }
    await ctx.db.insert("runSteps", { runId: run._id, kind: args.kind, label: args.label });
    await ctx.db.patch("runs", run._id, { stepCount: run.stepCount + 1 });
    return "continue" as const;
  },
});

/** The agent needs the user (login, CAPTCHA). It exits; hand back resumes it. */
export const requestHelp = internalMutation({
  args: { runId: v.id("runs"), message: v.string() },
  handler: async (ctx, args) => {
    const run = await ctx.db.get("runs", args.runId);
    if (run?.status !== "running") return;
    await ctx.db.patch("runs", run._id, { status: "paused_for_user", pauseRequested: false, helpRequest: args.message });
  },
});

/** Ends the run (or, without a status, only records the segment's usage). */
export const finish = internalMutation({
  args: {
    runId: v.id("runs"),
    status: v.optional(v.union(v.literal("completed"), v.literal("failed"))),
    error: v.optional(v.string()),
    usage: v.optional(v.object({ tokensIn: v.number(), tokensOut: v.number(), browserSeconds: v.number() })),
    listings: v.optional(v.array(v.object({
      url: v.string(),
      title: v.string(),
      price: v.union(v.number(), v.null()),
      description: v.string(),
    }))),
    reply: v.optional(
      v.object({
        text: v.string(),
        productIds: v.optional(v.array(v.id("products"))),
        bestPickId: v.optional(v.id("products")),
        comparisonIds: v.optional(v.array(v.id("products"))),
        cart: v.optional(v.array(cartItem)),
      }),
    ),
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get("runs", args.runId);
    if (!run) return;
    // Usage adds up across segments and is kept even if the user cancelled mid-step.
    if (args.usage) {
      await ctx.db.patch("runs", run._id, {
        tokensIn: run.tokensIn + args.usage.tokensIn,
        tokensOut: run.tokensOut + args.usage.tokensOut,
        browserSeconds: run.browserSeconds + args.usage.browserSeconds,
      });
    }
    if (!args.status || run.status !== "running") return;
    await finishRun(ctx, run, args.status, args.error);
    if (args.reply) {
      const message = await ctx.db.query("messages").withIndex("by_run", (q) => q.eq("runId", run._id)).first();
      if (!message) return;
      const productIds = args.status === "completed" && args.listings
        ? await Promise.all(args.listings.map((listing) =>
          ctx.db.insert("products", {
            ...listing,
            conversationId: run.conversationId,
            runId: run._id,
            retailer: "web",
            retailerProductId: listing.url,
            currency: "GHS",
            imageUrl: "",
          }),
        ))
        : args.reply.productIds;
      await ctx.db.patch("messages", message._id, { ...args.reply, productIds });
    }
  },
});

/** Watchdog: fails a run whose action segment died without finishing it. */
export const expire = internalMutation({
  args: { runId: v.id("runs"), segmentStartedAt: v.number() },
  handler: async (ctx, args) => {
    const run = await ctx.db.get("runs", args.runId);
    if (run?.status === "running" && run.segmentStartedAt === args.segmentStartedAt) {
      await finishRun(ctx, run, "failed", "Your agent stopped responding, so the run was ended.");
    }
  },
});
