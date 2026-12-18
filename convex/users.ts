import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, query } from "./_generated/server";
import { billingPeriod, canStartPaystackSubscription, effectivePlan, ensureUser, getUsage, getUser, RUN_LIMITS } from "./lib";

/** Plan and usage for the sidebar meter, composer and settings, plus the user's open browser. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getUser(ctx);
    if (user) return { ...(await getUsage(ctx, user)), liveViewUrl: user.liveViewUrl };
    // No row until the first message; show a fresh Free period.
    const now = Date.now();
    return { plan: "free" as const, used: 0, limit: RUN_LIMITS.free, resetsAt: billingPeriod({ _creationTime: now, plan: "free" }, now).end };
  },
});

export const billing = query({
  args: {},
  handler: async (ctx) => {
    const user = await getUser(ctx);
    const plan = user ? effectivePlan(user, Date.now()) : "free";
    return {
      plan,
      hasPaystackSubscription: !!user?.paystackSubscription,
      canUpgrade: plan === "free" && (!user || canStartPaystackSubscription(user)),
    };
  },
});

/** For billing actions: the signed-in user's row, created if needed. */
export const ensureForBilling = internalMutation({
  args: {},
  handler: async (ctx) => {
    const { _id, stripeCustomerId, stripeSubscriptionId, paystackSubscription } = await ensureUser(ctx);
    return { _id, stripeCustomerId, stripeSubscriptionId, paystackCode: paystackSubscription?.code };
  },
});

const PRO_STATUSES = new Set(["active", "trialing", "past_due"]);

/** Mirrors the customer's latest Stripe subscription onto the user. Safe to repeat and to receive out of order. */
export const syncSubscription = internalMutation({
  args: {
    customerId: v.string(),
    subscription: v.union(
      v.null(),
      v.object({ id: v.string(), status: v.string(), currentPeriodStart: v.number(), currentPeriodEnd: v.number() }),
    ),
  },
  handler: async (ctx, { customerId, subscription }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_stripeCustomerId", (q) => q.eq("stripeCustomerId", customerId))
      .unique();
    if (!user || user.paystackSubscription) return;
    await ctx.db.patch("users", user._id, {
      plan: subscription && PRO_STATUSES.has(subscription.status) ? "pro" : "free",
      stripeSubscriptionId: subscription?.id,
      subscriptionStatus: subscription?.status,
      currentPeriodStart: subscription?.currentPeriodStart,
      currentPeriodEnd: subscription?.currentPeriodEnd,
    });
  },
});

/** Clerk `user.deleted`: cancel billing and remove all of the user's data. */
export const deleteAccount = internalMutation({
  args: { clerkId: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_clerkId", (q) => q.eq("clerkId", args.clerkId))
      .unique();
    if (!user) return;
    if (user.stripeSubscriptionId && user.subscriptionStatus !== "canceled") {
      await ctx.scheduler.runAfter(0, internal.stripe.cancelSubscription, { subscriptionId: user.stripeSubscriptionId });
    }
    if (user.paystackSubscription) {
      await ctx.scheduler.runAfter(0, internal.paystack.cancelSubscription, { code: user.paystackSubscription.code });
    }
    if (user.browserbaseSessionId) await ctx.scheduler.runAfter(0, internal.agent.release, { sessionId: user.browserbaseSessionId });
    // ponytail: the Browserbase Context (saved cookies) is left behind; delete it here if that matters.
    const conversations = await ctx.db
      .query("conversations")
      .withIndex("by_user_lastMessageAt", (q) => q.eq("userId", user._id))
      .collect();
    // One transaction per conversation keeps each delete small.
    for (const c of conversations) {
      await ctx.scheduler.runAfter(0, internal.conversations.deleteCascade, { conversationId: c._id });
    }
    await ctx.db.delete("users", user._id);
  },
});
