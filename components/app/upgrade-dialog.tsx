"use client";

import { useState } from "react";
import { useAction } from "convex/react";
import { Check } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { errorMessage } from "@/lib/convex";
import { formatBillingPrice, usePaystackPlans } from "@/lib/paystack-pricing";
import { cn } from "@/lib/utils";

const features = ["200 agent runs per month", "Location and budget search", "Saved seller listings in chats", "Cancel anytime"];

export function UpgradeDialog({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [yearly, setYearly] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const createCheckout = useAction(api.paystack.createCheckout);
  const { plans, clearPlans } = usePaystackPlans(open);
  const interval = yearly ? "year" : "month";
  const price = plans?.[interval];

  async function continueToCheckout() {
    if (!price || pending) return;
    setPending(true);
    setError(undefined);
    try {
      window.location.assign(await createCheckout({ interval, ...price }));
    } catch (e) {
      setError(errorMessage(e));
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => {
      setOpen(next);
      if (!next) {
        clearPlans();
        setError(undefined);
      }
    }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl font-semibold uppercase tracking-tight">Upgrade to Pro</DialogTitle>
          <DialogDescription>More runs for people who shop with their agent every week.</DialogDescription>
        </DialogHeader>

        <div className="flex w-fit rounded-full border border-white/10 p-1 text-xs font-semibold">
          {[false, true].map((isYearly) => (
            <button
              key={String(isYearly)}
              type="button"
              aria-pressed={yearly === isYearly}
              disabled={pending}
              onClick={() => setYearly(isYearly)}
              className={cn(
                "rounded-full px-4 py-1.5 transition",
                yearly === isYearly ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {isYearly ? "Yearly" : "Monthly"}
            </button>
          ))}
        </div>

        <p className="flex flex-wrap items-baseline gap-2" aria-live="polite">
          {price ? (
            <>
              <span className="font-display text-4xl font-semibold">{formatBillingPrice(price)}</span>
              <span className="text-sm text-muted-foreground">{yearly ? "per year" : "per month"}</span>
            </>
          ) : (
            <span className="text-sm text-muted-foreground">{plans === null ? "Prices are temporarily unavailable." : "Loading prices…"}</span>
          )}
        </p>

        <ul className="space-y-2.5">
          {features.map((feature) => (
            <li key={feature} className="flex items-center gap-3 text-sm">
              <Check className="size-4 text-brand" />
              {feature}
            </li>
          ))}
        </ul>

        <Button size="lg" className="mt-2 h-11 w-full" disabled={!price || pending} onClick={continueToCheckout}>
          {pending ? "Opening checkout…" : "Continue to Paystack"}
        </Button>
        {error && <p className="text-center text-xs text-red-300">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
