"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { daisFocus, daisType } from "./styles";

const LINKS = [
  { href: "/dais", label: "Dashboard" },
  { href: "/dais/roll-call", label: "Roll Call" },
  { href: "/dais/gsl", label: "GSL" },
  { href: "/dais/motions", label: "Motions" },
  { href: "/dais/voting", label: "Voting" },
  { href: "/dais/history", label: "Sessions" },
] as const;

export function DaisNav({ className }: { className?: string }) {
  const pathname = usePathname();
  const inCrisis = pathname.startsWith("/dais/crisis");

  function isActive(href: string) {
    return href === "/dais" ? pathname === "/dais" : pathname.startsWith(href);
  }

  return (
    <nav
      aria-label="Primary dais navigation"
      className={cn("flex flex-wrap items-center gap-1", className)}
    >
      {LINKS.map((link) => {
        const active = isActive(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              daisType.labelLg,
              daisFocus,
              "rounded-full px-4 py-1 transition-colors duration-150 ease-out",
              active
                ? "bg-(--dais-primary) text-(--dais-on-primary)"
                : "text-(--dais-on-surface-variant) hover:bg-(--dais-surface-container) hover:text-(--dais-on-surface)",
            )}
          >
            {link.label}
          </Link>
        );
      })}
      <Link
        href="/dais/crisis"
        aria-current={inCrisis ? "page" : undefined}
        className={cn(
          daisType.labelLg,
          daisFocus,
          "rounded-full border px-4 py-1 transition-colors duration-150 ease-out",
          inCrisis
            ? "crisis-btn-glow border-(--dais-error) bg-(--dais-error-container) text-(--dais-on-error-container)"
            : "border-(--dais-error)/45 bg-(--dais-error-container)/20 text-(--dais-error) hover:bg-(--dais-error-container)/35",
        )}
      >
        Crisis
      </Link>
    </nav>
  );
}
