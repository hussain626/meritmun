import { LiveDot } from "@/components/icons/LiveDot";
import { cn } from "@/lib/utils";
import { daisType } from "./styles";

type Props = {
  conferenceLabel: string;
  committeeName: string;
  subline: string;
  /** Whether today's roll call has been saved. */
  rollTaken: boolean;
  /** A problem loading the floor, shown under the agenda line. */
  notice?: string | null;
};

/** Committee name, agenda line and whether today's roll has been taken. */
export function CommitteeHeader({
  conferenceLabel,
  committeeName,
  subline,
  rollTaken,
  notice = null,
}: Props) {
  return (
    <section
      aria-labelledby="committee-heading"
      className="flex shrink-0 flex-col gap-2 border-b border-(--dais-outline-variant)/50 pb-6"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            daisType.labelSm,
            "uppercase tracking-widest text-(--dais-on-surface-variant)",
          )}
        >
          {conferenceLabel} · Dais Console
        </span>
        <span
          className={cn(
            daisType.labelSm,
            "inline-flex items-center gap-1 rounded-full bg-(--dais-secondary-container) px-2 py-1 text-(--dais-on-secondary-container)",
          )}
        >
          <LiveDot className="size-3" />
          {rollTaken ? "Roll call taken" : "Roll call not taken"}
        </span>
      </div>

      <h1
        id="committee-heading"
        className={cn(daisType.displayLg, "text-balance text-(--dais-primary)")}
      >
        {committeeName}
      </h1>

      <p className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>{subline}</p>
      {notice && (
        <p role="alert" className={cn(daisType.bodyMd, "text-(--dais-error)")}>
          {notice}
        </p>
      )}
    </section>
  );
}
