import { ConvexError, v } from "convex/values";
import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { shoppingAreaIn } from "./shopping";
import {
  browserState,
  conversationStatus,
  deleteConversation,
  ensureUser,
  getOwnedConversation,
  getUser,
  startRun,
} from "./lib";

/** Sidebar list, newest first. */
export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await getUser(ctx);
    if (!user) return [];
    // ponytail: latest 100 only; paginate when someone has more.
    const conversations = await ctx.db
      .query("conversations")
      .withIndex("by_user_lastMessageAt", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(100);
    return await Promise.all(
      conversations.map(async (c) => {
        const latestRun = await ctx.db
          .query("runs")
          .withIndex("by_conversation", (q) => q.eq("conversationId", c._id))
          .order("desc")
          .first();
        return { _id: c._id, title: c.title, lastMessageAt: c.lastMessageAt, status: conversationStatus(latestRun) };
      }),
    );
  },
});

/** Everything the chat view renders, in one subscription. Null if missing or not yours. */
export const get = query({
  args: { conversationId: v.string() },
  handler: async (ctx, args) => {
    const user = await getUser(ctx);
    const conversation = await getOwnedConversation(ctx, user, args.conversationId);
    if (!user || !conversation) return null;
    const conversationId = conversation._id;

    const [messages, runs, products] = await Promise.all([
      ctx.db.query("messages").withIndex("by_conversation", (q) => q.eq("conversationId", conversationId)).collect(),
      ctx.db.query("runs").withIndex("by_conversation", (q) => q.eq("conversationId", conversationId)).collect(),
      ctx.db.query("products").withIndex("by_conversation", (q) => q.eq("conversationId", conversationId)).collect(),
    ]);
    const runsWithSteps = new Map(
      await Promise.all(
        runs.map(async (run) => {
          const steps = await ctx.db.query("runSteps").withIndex("by_run", (q) => q.eq("runId", run._id)).collect();
          return [run._id, { ...run, steps }] as const;
        }),
      ),
    );
    const latestRun = runs.at(-1);

    return {
      _id: conversationId,
      title: conversation.title,
      shoppingArea: conversation.shoppingArea,
      status: conversationStatus(latestRun),
      browser: browserState(latestRun, !!user.browserbaseSessionId),
      liveViewUrl: user.liveViewUrl,
      latestRunId: latestRun?._id,
      messages: messages.map((m) => ({ ...m, run: m.runId ? runsWithSteps.get(m.runId) : undefined })),
      products,
    };
  },
});

/** Resolves a stored listing before the seller preview action makes a public request. */
export const listingForPreview = internalQuery({
  args: { productId: v.id("products") },
  handler: async (ctx, { productId }) => {
    const product = await ctx.db.get("products", productId);
    if (!product || !(await getOwnedConversation(ctx, await getUser(ctx), product.conversationId))) return null;
    return { title: product.title, url: product.url, imageUrl: product.imageUrl };
  },
});

/** Sends a message (creating the conversation if needed) and starts a run. Returns the conversation id. */
export const send = mutation({
  args: { conversationId: v.optional(v.id("conversations")), text: v.string(), shoppingArea: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const user = await ensureUser(ctx);
    const text = args.text.trim();
    if (!text) throw new ConvexError("Type a message first.");
    if (text.length > 2000) throw new ConvexError("Keep messages under 2,000 characters.");
    const explicitArea = args.shoppingArea?.replace(/\s+/g, " ").trim();
    if (explicitArea && explicitArea.length > 80) throw new ConvexError("Keep the shopping area under 80 characters.");
    const newArea = explicitArea || shoppingAreaIn(text);

    let conversationId = args.conversationId;
    if (conversationId) {
      if (!(await getOwnedConversation(ctx, user, conversationId))) throw new ConvexError("Conversation not found.");
      if (newArea) await ctx.db.patch("conversations", conversationId, { shoppingArea: newArea });
    } else {
      const title = text.length > 60 ? `${text.slice(0, 57).trimEnd()}…` : text;
      conversationId = await ctx.db.insert("conversations", { userId: user._id, title, lastMessageAt: Date.now(), shoppingArea: newArea });
    }

    await ctx.db.insert("messages", { conversationId, role: "user", text });
    // Throws if a limit is hit, which rolls back the whole mutation.
    await startRun(ctx, user, conversationId);
    return conversationId;
  },
});

export const rename = mutation({
  args: { conversationId: v.id("conversations"), title: v.string() },
  handler: async (ctx, args) => {
    const conversation = await getOwnedConversation(ctx, await ensureUser(ctx), args.conversationId);
    if (!conversation) throw new ConvexError("Conversation not found.");
    const title = args.title.trim().slice(0, 100);
    if (!title) throw new ConvexError("Give it a name.");
    await ctx.db.patch("conversations", conversation._id, { title });
  },
});

/** Deletes the conversation with its messages, runs, steps and products. An active run stops at its next step. */
export const remove = mutation({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    const conversation = await getOwnedConversation(ctx, await ensureUser(ctx), args.conversationId);
    if (!conversation) throw new ConvexError("Conversation not found.");
    await deleteConversation(ctx, conversation._id);
  },
});

export const deleteCascade = internalMutation({
  args: { conversationId: v.id("conversations") },
  handler: async (ctx, args) => {
    if (await ctx.db.get("conversations", args.conversationId)) await deleteConversation(ctx, args.conversationId);
  },
});
