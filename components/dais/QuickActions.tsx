import Link from "next/link";
import type { ComponentType, SVGProps } from "react";
import { ChevronRight } from "@/components/icons/ChevronRight";
import { Gavel } from "@/components/icons/Gavel";
import { SpeakerVoice } from "@/components/icons/SpeakerVoice";
import { UserCheck } from "@/components/icons/UserCheck";
import { cn } from "@/lib/utils";
import { daisFocus, daisType } from "./styles";

type Action = {
  href: string;
  title: string;
  hint: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
};

const ACTIONS: Action[] = [
  { href: "/dais/roll-call", title: "Take Roll Call", hint: "Update Present & P&V status", Icon: UserCheck },
  { href: "/dais/gsl", title: "Open GSL", hint: "Manage General Speakers’ List", Icon: SpeakerVoice },
  { href: "/dais/motions", title: "Log a Motion", hint: "Record Mod, Unmod, or procedural motion", Icon: Gavel },
];

export function QuickActions() {
  return (
    <aside
      aria-labelledby="quick-actions-heading"
      className="flex flex-col justify-between gap-6 rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-surface-low) p-6 md:p-8 lg:col-span-5"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="quick-actions-heading"
          className={cn(daisType.headlineMd, "text-(--dais-on-surface)")}
        >
          Quick Actions
        </h2>
        <p className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>
          Jump directly into core Dais floor controls.
        </p>
      </div>

      <div className="flex flex-col gap-2">
        {ACTIONS.map(({ href, title, hint, Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              daisFocus,
              "flex w-full items-center justify-between gap-4 rounded-[16px] border border-(--dais-outline-variant) bg-(--dais-tile) p-4",
              "transition-colors duration-150 ease-out hover:border-(--dais-primary)",
            )}
          >
            <span className="flex items-center gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-(--dais-secondary-container) text-(--dais-on-secondary-container)">
                <Icon className="size-[18px]" />
              </span>
              <span className="flex flex-col">
                <span className={cn(daisType.labelLg, "text-(--dais-on-surface)")}>{title}</span>
                <span className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>
                  {hint}
                </span>
              </span>
            </span>
            <ChevronRight className="size-[18px] shrink-0 text-(--dais-on-surface-variant)" />
          </Link>
        ))}
      </div>
    </aside>
  );
}
