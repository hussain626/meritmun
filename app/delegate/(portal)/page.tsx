import { CountryFlag } from "@/components/dais/CountryFlag";
import { daisFocus, daisType } from "@/components/dais/styles";
import { CertificateCard } from "@/components/delegate/CertificateCard";
import { Itinerary } from "@/components/delegate/Itinerary";
import { MapPin } from "@/components/icons/MapPin";
import { conference } from "@/content/site";
import { getPublicSchedule } from "@/lib/admin/data";
import { certificateState } from "@/lib/delegate/certificate";
import { requireDelegate } from "@/lib/delegate/session";
import { cn } from "@/lib/utils";

const PAYMENT_NOTES = {
  pending: "Your payment has not been confirmed yet.",
  rejected: "Your payment could not be confirmed. Contact the Secretariat.",
} as const;

/** Today in Karachi, as YYYY-MM-DD. */
function karachiToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(new Date());
}

export default async function DelegateDashboard() {
  const delegate = await requireDelegate();
  const schedule = await getPublicSchedule().catch((error) => {
    console.warn("[meritmun/delegate] schedule", error);
    return [];
  });
  // Days without a date set in the admin take the conference dates in order.
  const days = schedule.map((day, index) => ({
    ...day,
    date: day.date ?? conference.dayDates[index] ?? null,
  }));
  const { seat } = delegate;

  const facts = [
    ["Committee", seat ? `${seat.committee} (${seat.committeeAbbr})` : "Not yet allotted"],
    ["Agenda", seat?.agenda || "To be announced"],
    ["Delegate ID", delegate.code],
    ["Institution", delegate.institution || "Independent"],
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      {delegate.paymentStatus !== "confirmed" && (
        <p
          role="note"
          className={cn(
            daisType.bodyMd,
            "rounded-lg bg-(--dais-secondary-container) px-5 py-3 text-(--dais-on-secondary-container)",
          )}
        >
          {PAYMENT_NOTES[delegate.paymentStatus]}
        </p>
      )}

      <section className="shrink-0 overflow-hidden rounded-xl border border-(--dais-stage-border) bg-(--dais-stage-bg) text-(--dais-stage-fg)">
        <div className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center md:gap-8 md:px-8">
          {seat && <CountryFlag country={seat.country} size="xl" />}
          <div className="min-w-0">
            <h1 className={cn(daisType.displayLg, "text-balance break-words text-(--dais-stage-heading)")}>
              Welcome, {delegate.fullName}
            </h1>
            <p className={cn(daisType.titleLg, "mt-2 text-pretty text-(--dais-stage-muted)")}>
              {seat ? (
                <>
                  You represent <strong className="text-(--dais-stage-fg)">{seat.country}</strong> at
                  MERITMUN III.
                </>
              ) : (
                "Your country will appear here once the Executive Board confirms your seat."
              )}
            </p>
          </div>
        </div>
        <dl className="grid gap-x-8 gap-y-5 border-t border-(--dais-stage-rule) px-6 py-5 sm:grid-cols-2 md:px-8 lg:grid-cols-4">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className={cn(daisType.labelSm, "text-(--dais-stage-muted)")}>{label}</dt>
              <dd className={cn(daisType.labelLg, "mt-1 break-words")}>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <section
          aria-labelledby="itinerary-heading"
          className="flex flex-col rounded-xl border border-(--dais-outline-variant) bg-(--dais-card) p-5 md:px-8 md:py-6"
        >
          <h2 id="itinerary-heading" className={daisType.headlineMd}>
            Your itinerary
          </h2>
          <p className={cn(daisType.bodyMd, "mt-1 flex items-start gap-1.5 text-(--dais-on-surface-variant)")}>
            <MapPin className="mt-[3px] size-4 shrink-0" />
            <a
              href={conference.venueUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(daisFocus, "underline underline-offset-4")}
            >
              {conference.venue}
            </a>
          </p>
          <Itinerary days={days} today={karachiToday()} />
        </section>

        <CertificateCard name={delegate.fullName} state={certificateState(delegate)} />
      </div>
    </div>
  );
}
