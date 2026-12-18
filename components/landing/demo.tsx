import { Check, Globe2, MapPin, Store } from "lucide-react";
import { SectionHeading } from "./section-heading";

const steps = [
  "Searching the web for sellers in Accra",
  "Checking seller listings and cedi prices",
  "Preparing your seller links",
];

export function Demo() {
  return (
    <section id="demo" className="relative scroll-mt-16 overflow-x-clip px-6 py-28 sm:py-36">
      <SectionHeading
        title={<>From chat <span className="text-chrome">to seller.</span></>}
        description="See how Simpi turns a shopping request into listings you can open and order from."
      />

      <div data-reveal className="relative mx-auto mt-16 max-w-5xl">
        <div className="absolute -inset-x-10 -top-10 -bottom-10 -z-10 rounded-[3rem] bg-brand-strong/10 blur-3xl" />
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-surface shadow-2xl shadow-black/60">
          <div className="flex items-center justify-between border-b border-white/5 px-5 py-3 text-xs text-muted-foreground">
            <span>Example search</span>
            <span className="flex items-center gap-1.5"><MapPin className="size-3.5 text-brand" /> Accra</span>
          </div>
          <div className="grid lg:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-5 p-5 sm:p-8">
              <p className="ml-auto max-w-[90%] rounded-2xl rounded-br-sm bg-white/10 px-4 py-3 text-sm">
                Find jollof rice with chicken under GH₵200 in Accra.
              </p>
              <ul className="space-y-2.5 rounded-xl border border-white/5 bg-black/20 p-4">
                {steps.map((step) => (
                  <li key={step} className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="grid size-4 shrink-0 place-items-center rounded-full bg-brand/15 text-brand">
                      <Check className="size-2.5" strokeWidth={3} />
                    </span>
                    {step}
                  </li>
                ))}
              </ul>
              <p className="text-sm leading-relaxed">I found a listing within your budget. Check delivery and the final total on the seller’s page.</p>
            </div>
            <div className="border-t border-white/5 bg-black/20 p-5 sm:p-8 lg:border-t-0 lg:border-l">
              <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
                <Globe2 className="size-4 text-brand" /> Seller listings
              </div>
              <div className="space-y-3 rounded-xl border border-white/10 bg-surface p-5">
                <p className="flex items-center gap-2 text-xs text-muted-foreground"><Store className="size-3.5 text-brand" /> jiji.com.gh</p>
                <p className="text-lg font-semibold">Jollof rice with chicken</p>
                <p className="text-sm font-semibold text-brand">GH₵45</p>
                <span className="inline-flex items-center gap-2 rounded-md bg-foreground px-3 py-2 text-xs font-medium text-background">
                  <Globe2 className="size-3.5" /> Open seller page here
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
