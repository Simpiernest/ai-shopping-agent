"use node";

import Stripe from "stripe";
import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";

function env(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in the Convex environment variables.`);
  return value;
}

const stripe = () => new Stripe(env("STRIPE_SECRET_KEY"));

/** Opens the Stripe Customer Portal for existing Stripe subscriptions. */
export const createPortal = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const user = await ctx.runMutation(internal.users.ensureForBilling, {});
    if (!user.stripeCustomerId || !user.stripeSubscriptionId || user.paystackCode) {
      throw new ConvexError("You don't have a Stripe subscription to manage.");
    }
    const session = await stripe().billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: `${env("SITE_URL")}/settings`,
    });
    return session.url;
  },
});

const SYNC_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
]);

/**
 * Verifies a webhook and re-reads the customer's subscription from Stripe.
 * Syncing current state (not applying event deltas) makes retries and out-of-order events harmless.
 */
export const fulfill = internalAction({
  args: { payload: v.string(), signature: v.string() },
  handler: async (ctx, { payload, signature }) => {
    const event = await stripe().webhooks.constructEventAsync(payload, signature, env("STRIPE_WEBHOOK_SECRET"));
    if (!SYNC_EVENTS.has(event.type)) return;

    const { customer } = event.data.object as { customer?: string | { id: string } | null };
    const customerId = typeof customer === "string" ? customer : customer?.id;
    if (!customerId) return;

    const [sub] = (await stripe().subscriptions.list({ customer: customerId, status: "all", limit: 1 })).data;
    const item = sub?.items.data[0];
    await ctx.runMutation(internal.users.syncSubscription, {
      customerId,
      subscription:
        sub && item
          ? {
              id: sub.id,
              status: sub.status,
              currentPeriodStart: item.current_period_start * 1000,
              currentPeriodEnd: item.current_period_end * 1000,
            }
          : null,
    });
  },
});

export const cancelSubscription = internalAction({
  args: { subscriptionId: v.string() },
  handler: async (_ctx, args) => {
    await stripe().subscriptions.cancel(args.subscriptionId);
  },
});
