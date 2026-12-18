import type { Metadata } from "next";
import { LegalPage } from "@/components/landing/legal-page";

export const metadata: Metadata = { title: "Privacy — Simpi" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy"
      updated="November 28, 2026"
      sections={[
        {
          heading: "What we store",
          body: "Your account details, your conversations with your agent, and the products it found for you. Payments are handled by our payment provider; we never see your card details.",
        },
        {
          heading: "Shopping searches",
          body: "Simpi uses your shopping request and the area you provide to search public listings. Enter merchant sign-in, delivery, and payment details on the seller’s own website.",
        },
        {
          heading: "Deleting your data",
          body: "Deleting your account removes your conversations, your saved browser profile and your account details.",
        },
      ]}
    />
  );
}
