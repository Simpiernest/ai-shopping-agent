import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { canStartPaystackSubscription, effectivePlan, ensureUser } from "./lib";
import { paystackCheckout, paystackSubscription } from "./schema";

export const reserveCheckout = internalMutation({
  args: { checkout: paystackCheckout },
  handler: async (ctx, { checkout }) => {
    const user = await ensureUser(ctx);
    const now = Date.now();
    if (effectivePlan(user, now) === "pro") {
      throw new ConvexError("You're already on Pro.");
    }
    if (!canStartPaystackSubscription(user)) {
      throw new ConvexError("Manage your existing subscription in Settings before starting another one.");
    }
    const pending = user.paystackCheckout;
    if (pending?.url) return pending;
    if (pending && now - pending.startedAt < 60_000) {
      throw new ConvexError("Checkout is already opening. Try again in a moment.");
    }
    await ctx.db.patch("users", user._id, { paystackCheckout: checkout });
    return checkout;
  },
});

export const setCheckoutUrl = internalMutation({
  args: { reference: v.string(), url: v.optional(v.string()) },
  handler: async (ctx, { reference, url }) => {
    const user = await ctx.db.query("users").withIndex("by_paystackReference", q =>
      q.eq("paystackCheckout.reference", reference),
    ).unique();
    if (!user?.paystackCheckout) return false;
    await ctx.db.patch("users", user._id, { paystackCheckout: url ? { ...user.paystackCheckout, url } : undefined });
    return true;
  },
});

export const pendingCheckout = internalQuery({
  args: { reference: v.string() },
  handler: async (ctx, { reference }) => {
    const user = await ctx.db.query("users").withIndex("by_paystackReference", q =>
      q.eq("paystackCheckout.reference", reference),
    ).unique();
    return user?.paystackCheckout ?? null;
  },
});

export const subscription = internalQuery({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const user = await ctx.db.query("users").withIndex("by_paystackCode", q =>
      q.eq("paystackSubscription.code", code),
    ).unique();
    return user?.paystackSubscription ?? null;
  },
});

const paidPeriod = { start: v.number(), end: v.number() };

async function recordPaidPeriod(ctx: MutationCtx, user: Doc<"users">, code: string, start: number, end: number) {
  await ctx.db.patch("users", user._id, {
    plan: end > Date.now() ? "pro" : "free",
    currentPeriodStart: start,
    currentPeriodEnd: end,
  });
  if (end > Date.now()) await ctx.scheduler.runAt(end, internal.paystackState.expire, { code, end });
}

export const activate = internalMutation({
  args: { reference: v.string(), subscription: paystackSubscription, status: v.string(), ...paidPeriod },
  handler: async (ctx, { reference, subscription, status, start, end }) => {
    const user = await ctx.db.query("users").withIndex("by_paystackReference", q =>
      q.eq("paystackCheckout.reference", reference),
    ).unique();
    if (!user) return false;
    const owner = await ctx.db.query("users").withIndex("by_paystackCode", q =>
      q.eq("paystackSubscription.code", subscription.code),
    ).unique();
    if (owner && owner._id !== user._id) throw new Error("Paystack subscription already linked.");
    await ctx.db.patch("users", user._id, { paystackCheckout: undefined, paystackSubscription: subscription, subscriptionStatus: status });
    await recordPaidPeriod(ctx, user, subscription.code, start, end);
    return true;
  },
});

export const sync = internalMutation({
  args: { code: v.string(), status: v.string(), checkedAt: v.number(), paid: v.optional(v.object(paidPeriod)) },
  handler: async (ctx, { code, status, checkedAt, paid }) => {
    const user = await ctx.db.query("users").withIndex("by_paystackCode", q =>
      q.eq("paystackSubscription.code", code),
    ).unique();
    if (!user?.paystackSubscription) return;
    if (checkedAt >= user.paystackSubscription.statusCheckedAt) {
      await ctx.db.patch("users", user._id, {
        subscriptionStatus: status,
        paystackSubscription: { ...user.paystackSubscription, statusCheckedAt: checkedAt },
      });
    }
    if (paid && paid.end > (user.currentPeriodEnd ?? 0)) {
      await recordPaidPeriod(ctx, user, code, paid.start, paid.end);
    }
  },
});

export const expire = internalMutation({
  args: { code: v.string(), end: v.number() },
  handler: async (ctx, { code, end }) => {
    const user = await ctx.db.query("users").withIndex("by_paystackCode", q =>
      q.eq("paystackSubscription.code", code),
    ).unique();
    if (user?.currentPeriodEnd === end && end <= Date.now()) {
      await ctx.db.patch("users", user._id, { plan: "free" });
    }
  },
});
