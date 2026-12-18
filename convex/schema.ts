import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const runStatus = v.union(
  v.literal("running"),
  v.literal("paused_for_user"),
  v.literal("completed"),
  v.literal("failed"),
  v.literal("cancelled"),
);

export const cartItem = v.object({ productId: v.id("products"), quantity: v.number() });
export const billingInterval = v.union(v.literal("month"), v.literal("year"));
export const paystackCheckout = v.object({
  reference: v.string(),
  planId: v.number(),
  planCode: v.string(),
  interval: billingInterval,
  amount: v.number(),
  currency: v.string(),
  email: v.string(),
  startedAt: v.number(),
  url: v.optional(v.string()),
});
export const paystackSubscription = v.object({
  code: v.string(),
  interval: billingInterval,
  amount: v.number(),
  currency: v.string(),
  statusCheckedAt: v.number(),
});

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    email: v.optional(v.string()),
    plan: v.union(v.literal("free"), v.literal("pro")),
    stripeCustomerId: v.optional(v.string()),
    stripeSubscriptionId: v.optional(v.string()),
    paystackCheckout: v.optional(paystackCheckout),
    paystackSubscription: v.optional(paystackSubscription),
    subscriptionStatus: v.optional(v.string()),
    currentPeriodStart: v.optional(v.number()),
    currentPeriodEnd: v.optional(v.number()),
    browserbaseContextId: v.optional(v.string()),
    // The user's open browser. It stays open between runs until they close it.
    // The live view URL is a credential: only the owner ever receives it.
    browserbaseSessionId: v.optional(v.string()),
    liveViewUrl: v.optional(v.string()),
  })
    .index("by_clerkId", ["clerkId"])
    .index("by_stripeCustomerId", ["stripeCustomerId"])
    .index("by_paystackReference", ["paystackCheckout.reference"])
    .index("by_paystackCode", ["paystackSubscription.code"]),

  conversations: defineTable({
    userId: v.id("users"),
    title: v.string(),
    lastMessageAt: v.number(),
    shoppingArea: v.optional(v.string()),
  }).index("by_user_lastMessageAt", ["userId", "lastMessageAt"]),

  messages: defineTable({
    conversationId: v.id("conversations"),
    role: v.union(v.literal("user"), v.literal("assistant")),
    // Assistant messages start empty and get their reply when the run finishes.
    text: v.optional(v.string()),
    runId: v.optional(v.id("runs")),
    productIds: v.optional(v.array(v.id("products"))),
    bestPickId: v.optional(v.id("products")),
    comparisonIds: v.optional(v.array(v.id("products"))),
    cart: v.optional(v.array(cartItem)),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_run", ["runId"]),

  runs: defineTable({
    conversationId: v.id("conversations"),
    userId: v.id("users"),
    status: runStatus,
    countsTowardQuota: v.boolean(),
    // Set when the user takes control; stays set while they're in control.
    pauseRequested: v.boolean(),
    // The agent's ask when it pauses for help (login, CAPTCHA).
    helpRequest: v.optional(v.string()),
    stepCount: v.number(),
    tokensIn: v.number(),
    tokensOut: v.number(),
    browserSeconds: v.number(),
    error: v.optional(v.string()),
    startedAt: v.number(),
    // When the current action segment started (first start or last hand back).
    segmentStartedAt: v.number(),
    endedAt: v.optional(v.number()),
    // Set when the run adds this product to the cart; otherwise the run searches.
    addToCartProductId: v.optional(v.id("products")),
  })
    .index("by_user_startedAt", ["userId", "startedAt"])
    .index("by_user_counted", ["userId", "countsTowardQuota", "startedAt"])
    .index("by_conversation", ["conversationId"]),

  // The activity feed. A step's time is its _creationTime.
  runSteps: defineTable({
    runId: v.id("runs"),
    kind: v.string(),
    label: v.string(),
  }).index("by_run", ["runId"]),

  // Price snapshots; "price as of" is the _creationTime.
  products: defineTable({
    conversationId: v.id("conversations"),
    runId: v.id("runs"),
    retailer: v.union(v.literal("target"), v.literal("web")),
    retailerProductId: v.string(),
    title: v.string(),
    price: v.union(v.number(), v.null()),
    currency: v.string(),
    imageUrl: v.string(),
    url: v.string(),
    description: v.optional(v.string()),
    rating: v.optional(v.number()),
    reviewCount: v.optional(v.number()),
    specs: v.optional(v.record(v.string(), v.string())),
  })
    .index("by_conversation", ["conversationId"])
    .index("by_run", ["runId"]),
});
