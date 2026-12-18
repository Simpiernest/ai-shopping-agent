import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import heroImage from "@/public/images/hero.png";
import headphonesBlack from "@/public/images/headphones-black.png";

export function Hero() {
  return (
    <section className="relative isolate flex min-h-[760px] flex-col overflow-hidden lg:h-svh">
      {/* Background: still image for instant paint, looping video on top once it loads. */}
      <div className="absolute inset-0 -z-10">
        <Image
          src={heroImage}
          alt=""
          fill
          fetchPriority="high"
          placeholder="blur"
          sizes="100vw"
          className="object-cover object-[72%_center]"
        />
        <video
          className="absolute inset-0 size-full object-cover object-[72%_center]"
          src="/videos/hero.mp4"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          aria-hidden
        />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/70 to-transparent lg:via-background/40" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-background to-transparent" />
      </div>

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-6 pt-28 pb-16">
        <div className="max-w-2xl">
          <h1 className="font-display text-5xl leading-[0.95] font-semibold uppercase tracking-tight sm:text-7xl xl:text-[5.5rem]">
            <span className="animate-fade-up block [animation-delay:250ms]">Meet your</span>
            <span className="animate-fade-up text-chrome block [animation-delay:400ms]">
              shopping agent.
            </span>
          </h1>
          <p className="animate-fade-up mt-7 max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg [animation-delay:550ms]">
            Tell Simpi what you want and how much you can spend. Search Ghanaian sellers for
            food, clothing, and more, then order on the seller’s website.
          </p>
          <div className="animate-fade-up mt-10 flex flex-wrap gap-4 [animation-delay:700ms]">
            <Link
              href="/sign-up"
              className="group flex items-center gap-3 rounded-md bg-foreground px-6 py-3.5 text-[13px] font-semibold uppercase tracking-[0.16em] text-background transition hover:bg-white hover:shadow-[0_0_40px_-8px] hover:shadow-brand/60"
            >
              Start for free
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <a
              href="#demo"
              className="flex items-center gap-3 rounded-md border border-white/15 px-6 py-3.5 text-[13px] font-semibold uppercase tracking-[0.16em] backdrop-blur transition hover:border-white/40 hover:bg-white/5"
            >
              <span className="grid size-5 place-items-center rounded-full border border-white/40">
                <Play className="size-2.5 fill-current" />
              </span>
              See it in action
            </a>
          </div>
        </div>
      </div>

      {/* Floating result card over the image (desktop only). */}
      <div className="glass animate-fade-up pointer-events-none absolute right-[8%] bottom-32 hidden rounded-xl p-3 pr-6 [animation-delay:1100ms] xl:block">
        <div className="animate-float flex items-center gap-3">
          <Image src={headphonesBlack} alt="" className="size-12 rounded-lg object-cover" sizes="48px" />
          <div className="text-sm">
            <p className="font-medium">Best pick found</p>
            <p className="text-muted-foreground">$129.99 · ★ 4.6</p>
          </div>
        </div>
      </div>
    </section>
  );
}
