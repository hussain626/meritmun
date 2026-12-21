"use client";

import { useState } from "react";
import { daisFocus, daisType } from "@/components/dais/styles";
import type { ScheduleDay } from "@/lib/types";
import { cn, formatTimeRange } from "@/lib/utils";

function dayDate(iso: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "Date to be announced";
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
}

type ItineraryProps = {
  days: ScheduleDay[];
  /** YYYY-MM-DD in Karachi: during the conference, that day opens first. */
  today: string;
};

export function Itinerary({ days, today }: ItineraryProps) {
  const [dayId, setDayId] = useState(
    () => (days.find((d) => d.date?.slice(0, 10) === today) ?? days[0])?.id,
  );
  const day = days.find((d) => d.id === dayId) ?? days[0];

  if (!day) {
    return (
      <p className={cn(daisType.bodyMd, "mt-6 text-(--dais-on-surface-variant)")}>
        The schedule has not been published yet. It will appear here as soon as it is.
      </p>
    );
  }

  return (
    <>
      <div role="group" aria-label="Conference day" className="mt-4 flex flex-wrap gap-2">
        {days.map((d) => (
          <button
            key={d.id}
            type="button"
            aria-pressed={d.id === day.id}
            onClick={() => setDayId(d.id)}
            className={cn(
              daisType.labelLg,
              daisFocus,
              "min-h-10 rounded-full border px-4 transition-colors duration-150 ease-out",
              d.id === day.id
                ? "border-(--dais-primary) bg-(--dais-primary) text-(--dais-on-primary)"
                : "border-(--dais-outline-variant) hover:bg-(--dais-card-hover)",
            )}
          >
            {d.label}
          </button>
        ))}
      </div>

      <p className={cn(daisType.titleLg, "mt-4")}>{dayDate(day.date)}</p>
      {day.theme && (
        <p className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>{day.theme}</p>
      )}

      {day.items.length ? (
        // On one-screen layouts the list scrolls inside the card. It is absolute so its
        // length never counts towards the page height DaisFit measures.
        <div className="mt-4 border-t border-(--dais-outline-variant)/60 lg:relative lg:min-h-40 lg:flex-1">
          <ol
            key={day.id}
            tabIndex={0}
            aria-label={`${day.label} schedule`}
            className={cn(
              daisFocus,
              "divide-y divide-(--dais-outline-variant)/60 lg:absolute lg:inset-0 lg:overflow-y-auto lg:pr-3 [scrollbar-color:var(--dais-outline-variant)_transparent] [scrollbar-width:thin]",
            )}
          >
            {day.items.map((item) => (
              <li key={item.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
                <span
                  className={cn(
                    daisType.labelLg,
                    "whitespace-nowrap text-(--dais-on-surface-variant) tabular-nums",
                  )}
                >
                  {formatTimeRange(item.start, item.end)}
                </span>
                <div className="min-w-0">
                  <p className={daisType.labelLg}>{item.title}</p>
                  {item.venue && (
                    <p className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>{item.venue}</p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <p className={cn(daisType.bodyMd, "mt-4 text-(--dais-on-surface-variant)")}>
          This day&apos;s times have not been published yet.
        </p>
      )}
    </>
  );
}
