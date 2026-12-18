import type { Metadata } from "next";
import { Faq } from "@/components/landing/faq";
import { FinalCta } from "@/components/landing/final-cta";
import { PageShell } from "@/components/landing/page-shell";
import { Pricing } from "@/components/landing/pricing";

export const metadata: Metadata = {
  title: "Pricing — Simpi",
  description: "Start free with 10 agent runs a month. Upgrade to Pro for 200 runs.",
};

export default function PricingPage() {
  return (
    <PageShell>
      <div className="pt-16">
        <Pricing />
      </div>
      <Faq />
      <FinalCta />
    </PageShell>
  );
}
