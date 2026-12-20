import Image from "next/image";
import type { ComponentType, SVGProps } from "react";
import { ExternalLink } from "@/components/icons/ExternalLink";
import { Gavel } from "@/components/icons/Gavel";
import { Globe } from "@/components/icons/Globe";
import { Sparkle } from "@/components/icons/Sparkle";
import { UserCheck } from "@/components/icons/UserCheck";
import { SYSTEM_SUMMIT_URL } from "@/content/dais";

const FEATURES: { label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }[] = [
  { label: "Registrations & payments", Icon: UserCheck },
  { label: "Merit-based allotments", Icon: Globe },
  { label: "A live dais console", Icon: Gavel },
  { label: "Your brand, your domain", Icon: Sparkle },
];

/**
 * The credits card on the right of the dais sign-in. Under the rails
 * breakpoint it becomes a compact row (features and note hidden).
 */
export function SystemSummitCard() {
  return (
    <aside
      aria-labelledby="dais-credits-heading"
      className="flex flex-col gap-4 rounded-gavel border border-gavel-line bg-gavel-card p-6 @gavel-tablet:flex-row @gavel-tablet:items-center @gavel-rails:flex-col @gavel-rails:items-stretch"
    >
      <div className="flex items-center gap-2">
        <Image
          src="/systemsummit-logo.png"
          alt="SystemSummit"
          width={370}
          height={200}
          className="h-9 w-auto rounded-sm bg-gavel-logo-chip px-2 py-1"
        />
      </div>

      <div className="flex flex-col gap-2 @gavel-tablet:flex-1 @gavel-rails:flex-none">
        <span className="text-gavel-label-sm uppercase tracking-widest text-gavel-fg-muted">
          Built by SystemSummit
        </span>
        <h2
          id="dais-credits-heading"
          className="font-gavel text-gavel-headline-sm text-balance text-gavel-primary"
        >
          Get your own MUN’s website
        </h2>
        <p className="text-gavel-body text-pretty text-gavel-fg-muted">
          The site, admin panel and dais portal behind MERITMUN III, built for
          your conference.
        </p>
      </div>

      <ul className="hidden flex-col gap-2 @gavel-rails:flex">
        {FEATURES.map(({ label, Icon }) => (
          <li key={label} className="flex items-center gap-2 text-gavel-body text-gavel-fg">
            <Icon className="size-4.5 shrink-0 text-gavel-icon" />
            {label}
          </li>
        ))}
      </ul>

      <a
        href={SYSTEM_SUMMIT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex w-full flex-none items-center justify-center gap-1 whitespace-nowrap rounded-full bg-gavel-primary px-4 py-4 text-gavel-label text-gavel-on-primary transition-opacity duration-150 ease-out hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gavel-primary @gavel-tablet:w-auto @gavel-rails:w-full"
      >
        Contact SystemSummit
        <ExternalLink className="size-4.5" />
      </a>

      <span className="hidden text-center text-gavel-label-sm text-gavel-fg-muted @gavel-rails:block">
        Running a MUN next season? Talk to us before registrations open.
      </span>
    </aside>
  );
}
