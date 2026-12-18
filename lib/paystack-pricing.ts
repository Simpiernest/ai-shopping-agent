"use client";

import { useEffect, useState } from "react";
import { useAction } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";

type Plans = FunctionReturnType<typeof api.paystack.getPlans>;

export function usePaystackPlans(enabled = true) {
  const [plans, setPlans] = useState<Plans | undefined>();
  const getPlans = useAction(api.paystack.getPlans);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void getPlans({}).then(
      result => { if (active) setPlans(result); },
      () => { if (active) setPlans(null); },
    );
    return () => { active = false; };
  }, [enabled, getPlans]);
  return { plans, clearPlans: () => setPlans(undefined) };
}

export function formatBillingPrice({ amount, currency }: { amount: number; currency: string }) {
  const format = new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "code" });
  const decimals = format.resolvedOptions().maximumFractionDigits ?? 0;
  return format.format(amount / 10 ** decimals);
}
