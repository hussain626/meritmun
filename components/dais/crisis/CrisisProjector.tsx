"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "@/components/icons/AlertTriangle";
import { Bell } from "@/components/icons/Bell";
import { Close } from "@/components/icons/Close";
import { crisisTime, type CrisisUpdate } from "@/lib/dais/crisis-types";
import { playSiren, stopSiren } from "@/lib/dais/siren";
import { cn } from "@/lib/utils";
import { daisFocus, daisType } from "../styles";
import { Radar } from "./CrisisConsole";
import { crisisMono, crisisMonoSm } from "./fonts";
import { CRISIS_CHANNEL, type CrisisChannelMessage } from "./channel";

/**
 * Closes this window and silences the console's siren. (Not on page hide:
 * introducing the next crisis reloads this same window.)
 */
function closeProjector() {
  const channel = new BroadcastChannel(CRISIS_CHANNEL);
  channel.postMessage({ type: "stop-siren" } satisfies CrisisChannelMessage);
  channel.close();
  window.close();
}

/**
 * The pop-out projector window: the crisis as the room sees it. The dais
 * drags it onto the projector screen and can go full screen from here.
 */
export function CrisisProjector({
  crisis,
  committeeName,
}: {
  crisis: CrisisUpdate;
  committeeName: string;
}) {
  const [sirenOn, setSirenOn] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.fullscreenElement) closeProjector();
    };
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));

    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreen);
      stopSiren();
    };
  }, []);

  function toggleSiren() {
    if (sirenOn) {
      stopSiren();
      return;
    }
    setSirenOn(true);
    playSiren({ onEnd: () => setSirenOn(false) });
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen().catch(() => undefined);
  }

  const control = cn(
    daisType.labelLg,
    daisFocus,
    "inline-flex items-center gap-2 rounded-full border border-(--dais-error)/60 bg-(--dais-surface-low)/80 px-6 py-2 text-(--dais-on-surface)",
    "transition-colors duration-150 ease-out hover:bg-(--dais-error-container)/50",
  );

  return (
    <div
      data-dais-root
      data-crisis=""
      data-projector=""
      className={cn(crisisMono.variable, "flex min-h-dvh flex-col overflow-hidden antialiased")}
    >
      <main className="relative flex flex-1 flex-col items-center justify-center px-6 py-10 text-center md:px-12">
        <Radar className="size-[min(80vh,80vw)] text-(--dais-error)/15" />

        <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center gap-8">
          <div
            className={cn(
              "crisis-pulse inline-flex items-center gap-2 rounded-full border border-(--dais-error) bg-(--dais-error-container) px-6 py-1 text-(--dais-on-error-container)",
            )}
          >
            <AlertTriangle className="size-5" />
            <span className={cn(crisisMonoSm, "text-[clamp(12px,1.3vw,18px)] tracking-widest uppercase")}>
              {crisis.severity} · Emergency crisis directive
            </span>
          </div>

          <h1
            className={cn(
              "text-[clamp(32px,6.2vw,88px)] leading-[1.05] font-semibold tracking-[-0.02em] text-balance text-(--dais-on-surface)",
            )}
          >
            {crisis.title}
          </h1>

          <p className="max-w-4xl text-[clamp(18px,2.2vw,32px)] leading-[1.35] font-semibold text-pretty whitespace-pre-line text-(--dais-on-error-container)">
            {crisis.body}
          </p>

          <span className={cn(crisisMonoSm, "text-[clamp(12px,1.1vw,16px)] tracking-widest text-(--dais-error) uppercase")}>
            MERITMUN III · {committeeName}
            {crisis.broadcastAt ? ` · ${crisisTime(crisis.broadcastAt)}` : ""}
          </span>
        </div>
      </main>

      {/* Dais controls: quiet, at the foot, hidden from the room in full screen. */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-center gap-3 px-6 pb-6 transition-opacity duration-200",
          fullscreen && "opacity-0 focus-within:opacity-100 hover:opacity-100",
        )}
      >
        <button type="button" onClick={toggleSiren} className={control}>
          <Bell className="size-[18px]" />
          {sirenOn ? "Stop siren" : "Sound siren"}
        </button>
        <button type="button" onClick={toggleFullscreen} className={control}>
          {fullscreen ? "Exit full screen" : "Full screen"}
        </button>
        <button
          type="button"
          onClick={closeProjector}
          className={control}
        >
          <Close className="size-[18px]" />
          Close projector
        </button>
      </div>
    </div>
  );
}
