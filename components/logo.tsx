import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5" aria-label="Simpi home">
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <path d="M19 5.5h-9a3.5 3.5 0 0 0 0 7h4a3.5 3.5 0 0 1 0 7H5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M5 19.5h4" className="stroke-brand" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
      <span className="font-display text-lg font-semibold tracking-[0.28em] uppercase">Simpi</span>
    </Link>
  );
}
