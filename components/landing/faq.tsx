import { Plus } from "lucide-react";
import { SectionHeading } from "./section-heading";

const faqs = [
  {
    q: "What can the agent actually do?",
    a: "Simpi searches public listings for the item you describe. It uses the area you enter and prioritises listings with cedi prices within your budget.",
  },
  {
    q: "Which stores are supported?",
    a: "Results can include Ghanaian shops, restaurant menus, delivery platforms, and marketplaces. Coverage depends on the public listings available for your item and area.",
  },
  {
    q: "How do I place an order?",
    a: "Select a listing and choose Continue on seller site to open the seller’s page in the same tab. Use your browser’s Back button to return to the listing.",
  },
  {
    q: "Where do I enter my delivery and payment details?",
    a: "Enter those details on the seller’s own checkout page.",
  },
  {
    q: "What counts as an agent run?",
    a: "A request that starts browsing uses a run. Searches that fail without results are free.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Manage or cancel your plan from settings in a couple of clicks. You keep Pro until the end of your billing period.",
  },
];

export function Faq() {
  return (
    <section id="faq" className="scroll-mt-16 px-6 py-28 sm:py-36">
      <SectionHeading title="Questions, answered." />

      <div data-reveal className="mx-auto mt-14 max-w-3xl divide-y divide-white/8 border-y border-white/8">
        {faqs.map(({ q, a }) => (
          <details key={q} name="faq" className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-left text-base font-medium transition-colors hover:text-brand [&::-webkit-details-marker]:hidden">
              {q}
              <Plus className="size-4 shrink-0 text-muted-foreground transition-transform duration-300 group-open:rotate-45" />
            </summary>
            <p className="-mt-1 pb-6 pr-10 text-sm leading-relaxed text-muted-foreground">{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
