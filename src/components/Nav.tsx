"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Money paths" },
  { href: "/paper", label: "Paper test $1,000" },
  { href: "/record", label: "Track record" },
  { href: "/method", label: "How it works" },
];

export function Nav() {
  const path = usePathname();
  return (
    <header className="mx-auto max-w-6xl px-5 py-5 flex flex-wrap items-center gap-x-8 gap-y-3">
      <Link href="/" className="flex items-center gap-2 text-ink" aria-label="shadow-alpha home">
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
          <path d="M2 18 C 9 18, 10 8, 24 8" fill="none" stroke="var(--color-insider)" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M2 23 C 11 23, 12 14, 24 14" fill="none" stroke="var(--color-congress)" strokeWidth="3.2" strokeLinecap="round" opacity=".85" />
        </svg>
        <span className="display text-[26px]">shadow-alpha</span>
      </Link>
      <nav className="flex flex-wrap gap-1 text-[15px]">
        {LINKS.map((l) => {
          const active = l.href === "/" ? path === "/" || path.startsWith("/t/") : path.startsWith(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 transition-colors ${active ? "bg-ink text-white" : "text-ink-2 hover:text-ink hover:bg-paper"}`}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
