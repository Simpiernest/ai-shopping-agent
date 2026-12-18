"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { formatBillingPrice, usePaystackPlans } from "@/lib/paystack-pricing";
import { SectionHeading } from "./section-heading";

const freeFeatures = ["10 agent runs per month", "Location and budget search", "Direct links to sellers", "Conversation history"];
const proFeatures = ["200 agent runs per month", "Everything in Free", "Monthly or yearly billing", "Cancel anytime"];

export function Pricing() {
  const { plans } = usePaystackPlans();
  return (
    // `group` + :has() lets the billing toggle switch prices without any JavaScript.
    <section id="pricing" className="group scroll-mt-16 border-y border-white/5 bg-surface/50 px-6 py-28 sm:py-36">
      <SectionHeading
        title={
          <>
            Simple pricing. <span className="text-chrome">Start free.</span>
          </>
        }
        description="Try it with free runs every month. Upgrade when your agent becomes part of how you shop."
      />

      <fieldset data-reveal className="mx-auto mt-12 flex w-fit rounded-full border border-white/10 p-1 text-xs font-semibold uppercase tracking-[0.16em]">
        <legend className="sr-only">Billing period</legend>
        <label className="cursor-pointer rounded-full px-5 py-2 text-muted-foreground transition has-checked:bg-foreground has-checked:text-background">
          <input type="radio" name="billing" id="monthly" className="sr-only" defaultChecked />
          Monthly
        </label>
        <label className="cursor-pointer rounded-full px-5 py-2 text-muted-foreground transition has-checked:bg-foreground has-checked:text-background">
          <input type="radio" name="billing" id="yearly" className="sr-only" />
          Yearly
        </label>
      </fieldset>

      <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
        <article data-reveal className="flex flex-col rounded-2xl border border-white/8 bg-background p-8">
          <h3 className="font-display text-sm font-semibold uppercase tracking-[0.3em] text-muted-foreground">Free</h3>
          <p className="mt-5 flex items-baseline gap-2">
            <span className="font-display text-5xl font-semibold">0</span>
            <span className="text-sm text-muted-foreground">forever</span>
          </p>
          <p className="mt-3 text-sm text-muted-foreground">For trying your agent on everyday finds.</p>
          <FeatureList items={freeFeatures} />
          <Link
            href="/sign-up"
            className="mt-10 rounded-md border border-white/15 py-3.5 text-center text-xs font-semibold uppercase tracking-[0.18em] transition hover:border-white/40 hover:bg-white/5"
          >
            Start for free
          </Link>
        </article>

        <article
          data-reveal
          style={{ "--delay": "120ms" } as React.CSSProperties}
          className="relative flex flex-col overflow-hidden rounded-2xl border border-brand/40 bg-background p-8 shadow-[0_0_80px_-30px] shadow-brand"
        >
          <div className="pointer-events-none absolute -top-32 -right-20 size-72 rounded-full bg-brand/15 blur-3xl" />
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold uppercase tracking-[0.3em] text-brand">Pro</h3>
            <span className="rounded-full border border-brand/40 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-brand">
              Most popular
            </span>
          </div>
          <p className="mt-5 flex flex-wrap items-baseline gap-2" aria-live="polite">
            {plans ? (
              <>
                <span className="font-display text-4xl font-semibold group-has-[#yearly:checked]:hidden">{formatBillingPrice(plans.month)}</span>
                <span className="hidden font-display text-4xl font-semibold group-has-[#yearly:checked]:inline">{formatBillingPrice(plans.year)}</span>
                <span className="text-sm text-muted-foreground group-has-[#yearly:checked]:hidden">per month</span>
                <span className="hidden text-sm text-muted-foreground group-has-[#yearly:checked]:inline">per year</span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">{plans === null ? "Prices are temporarily unavailable." : "Loading prices…"}</span>
            )}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">For people who’d rather never scroll a results page again.</p>
          <FeatureList items={proFeatures} />
          <Link
            href="/sign-up"
            className="mt-10 rounded-md bg-foreground py-3.5 text-center text-xs font-semibold uppercase tracking-[0.18em] text-background transition hover:bg-white hover:shadow-[0_0_40px_-8px] hover:shadow-brand/60"
          >
            Upgrade to Pro
          </Link>
        </article>
      </div>
    </section>
  );
}

function FeatureList({ items }: { items: string[] }) {
  return (
    <ul className="mt-8 space-y-3.5 border-t border-white/5 pt-8">
      {items.map((item) => (
        <li key={item} className="flex items-center gap-3 text-sm">
          <Check className="size-4 shrink-0 text-brand" />
          {item}
        </li>
      ))}
    </ul>
  );
}
