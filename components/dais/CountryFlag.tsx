"use client";

import { useState } from "react";
import { countryCode, flagUrl, portfolioInitials } from "@/lib/dais/flags";
import { cn } from "@/lib/utils";

type CountryFlagProps = {
  country: string;
  /** Height-based sizes; the flag keeps a 4:3 frame. */
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
};

const SIZES = {
  sm: "h-4 w-[22px] text-[8px]",
  md: "h-6 w-8 text-[10px]",
  lg: "h-9 w-12 text-[13px]",
  xl: "h-24 w-32 text-[32px]",
} as const;

/**
 * A country's flag from flagcdn.com. Portfolios with no flag (people,
 * organisations), and flags that fail to load, show their initials instead.
 * Decorative: the country's name is always printed beside it.
 */
export function CountryFlag({ country, size = "md", className }: CountryFlagProps) {
  const code = countryCode(country);
  // Remembered per code, so a new country in the same spot tries its flag.
  const [failedCode, setFailedCode] = useState<string | null>(null);
  const failed = code !== null && failedCode === code;
  const frame = cn(
    SIZES[size],
    "inline-grid shrink-0 place-items-center overflow-hidden rounded-[4px] ring-1 ring-(--dais-outline-variant)",
    className,
  );

  if (!code || failed) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          frame,
          "bg-(--dais-secondary-container) font-semibold tracking-wide text-(--dais-on-secondary-container)",
        )}
      >
        {portfolioInitials(country)}
      </span>
    );
  }

  return (
    <span aria-hidden="true" className={cn(frame, "bg-(--dais-surface-container)")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small external SVG flags */}
      <img
        src={flagUrl(code)}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailedCode(code)}
        className="size-full object-cover"
      />
    </span>
  );
}
