import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";

export const metadata: Metadata = { title: "Terms — Simpi" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      updated="November 28, 2026"
      sections={[
        {
          heading: "What Simpi does",
          body: "Simpi searches public seller listings using your shopping request, area, and budget. You complete purchases directly on the seller’s website.",
        },
        {
          heading: "Your responsibilities",
          body: "You’re responsible for reviewing what your agent finds and for every purchase you make. Product details and prices come from the store at the time they were read and may change.",
        },
        {
          heading: "Plans and billing",
          body: "The Free plan includes a monthly number of agent runs. Pro is billed monthly or yearly through our payment provider and can be cancelled anytime; you keep Pro until the end of the paid period.",
        },
        {
          heading: "Fair use",
          body: "Don’t use Simpi to overload stores, get around their protections, or break their terms. We may limit or suspend accounts that do.",
        },
      ]}
    />
  );
}
