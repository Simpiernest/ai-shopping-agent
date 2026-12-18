"use node";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { ConvexError, v } from "convex/values";
import { z } from "zod";
import { internal } from "./_generated/api";
import { action, internalAction, type ActionCtx } from "./_generated/server";
import { addMonths } from "./lib";
import { billingInterval } from "./schema";

type Interval = "month" | "year";
type Price = { amount: number; currency: string };
type PaidPeriod = { start: number; end: number };

const priceSchema = z.object({ amount: z.number().int().positive(), currency: z.string().regex(/^[A-Z]{3}$/) });
const planSchema = priceSchema.extend({ id: z.number(), plan_code: z.string(), interval: z.string() });
const subscriptionSchema = z.object({
  subscription_code: z.string(),
  status: z.string(),
  email_token: z.string(),
  createdAt: z.string(),
  next_payment_date: z.string().nullish(),
  customer: z.object({ id: z.number() }),
  plan: z.object({ id: z.number() }),
});
const transactionSchema = z.object({
  reference: z.string(),
  status: z.string(),
  amount: z.number(),
  currency: z.string(),
  paid_at: z.string().nullish(),
  customer: z.object({ id: z.number(), email: z.string() }).nullish(),
});

function setting(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in the Convex environment variables.`);
  return value;
}

async function paystack<S extends z.ZodType>(path: string, schema: S, body?: Record<string, unknown>): Promise<z.output<S>> {
  const response = await fetch(`https://api.paystack.co${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${setting("PAYSTACK_SECRET_KEY")}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Paystack API returned HTTP ${response.status}.`);
  const { data } = z.object({ status: z.literal(true), data: z.unknown().optional() }).parse(await response.json());
  return schema.parse(data);
}

async function loadPlan(interval: Interval) {
  const code = setting(interval === "month" ? "PAYSTACK_PLAN_MONTHLY" : "PAYSTACK_PLAN_YEARLY");
  const plan = await paystack(`/plan/${encodeURIComponent(code)}`, planSchema);
  if (plan.plan_code !== code || plan.interval !== (interval === "month" ? "monthly" : "annually")) {
    throw new Error(`The Paystack ${interval === "month" ? "monthly" : "yearly"} plan is misconfigured.`);
  }
  return plan;
}

export const getPlans = action({
  args: {},
  handler: async (): Promise<Record<Interval, Price> | null> => {
    if (!process.env.PAYSTACK_SECRET_KEY || !process.env.PAYSTACK_PLAN_MONTHLY || !process.env.PAYSTACK_PLAN_YEARLY) return null;
    const [month, year] = await Promise.all([loadPlan("month"), loadPlan("year")]);
    return { month: priceSchema.parse(month), year: priceSchema.parse(year) };
  },
});

function hostedUrl(url: string, host: string) {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.host !== host || parsed.username || parsed.password) {
    throw new Error("Paystack returned an unexpected redirect URL.");
  }
  return url;
}

export const createCheckout = action({
  args: { interval: billingInterval, amount: v.number(), currency: v.string() },
  handler: async (ctx, quote): Promise<string> => {
    const user = await ctx.auth.getUserIdentity();
    if (!user) throw new ConvexError("You're not signed in.");
    if (!user.email) throw new ConvexError("Your sign-in session needs an email address to start checkout.");
    const plan = await loadPlan(quote.interval);
    if (quote.amount !== plan.amount || quote.currency !== plan.currency) {
      throw new ConvexError("The price changed. Reopen the upgrade dialog to see the current price.");
    }
    const settings = new URL("/settings", setting("SITE_URL")).href;
    const checkout = {
      reference: `simpi-${randomUUID()}`,
      planId: plan.id,
      planCode: plan.plan_code,
      interval: quote.interval,
      amount: plan.amount,
      currency: plan.currency,
      email: user.email,
      startedAt: Date.now(),
    };
    let reserved = await ctx.runMutation(internal.paystackState.reserveCheckout, { checkout });
    if (reserved.url) {
      const transaction = await verifyTransaction(reserved.reference);
      if (transaction.status === "success") throw new ConvexError("Payment received. Your upgrade is being confirmed.");
      if (["abandoned", "failed", "reversed"].includes(transaction.status)) {
        await ctx.runMutation(internal.paystackState.setCheckoutUrl, { reference: reserved.reference });
        reserved = await ctx.runMutation(internal.paystackState.reserveCheckout, { checkout });
      }
    }
    if (reserved.url) {
      if (reserved.planCode !== checkout.planCode || reserved.amount !== checkout.amount || reserved.currency !== checkout.currency) {
        throw new ConvexError("You already have a checkout open for another price. Close it in Paystack before starting a new one.");
      }
      return reserved.url;
    }

    try {
      const session = await paystack("/transaction/initialize", z.object({ authorization_url: z.string(), reference: z.string() }), {
        email: reserved.email,
        reference: reserved.reference,
        plan: reserved.planCode,
        amount: String(reserved.amount),
        currency: reserved.currency,
        channels: ["card"],
        callback_url: settings,
        metadata: JSON.stringify({ cancel_action: settings }),
      });
      if (session.reference !== reserved.reference) throw new Error("Paystack returned a different checkout reference.");
      const url = hostedUrl(session.authorization_url, "checkout.paystack.com");
      const saved = await ctx.runMutation(internal.paystackState.setCheckoutUrl, { reference: reserved.reference, url });
      if (!saved) throw new Error("Checkout reservation was lost.");
      return url;
    } catch (error) {
      await ctx.runMutation(internal.paystackState.setCheckoutUrl, { reference: reserved.reference });
      throw error;
    }
  },
});

export const createPortal = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    const { paystackCode } = await ctx.runMutation(internal.users.ensureForBilling, {});
    if (!paystackCode) throw new ConvexError("You don't have a Paystack subscription to manage.");
    const { link } = await paystack(`/subscription/${encodeURIComponent(paystackCode)}/manage/link`, z.object({ link: z.string() }));
    return hostedUrl(link, "paystack.com");
  },
});

function verifyTransaction(reference: string) {
  return paystack(`/transaction/verify/${encodeURIComponent(reference)}`, transactionSchema);
}

function fetchSubscription(code: string) {
  return paystack(`/subscription/${encodeURIComponent(code)}`, subscriptionSchema);
}

function paidStart(transaction: z.infer<typeof transactionSchema>, reference: string, price: Price) {
  const start = Date.parse(transaction.paid_at ?? "");
  if (transaction.status !== "success" || transaction.reference !== reference || !Number.isFinite(start) ||
    transaction.amount !== price.amount || transaction.currency !== price.currency) {
    throw new Error("Paystack payment did not match the expected charge.");
  }
  return start;
}

async function activateCheckout(ctx: ActionCtx, reference: string) {
  const checkout = await ctx.runQuery(internal.paystackState.pendingCheckout, { reference });
  if (!checkout) return;
  const transaction = await verifyTransaction(reference);
  const start = paidStart(transaction, reference, checkout);
  const customer = transaction.customer;
  if (!customer || customer.email.toLowerCase() !== checkout.email.toLowerCase()) {
    throw new Error("Paystack customer did not match the checkout.");
  }
  const params = new URLSearchParams({ customer: String(customer.id), plan: String(checkout.planId), perPage: "10" });
  const subscriptions = await paystack(`/subscription?${params}`, z.array(subscriptionSchema.omit({ email_token: true })));
  const subscription = subscriptions.find(item =>
    item.customer.id === customer.id && item.plan.id === checkout.planId &&
    Math.abs(Date.parse(item.createdAt) - start) < 15 * 60_000,
  );
  if (!subscription) throw new Error("Paystack has not returned the new subscription yet.");
  const next = Date.parse(subscription.next_payment_date ?? "");
  const end = next > start ? next : addMonths(start, checkout.interval === "month" ? 1 : 12);
  await ctx.runMutation(internal.paystackState.activate, {
    reference,
    subscription: {
      code: subscription.subscription_code, interval: checkout.interval, amount: checkout.amount,
      currency: checkout.currency, statusCheckedAt: Date.now(),
    },
    status: subscription.status,
    start,
    end,
  });
}

function matchesSignature(expected: Buffer, hex: string) {
  return /^[0-9a-f]{128}$/i.test(hex) && timingSafeEqual(expected, Buffer.from(hex, "hex"));
}

function validSignature(raw: Buffer, signature: string | undefined, legacy: string | undefined) {
  const webhookSecret = process.env.PAYSTACK_WEBHOOK_SIGNING_SECRET;
  if (!webhookSecret) {
    return !!legacy && matchesSignature(createHmac("sha512", setting("PAYSTACK_SECRET_KEY")).update(raw).digest(), legacy);
  }
  const parts = (signature ?? "").split(",").map(part => part.trim());
  const timestamps = parts.filter(part => /^t=\d+$/.test(part)).map(part => part.slice(2));
  const [timestamp] = timestamps;
  if (timestamps.length !== 1 || Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300) return false;
  const expected = createHmac("sha512", webhookSecret).update(`${timestamp}.`).update(raw).digest();
  return parts.some(part => /^v1=whk_[^:]+:/.test(part) && matchesSignature(expected, part.slice(part.indexOf(":") + 1)));
}

const eventSchema = z.object({ event: z.string(), data: z.unknown() });
const invoiceSchema = z.object({
  subscription: z.object({ subscription_code: z.string() }),
  paid: z.union([z.boolean(), z.number()]).optional(),
  transaction: z.object({ reference: z.string(), status: z.string() }).nullish(),
});
const subscriptionEventSchema = z.object({ subscription_code: z.string() });

export const fulfill = internalAction({
  args: { payload: v.bytes(), signature: v.optional(v.string()), legacySignature: v.optional(v.string()) },
  handler: async (ctx, { payload, signature, legacySignature }): Promise<boolean> => {
    const raw = Buffer.from(payload);
    if (!validSignature(raw, signature, legacySignature)) return false;
    const { event, data } = eventSchema.parse(JSON.parse(raw.toString("utf8")));
    if (event === "charge.success") {
      await activateCheckout(ctx, z.object({ reference: z.string() }).parse(data).reference);
    } else if (event === "invoice.update" || event === "invoice.payment_failed") {
      const invoice = invoiceSchema.parse(data);
      const code = invoice.subscription.subscription_code;
      const stored = await ctx.runQuery(internal.paystackState.subscription, { code });
      if (!stored) return true;
      let paid: PaidPeriod | undefined;
      const checkedAt = Date.now();
      const subscription = await fetchSubscription(code);
      if (event === "invoice.update" && invoice.paid && invoice.transaction?.status === "success") {
        const { reference } = invoice.transaction;
        const charge = await verifyTransaction(reference);
        if (charge.customer?.id !== subscription.customer.id) throw new Error("Paystack invoice customer mismatch.");
        const start = paidStart(charge, reference, stored);
        const expectedEnd = addMonths(start, stored.interval === "month" ? 1 : 12);
        const nextPayment = Date.parse(subscription.next_payment_date ?? "");
        const end = nextPayment > start && Math.abs(nextPayment - expectedEnd) < 4 * 86_400_000 ? nextPayment : expectedEnd;
        paid = { start, end };
      }
      await ctx.runMutation(internal.paystackState.sync, { code, status: subscription.status, checkedAt, paid });
    } else if (event === "subscription.not_renew" || event === "subscription.disable") {
      const { subscription_code: code } = subscriptionEventSchema.parse(data);
      if (!(await ctx.runQuery(internal.paystackState.subscription, { code }))) return true;
      const checkedAt = Date.now();
      const subscription = await fetchSubscription(code);
      await ctx.runMutation(internal.paystackState.sync, { code, status: subscription.status, checkedAt });
    }
    return true;
  },
});

export const cancelSubscription = internalAction({
  args: { code: v.string(), attempt: v.optional(v.number()) },
  handler: async (ctx, { code, attempt = 0 }): Promise<void> => {
    try {
      const subscription = await fetchSubscription(code);
      if (["active", "attention"].includes(subscription.status)) {
        await paystack("/subscription/disable", z.unknown().optional(), { code, token: subscription.email_token });
      }
    } catch (error) {
      if (attempt >= 5) throw error;
      await ctx.scheduler.runAfter(30_000 * 2 ** attempt, internal.paystack.cancelSubscription, { code, attempt: attempt + 1 });
    }
  },
});
