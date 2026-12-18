import Image from "next/image";
import Link from "next/link";
import footerImage from "@/public/images/footer.png";
import { Logo } from "@/components/logo";

const columns = [
  {
    title: "Product",
    links: [
      { href: "/#how-it-works", label: "How it works" },
      { href: "/#features", label: "Features" },
      { href: "/pricing", label: "Pricing" },
      { href: "/#faq", label: "FAQ" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/sign-in", label: "Sign in" },
      { href: "/sign-up", label: "Get started" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms" },
      { href: "/privacy", label: "Privacy" },
    ],
  },
];

// Torn-paper edge: a lighter "fiber" layer peeks out under the page-coloured layer.
const FIBER_EDGE =
  "M0 0H1440V54.4L1424 57.7L1413 55.9L1401 61.3L1393 54.9L1378 52.7L1367 57.2L1353 56.3L1342 52.8L1331 48.1L1315 46.8L1304 42.5L1294 41.7L1282 42.1L1264 31.6L1248 33.5L1232 24.0L1216 26.2L1205 19.6L1195 17.4L1183 18.2L1174 10.5L1162 13.3L1147 17.6L1132 8.8L1117 14.1L1104 15.4L1094 16.2L1083 11.6L1066 23.2L1057 16.6L1040 18.9L1032 22.6L1023 25.0L1012 23.0L1001 27.9L983 27.1L969 31.3L955 36.3L937 33.4L929 35.6L911 37.9L895 34.5L885 32.5L868 30.6L854 23.9L842 24.5L825 21.2L814 22.5L804 20.4L794 28.7L780 25.6L767 25.9L755 28.0L741 29.3L729 25.9L714 24.9L699 31.0L688 30.8L676 34.6L668 35.7L651 42.9L636 47.2L618 56.2L606 60.7L588 63.7L576 60.8L558 68.7L546 74.4L537 75.2L520 75.0L507 73.2L494 75.8L478 70.6L460 73.0L445 68.9L432 67.7L418 65.5L409 69.3L397 69.0L384 65.4L372 59.7L361 65.8L350 60.7L335 61.0L322 60.3L306 61.1L295 57.2L278 64.8L262 63.0L251 66.2L234 64.5L216 68.2L199 72.8L189 71.5L179 75.3L171 80.3L163 77.0L146 81.6L129 78.6L118 73.3L101 75.1L85 71.5L76 72.1L67 68.3L51 63.5L34 59.9L18 55.6L10 56.7L0 53.2Z";
const PAGE_EDGE =
  "M0 0H1440V45.3L1414 49.0L1398 53.2L1382 50.8L1374 44.7L1362 49.8L1349 43.2L1331 42.3L1319 42.5L1303 37.8L1291 31.4L1281 29.3L1271 32.0L1260 25.8L1252 24.4L1240 23.8L1226 20.9L1213 13.6L1204 8.7L1193 6.9L1181 9.6L1173 5.7L1164 6.1L1154 8.4L1146 2.4L1133 5.5L1116 9.5L1100 6.6L1088 11.2L1070 13.7L1060 10.8L1050 10.5L1038 12.8L1029 21.4L1018 23.3L1009 24.4L993 23.9L977 23.7L969 25.0L953 22.5L940 23.5L927 24.4L913 25.7L897 27.3L887 27.6L869 20.7L854 21.1L845 23.0L834 23.7L824 17.0L814 19.5L796 20.7L786 20.0L777 15.2L759 13.7L745 19.5L736 18.5L722 20.2L712 25.2L701 28.0L689 30.3L673 34.8L657 38.1L641 39.9L629 43.9L612 52.5L595 53.0L586 52.0L570 59.6L561 57.7L549 61.5L541 67.8L532 66.3L516 68.8L503 68.4L494 69.0L479 65.2L469 68.2L459 69.7L451 66.2L441 62.1L425 62.6L409 61.9L391 62.2L378 60.8L370 59.4L356 53.6L343 56.8L332 52.5L321 50.2L310 56.7L299 53.9L289 51.7L271 52.5L261 57.7L251 62.0L233 64.7L216 64.1L206 67.0L191 63.6L183 71.3L173 70.1L164 68.8L150 68.6L132 69.8L122 70.0L111 72.9L102 71.7L93 70.5L80 69.6L65 66.5L48 61.3L33 55.4L22 51.7L13 48.2L0 51.6Z";

export function Footer() {
  return (
    <footer className="relative isolate flex min-h-[1000px] bg-[#000e1f] flex-col overflow-hidden md:min-h-[840px] lg:aspect-[2/1] lg:min-h-0">
      {/* Full-bleed scene on desktop; below lg it sits under the links and fades in from the top. */}
      <div className="absolute inset-x-0 bottom-0 -z-10 h-[460px] [mask-image:linear-gradient(to_bottom,transparent,black_35%)] lg:inset-0 lg:h-auto lg:[mask-image:none]">
        {/* Still image paints instantly; the looping video (lazy-loaded by RevealOnScroll) plays on top. */}
        <Image
          src={footerImage}
          alt=""
          fill
          placeholder="blur"
          sizes="100vw"
          className="object-cover"
        />
        <video
          className="absolute inset-0 size-full object-cover"
          data-src="/videos/footer.mp4"
          autoPlay
          muted
          loop
          playsInline
          aria-hidden
        />
      </div>
      {/* Keep the links readable over the sky */}
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-background/60 via-transparent to-background/40" />

      <svg
        viewBox="0 0 1440 90"
        preserveAspectRatio="none"
        className="h-14 w-full drop-shadow-[0_10px_14px_rgba(0,0,0,0.7)] sm:h-20"
        aria-hidden
      >
        <path d={FIBER_EDGE} fill="#1c222c" />
        <path d={PAGE_EDGE} fill="var(--color-background)" />
      </svg>

      <div className="mx-auto grid w-full max-w-[1600px] gap-12 px-8 pt-10 sm:px-12 md:grid-cols-[1fr_auto] lg:px-16">
        <div data-reveal className="space-y-4">
          <Logo />
          <p className="max-w-xs text-foreground/70">Your personal AI shopping agent.</p>
        </div>

        <nav data-reveal className="flex flex-wrap gap-x-16 gap-y-8" aria-label="Footer">
          {columns.map((column) => (
            <div key={column.title}>
              <p className="text-sm font-semibold">{column.title}</p>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className="text-sm text-foreground/65 transition-colors hover:text-foreground">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <p className="mt-auto pb-8 text-center text-xs text-foreground/60">© 2026 Simpi. All rights reserved.</p>
    </footer>
  );
}
