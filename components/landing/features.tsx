import { Globe, MapPin, PanelRight, Wallet } from "lucide-react";
import { SectionHeading } from "./section-heading";

const features = [
  {
    icon: Globe,
    title: "Search across sellers",
    body: "Find public listings from shops, marketplaces, restaurants, and delivery services.",
  },
  {
    icon: MapPin,
    title: "Shop your area",
    body: "Enter a city or neighbourhood to focus your search, or start with listings across Ghana.",
  },
  {
    icon: Wallet,
    title: "Set your budget in cedis",
    body: "See which published prices fit your budget. Listings without a confirmed price are marked.",
  },
  {
    icon: PanelRight,
    title: "Browse sellers in Simpi",
    body: "See listing details and product photos when available. Supported seller pages open alongside your chat.",
  },
];

export function Features() {
  return (
    <section id="features" className="scroll-mt-16 px-6 py-28 sm:py-36">
      <SectionHeading
        title={<>Shopping in <span className="text-chrome">Ghana.</span></>}
      />
      <div className="mx-auto mt-16 grid max-w-5xl gap-4 sm:grid-cols-2">
        {features.map(({ icon: Icon, title, body }, i) => (
          <article
            key={title}
            data-reveal
            style={{ "--delay": `${(i % 2) * 120}ms` } as React.CSSProperties}
            className="rounded-2xl border border-white/8 bg-surface p-7"
          >
            <span className="grid size-11 place-items-center rounded-xl border border-white/10 bg-white/5 text-brand">
              <Icon className="size-5" />
            </span>
            <h3 className="mt-6 text-lg font-semibold">{title}</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
