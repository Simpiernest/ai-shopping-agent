import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

export const RUN_LIMITS = { free: 10, pro: 200 } as const;
const CLOSED_PAYSTACK_SUBSCRIPTIONS = new Set(["non-renewing", "cancelled", "canceled", "completed", "complete"]);

export function canStartPaystackSubscription(user: Pick<Doc<"users">, "paystackSubscription" | "subscriptionStatus">) {
  return !user.paystackSubscription || CLOSED_PAYSTACK_SUBSCRIPTIONS.has(user.subscriptionStatus ?? "");
}

export function effectivePlan(user: Doc<"users">, now: number) {
  return user.paystackSubscription && (user.currentPeriodEnd ?? 0) <= now ? "free" : user.plan;
}

const RUNS_PER_HOUR = 20;
// Convex kills actions after 10 minutes; a run still "running" past this lost its action.
export const SEGMENT_TIMEOUT_MS = 11 * 60 * 1000;

export type ConversationStatus = "idle" | "running" | "paused" | "failed";
/**
 * asleep: no browser · idle: browser open, agent not working (the user can use it) ·
 * agent: agent is driving · waiting: agent needs the user · user: user took control mid-run
 */
export type BrowserState = "asleep" | "idle" | "agent" | "waiting" | "user";

export async function getUser(ctx: QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_clerkId", (q) => q.eq("clerkId", identity.subject))
    .unique();
}

/** The signed-in user's row, created on first use. */
export async function ensureUser(ctx: MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new ConvexError("You're not signed in.");
  const existing = await getUser(ctx);
  if (existing) return existing;
  const id = await ctx.db.insert("users", { clerkId: identity.subject, email: identity.email, plan: "free" });
  return (await ctx.db.get("users", id))!;
}

/** Accepts any string (e.g. from the URL) and returns the conversation only if the user owns it. */
export async function getOwnedConversation(ctx: QueryCtx, user: Doc<"users"> | null, id: string) {
  const conversationId = ctx.db.normalizeId("conversations", id);
  const conversation = conversationId && (await ctx.db.get("conversations", conversationId));
  return user && conversation && conversation.userId === user._id ? conversation : null;
}

export async function requireOwnedRun(ctx: MutationCtx, runId: Id<"runs">) {
  const user = await ensureUser(ctx);
  const run = await ctx.db.get("runs", runId);
  if (!run || run.userId !== user._id) throw new ConvexError("Run not found.");
  return run;
}

/** Add calendar months, clamped to the month's last day (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(ts: number, months: number) {
  const d = new Date(ts);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d.getTime();
}

/**
 * The monthly quota window. Pro is anchored on the billing period (so yearly plans still get
 * monthly runs); Free restarts monthly from signup.
 */
export function billingPeriod(user: Pick<Doc<"users">, "_creationTime" | "plan" | "currentPeriodStart">, now: number) {
  const anchor = user.plan === "pro" && user.currentPeriodStart ? user.currentPeriodStart : user._creationTime;
  const a = new Date(anchor);
  const n = new Date(now);
  let months = (n.getUTCFullYear() - a.getUTCFullYear()) * 12 + n.getUTCMonth() - a.getUTCMonth();
  if (addMonths(anchor, months) > now) months--;
  return { start: addMonths(anchor, months), end: addMonths(anchor, months + 1) };
}

export async function getUsage(ctx: QueryCtx, user: Doc<"users">) {
  const now = Date.now();
  const plan = effectivePlan(user, now);
  const period = billingPeriod({ ...user, plan }, now);
  const counted = await ctx.db
    .query("runs")
    .withIndex("by_user_counted", (q) =>
      q.eq("userId", user._id).eq("countsTowardQuota", true).gte("startedAt", period.start),
    )
    .collect();
  return { plan, used: counted.length, limit: RUN_LIMITS[plan], resetsAt: period.end };
}

/** Checks the limits, then creates the run and its (empty) assistant message and starts the agent. */
export async function startRun(
  ctx: MutationCtx,
  user: Doc<"users">,
  conversationId: Id<"conversations">,
  addToCartProductId?: Id<"products">,
) {
  // Only one run can be active at a time, so the active one is always the latest.
  const latest = await ctx.db
    .query("runs")
    .withIndex("by_user_startedAt", (q) => q.eq("userId", user._id))
    .order("desc")
    .first();
  if (latest?.status === "running") {
    throw new ConvexError("Your agent is already working. Stop it or wait for it to finish.");
  }
  // A new message replaces a run that's waiting on the user.
  if (latest?.status === "paused_for_user") await finishRun(ctx, latest, "cancelled");

  const usage = await getUsage(ctx, user);
  if (usage.used >= usage.limit) throw new ConvexError(`You've used all ${usage.limit} runs for this period.`);

  const now = Date.now();
  const lastHour = await ctx.db
    .query("runs")
    .withIndex("by_user_startedAt", (q) => q.eq("userId", user._id).gte("startedAt", now - 60 * 60 * 1000))
    .take(RUNS_PER_HOUR);
  if (lastHour.length >= RUNS_PER_HOUR) throw new ConvexError("That's a lot of runs in an hour. Try again in a few minutes.");

  const runId = await ctx.db.insert("runs", {
    conversationId,
    userId: user._id,
    status: "running",
    countsTowardQuota: false,
    pauseRequested: false,
    stepCount: 0,
    tokensIn: 0,
    tokensOut: 0,
    browserSeconds: 0,
    startedAt: now,
    segmentStartedAt: now,
    addToCartProductId,
  });
  await ctx.db.insert("messages", { conversationId, role: "assistant", runId });
  await ctx.db.patch("conversations", conversationId, { lastMessageAt: now });
  await startSegment(ctx, runId, now);
  return runId;
}

/** Runs one agent action segment, with a watchdog in case the action dies without finishing the run. */
export async function startSegment(ctx: MutationCtx, runId: Id<"runs">, segmentStartedAt: number) {
  await ctx.scheduler.runAfter(0, internal.agent.runSegment, { runId });
  await ctx.scheduler.runAfter(SEGMENT_TIMEOUT_MS, internal.runs.expire, { runId, segmentStartedAt });
}

/**
 * Ends a run. Quota rules: a run counts only if the agent used the browser,
 * and a failure is refunded unless it already produced products.
 */
export async function finishRun(
  ctx: MutationCtx,
  run: Doc<"runs">,
  status: "completed" | "failed" | "cancelled",
  error?: string,
) {
  const browsed = run.stepCount > 0;
  const hasProducts = (await ctx.db.query("products").withIndex("by_run", (q) => q.eq("runId", run._id)).first()) !== null;
  const countsTowardQuota = status === "failed" ? hasProducts : browsed;
  await ctx.db.patch("runs", run._id, {
    status,
    countsTowardQuota,
    pauseRequested: false,
    helpRequest: undefined,
    error,
    endedAt: Date.now(),
  });
}

export function conversationStatus(run: Doc<"runs"> | null | undefined): ConversationStatus {
  if (run?.status === "running") return "running";
  if (run?.status === "paused_for_user") return "paused";
  if (run?.status === "failed") return "failed";
  return "idle";
}

export function browserState(run: Doc<"runs"> | null | undefined, browserOpen: boolean): BrowserState {
  if (run?.status === "running") return run.pauseRequested ? "user" : "agent";
  if (run?.status === "paused_for_user") return run.pauseRequested ? "user" : "waiting";
  return browserOpen ? "idle" : "asleep";
}

/** Deletes a conversation and everything in it. */
export async function deleteConversation(ctx: MutationCtx, conversationId: Id<"conversations">) {
  // ponytail: one transaction per conversation; batch via the scheduler if conversations grow past a few thousand rows.
  const runs = await ctx.db.query("runs").withIndex("by_conversation", (q) => q.eq("conversationId", conversationId)).collect();
  for (const run of runs) {
    const steps = await ctx.db.query("runSteps").withIndex("by_run", (q) => q.eq("runId", run._id)).collect();
    for (const step of steps) await ctx.db.delete("runSteps", step._id);
    await ctx.db.delete("runs", run._id);
  }
  const messages = await ctx.db.query("messages").withIndex("by_conversation", (q) => q.eq("conversationId", conversationId)).collect();
  for (const message of messages) await ctx.db.delete("messages", message._id);
  const products = await ctx.db.query("products").withIndex("by_conversation", (q) => q.eq("conversationId", conversationId)).collect();
  for (const product of products) await ctx.db.delete("products", product._id);
  await ctx.db.delete("conversations", conversationId);
}
