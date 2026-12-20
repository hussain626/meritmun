"use client";

import { useState } from "react";
import { ArrowLeft } from "@/components/icons/ArrowLeft";
import { ArrowRight } from "@/components/icons/ArrowRight";
import { daisNotes } from "@/content/dais";

const controlFocus =
  "focus-visible:outline-2 focus-visible:outline-gavel-showcase-title";

/** The quote in the console panel, stepped with the two arrow buttons. */
export function NotesCarousel() {
  const [index, setIndex] = useState(0);
  const note = daisNotes[index] ?? daisNotes[0];

  function step(by: number) {
    setIndex((current) => (current + by + daisNotes.length) % daisNotes.length);
  }

  return (
    <>
      <div className="flex flex-col gap-4 pt-2">
        <span
          aria-hidden="true"
          className="text-gavel-display-sm leading-none text-gavel-showcase-title/60"
        >
          “
        </span>
        <p aria-live="polite" className="max-w-md text-gavel-body-lg text-pretty text-gavel-showcase-fg">
          {note.quote}
        </p>
        <div className="flex flex-col gap-1">
          <span className="text-gavel-label text-gavel-showcase-title">{note.author}</span>
          <span className="text-gavel-label-sm text-gavel-showcase-muted">{note.role}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label="Previous note"
          className={`grid size-10 place-items-center rounded-lg bg-gavel-showcase-control text-gavel-showcase-fg transition-colors duration-150 hover:bg-gavel-showcase-control-hover ${controlFocus}`}
        >
          <ArrowLeft className="size-4.5" />
        </button>
        <button
          type="button"
          onClick={() => step(1)}
          aria-label="Next note"
          className={`grid size-10 place-items-center rounded-lg bg-gavel-showcase-next text-gavel-showcase-next-fg transition-opacity duration-150 hover:opacity-90 ${controlFocus}`}
        >
          <ArrowRight className="size-4.5" />
        </button>
      </div>
    </>
  );
}
