"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { AlertTriangle } from "@/components/icons/AlertTriangle";
import { Bell } from "@/components/icons/Bell";
import { Close } from "@/components/icons/Close";
import { Megaphone } from "@/components/icons/Megaphone";
import { Plus } from "@/components/icons/Plus";
import { addCrisisUpdate, broadcastCrisis } from "@/lib/dais/crisis-actions";
import {
  CRISIS_SEVERITIES,
  CRISIS_SEVERITY_LABELS,
  crisisTime,
  type CrisisSeverity,
  type CrisisUpdate,
} from "@/lib/dais/crisis-types";
import { playSiren, stopSiren } from "@/lib/dais/siren";
import { cn } from "@/lib/utils";
import { daisFocus, daisType } from "../styles";
import { CRISIS_CHANNEL, type CrisisChannelMessage } from "./channel";
import { crisisMono, crisisMonoSm } from "./fonts";

/** The projector window's name: introducing again reuses the same window. */
const PROJECTOR_WINDOW = "meritmun-crisis-projector";

type Notice = { tone: "ok" | "error"; text: string } | null;

type CrisisConsoleProps = {
  committeeName: string;
  /** Set for admin / EB accounts, which pick the committee by slug. */
  committeeSlug?: string;
  crises: CrisisUpdate[];
};

/** Opens (or reuses) the projector pop-up, sized to most of the screen. */
function openProjector(path: string): Window | null {
  const width = Math.round(Math.min(window.screen.availWidth, 1600) * 0.9);
  const height = Math.round(Math.min(window.screen.availHeight, 1000) * 0.9);
  const left = Math.round((window.screen.availWidth - width) / 2);
  const top = Math.round((window.screen.availHeight - height) / 2);
  return window.open(
    path,
    PROJECTOR_WINDOW,
    `popup=yes,width=${width},height=${height},left=${left},top=${top}`,
  );
}

export function CrisisConsole({ committeeName, committeeSlug, crises }: CrisisConsoleProps) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(crises[0]?.id ?? null);
  const [notice, setNotice] = useState<Notice>(null);
  const [sirenOn, setSirenOn] = useState(false);
  const [pending, startTransition] = useTransition();

  // Stop the siren when leaving the page, or when the projector window closes.
  useEffect(() => {
    const channel = new BroadcastChannel(CRISIS_CHANNEL);
    channel.onmessage = (event: MessageEvent<CrisisChannelMessage>) => {
      if (event.data?.type === "stop-siren") stopSiren();
    };
    return () => {
      channel.close();
      stopSiren();
    };
  }, []);

  const selected = crises.find((c) => c.id === selectedId) ?? crises[0] ?? null;
  const query = committeeSlug ? `?committee=${encodeURIComponent(committeeSlug)}` : "";

  function introduce() {
    if (!selected) return;
    // Open the window first: browsers only allow pop-ups straight from a click.
    const win = openProjector(`/dais/crisis/project/${selected.id}${query}`);
    if (!win) {
      setNotice({
        tone: "error",
        text: "Your browser blocked the projector window. Allow pop-ups for this site, then press Introduce Crisis again.",
      });
      return;
    }
    win.focus();
    setSirenOn(true);
    playSiren({ onEnd: () => setSirenOn(false) });
    setNotice(null);

    const id = selected.id;
    startTransition(async () => {
      const result = await broadcastCrisis(id, committeeSlug);
      if (!result.ok) {
        setNotice({ tone: "error", text: result.message });
        return;
      }
      setNotice({ tone: "ok", text: "Crisis introduced. Drag the projector window onto the projector screen." });
      router.refresh();
    });
  }

  return (
    <div className={cn(crisisMono.variable, "flex flex-1 flex-col gap-8")}>
      {/* Status strip, flush under the top bar. */}
      <div className="-mx-6 -mt-8 border-b border-(--dais-error)/30 bg-(--dais-error-container)/45 md:-mx-12">
        <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-2 md:px-12">
          <div className="flex items-center gap-2">
            <AlertTriangle className="size-[18px] text-(--dais-error)" />
            <span className={cn(crisisMonoSm, "tracking-wider text-(--dais-on-error-container) uppercase")}>
              Crisis mode active · {committeeName} emergency directive · Clearance: dais
            </span>
          </div>
          <span className={cn(crisisMonoSm, "text-(--dais-error) uppercase")}>
            Alert level: {selected ? selected.severity : "standby"}
          </span>
        </div>
      </div>

      {/* Page header */}
      <section className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
        <div className="flex flex-col gap-1">
          <span className={cn(daisType.labelSm, "tracking-widest text-(--dais-error) uppercase")}>
            {committeeName} · Emergency Protocol
          </span>
          <h1 className={cn(daisType.displayLg, "text-(--dais-on-surface)")}>
            Crisis Broadcast Console
          </h1>
        </div>
        <AddCrisisButton
          committeeSlug={committeeSlug}
          onSaved={(id) => {
            setSelectedId(id);
            setNotice({ tone: "ok", text: "Crisis update saved and armed." });
            router.refresh();
          }}
        />
      </section>

      {notice && (
        <p
          role="status"
          className={cn(
            daisType.bodyMd,
            "rounded-[12px] border px-4 py-2",
            notice.tone === "error"
              ? "border-(--dais-error) bg-(--dais-error-container)/60 text-(--dais-on-error-container)"
              : "border-(--dais-error)/30 bg-(--dais-surface-low)/70 text-(--dais-on-surface)",
          )}
        >
          {notice.text}
        </p>
      )}

      {/* Radar centrepiece + crisis log */}
      <section className="grid grid-cols-1 items-stretch gap-6 lg:flex-1 lg:grid-cols-12">
        <div className="crisis-glass-panel relative flex min-h-[480px] flex-col items-center justify-center gap-6 overflow-hidden rounded-[16px] p-8 text-center lg:col-span-7">
          <HudBrackets />
          <Radar />

          <div className="relative z-10 flex max-w-md flex-col items-center gap-4 px-4">
            {selected ? (
              <>
                <span
                  className={cn(
                    crisisMonoSm,
                    "rounded-full border border-(--dais-error)/60 bg-(--dais-error-container) px-4 py-1 tracking-widest text-(--dais-on-error-container) uppercase",
                  )}
                >
                  {selected.severity} · Ready to broadcast
                </span>
                <h2 className={cn(daisType.headlineLg, "text-balance text-(--dais-on-surface)")}>
                  {selected.title}
                </h2>
                <p className={cn(daisType.bodyMd, "line-clamp-5 text-pretty text-(--dais-on-error-container)/90")}>
                  {selected.body}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={introduce}
                    disabled={pending}
                    className={cn(
                      daisType.labelLg,
                      daisFocus,
                      "crisis-btn-glow inline-flex items-center justify-center gap-2 rounded-full bg-(--dais-error-container) px-8 py-4 text-(--dais-on-error-container)",
                      "transition-opacity duration-150 ease-out hover:opacity-95 disabled:opacity-70",
                    )}
                  >
                    <Megaphone className="size-[18px]" />
                    Introduce Crisis
                  </button>
                  {sirenOn && (
                    <button
                      type="button"
                      onClick={() => stopSiren()}
                      className={cn(
                        daisType.labelLg,
                        daisFocus,
                        "inline-flex items-center gap-2 rounded-full border border-(--dais-error)/55 px-5 py-3 text-(--dais-on-error-container) hover:bg-(--dais-error-container)/40",
                      )}
                    >
                      <Bell className="size-4" />
                      Stop siren
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <span className={cn(crisisMonoSm, "tracking-widest text-(--dais-error) uppercase")}>
                  Standby · No update armed
                </span>
                <h2 className={cn(daisType.headlineLg, "text-(--dais-on-surface)")}>
                  No crisis updates yet
                </h2>
                <p className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>
                  Draft one with Add Crisis Update. It appears in the log, ready to introduce.
                </p>
              </>
            )}
          </div>
        </div>

        <aside
          aria-labelledby="crisis-log-heading"
          className="crisis-glass-panel flex flex-col gap-4 rounded-[16px] p-6 md:p-8 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-(--dais-error)/25 pb-2">
            <div>
              <h2 id="crisis-log-heading" className={cn(daisType.headlineMd, "text-(--dais-on-surface)")}>
                Crisis Log
              </h2>
              <p className={cn(daisType.bodyMd, "text-(--dais-on-surface-variant)")}>
                Select an update to arm for delegate projection.
              </p>
            </div>
            <span
              className={cn(
                crisisMonoSm,
                "shrink-0 rounded-full border border-(--dais-error)/40 px-2 py-1 text-(--dais-error)",
              )}
            >
              {crises.length} {crises.length === 1 ? "Update" : "Updates"}
            </span>
          </div>

          <ul className="-mr-2 flex flex-1 flex-col gap-2 overflow-y-auto pr-2 lg:max-h-[420px]">
            {crises.map((item) => {
              const isSelected = item.id === selected?.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(item.id)}
                    className={cn(
                      daisFocus,
                      "flex w-full flex-col gap-1 rounded-[16px] border p-4 text-left transition-colors duration-150 ease-out",
                      isSelected
                        ? "border-(--dais-error) bg-(--dais-error-container)/45"
                        : "border-(--dais-error)/25 bg-(--dais-surface-low)/60 hover:border-(--dais-error)/60",
                    )}
                  >
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className={cn(crisisMonoSm, "tracking-wider text-(--dais-error) uppercase")}>
                        {item.severity}
                      </span>
                      <span className={cn(crisisMonoSm, "text-(--dais-on-surface-variant)")}>
                        {item.broadcastAt
                          ? `Introduced ${crisisTime(item.broadcastAt)}`
                          : crisisTime(item.createdAt)}
                      </span>
                    </span>
                    <span className={cn(daisType.titleLg, "text-(--dais-on-surface)")}>{item.title}</span>
                    <span className={cn(daisType.bodyMd, "line-clamp-2 text-(--dais-on-surface-variant)")}>
                      {item.body}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </section>
    </div>
  );
}

/** "Add Crisis Update" and its draft dialog. */
function AddCrisisButton({
  committeeSlug,
  onSaved,
}: {
  committeeSlug?: string;
  onSaved: (id: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function close() {
    dialogRef.current?.close();
  }

  function submit(form: FormData) {
    const input = {
      title: String(form.get("title") ?? ""),
      severity: String(form.get("severity") ?? "critical") as CrisisSeverity,
      body: String(form.get("body") ?? ""),
      committeeSlug,
    };
    setError(null);
    startTransition(async () => {
      const result = await addCrisisUpdate(input);
      if (!result.ok || !result.id) {
        setError(result.message);
        return;
      }
      formRef.current?.reset();
      close();
      onSaved(result.id);
    });
  }

  const field = cn(
    daisType.bodyMd,
    "w-full rounded-[8px] border border-(--dais-error)/40 bg-(--dais-surface-low) px-4 py-2 text-(--dais-on-surface)",
    "placeholder:text-(--dais-on-surface-variant)/60 focus:border-(--dais-error) focus:ring-1 focus:ring-(--dais-error) focus:outline-none",
  );

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          dialogRef.current?.showModal();
        }}
        className={cn(
          daisType.labelLg,
          daisFocus,
          "inline-flex shrink-0 items-center justify-center gap-1 rounded-full border border-(--dais-error)/55 bg-(--dais-error-container)/30 px-6 py-2 text-(--dais-on-error-container)",
          "transition-colors duration-150 ease-out hover:bg-(--dais-error-container)/50",
        )}
      >
        <Plus className="size-[18px]" />
        Add Crisis Update
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby="add-crisis-title"
        className="crisis-dialog crisis-glass-panel m-auto w-[calc(100%-2rem)] max-w-lg rounded-[16px] p-8 text-(--dais-on-surface)"
      >
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between gap-2">
            <h2 id="add-crisis-title" className={cn(daisType.headlineMd, "text-(--dais-on-surface)")}>
              Draft Crisis Update
            </h2>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className={cn(
                daisFocus,
                "inline-flex size-8 items-center justify-center rounded-full border border-(--dais-error)/40 hover:bg-(--dais-error-container)/40",
              )}
            >
              <Close className="size-[18px]" />
            </button>
          </div>

          <form ref={formRef} action={submit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className={daisType.labelLg}>Crisis Title</span>
              <input
                name="title"
                required
                minLength={3}
                maxLength={140}
                placeholder="e.g., Emergency Airspace Closure Over Gulf"
                className={field}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={daisType.labelLg}>Severity / Alert Level</span>
              <select name="severity" defaultValue="critical" className={field}>
                {CRISIS_SEVERITIES.map((s) => (
                  <option key={s} value={s}>
                    {CRISIS_SEVERITY_LABELS[s]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className={daisType.labelLg}>Directive / Update Details</span>
              <textarea
                name="body"
                rows={4}
                required
                minLength={3}
                maxLength={2000}
                placeholder="Enter the full intelligence briefing or directive to project to delegates..."
                className={field}
              />
            </label>

            {error && (
              <p role="alert" className={cn(daisType.bodyMd, "text-(--dais-error)")}>
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={close}
                className={cn(
                  daisType.labelLg,
                  daisFocus,
                  "rounded-full border border-(--dais-error)/40 px-6 py-2 text-(--dais-on-surface-variant) hover:text-(--dais-on-surface)",
                )}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={pending}
                className={cn(
                  daisType.labelLg,
                  daisFocus,
                  "rounded-full border border-(--dais-error)/50 bg-(--dais-error-container) px-6 py-2 text-(--dais-on-error-container) hover:opacity-90 disabled:opacity-70",
                )}
              >
                {pending ? "Saving…" : "Save Crisis Update"}
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}

function HudBrackets() {
  const corner = "pointer-events-none absolute size-5 border-(--dais-error)/60";
  return (
    <>
      <span aria-hidden="true" className={cn(corner, "top-4 left-4 border-t-2 border-l-2")} />
      <span aria-hidden="true" className={cn(corner, "top-4 right-4 border-t-2 border-r-2")} />
      <span aria-hidden="true" className={cn(corner, "bottom-4 left-4 border-b-2 border-l-2")} />
      <span aria-hidden="true" className={cn(corner, "right-4 bottom-4 border-r-2 border-b-2")} />
    </>
  );
}

/** The red tactical radar behind the armed update. */
export function Radar({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 360"
      className={cn(
        "pointer-events-none absolute top-1/2 left-1/2 size-80 -translate-x-1/2 -translate-y-1/2 text-(--dais-error)/30",
        className,
      )}
    >
      <circle cx="180" cy="180" r="168" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="6 6" />
      <circle cx="180" cy="180" r="128" fill="none" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="180" cy="180" r="88" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 5" />
      <line x1="180" y1="6" x2="180" y2="354" stroke="currentColor" strokeWidth="0.75" />
      <line x1="6" y1="180" x2="354" y2="180" stroke="currentColor" strokeWidth="0.75" />
      <polygon points="180,14 185,26 175,26" fill="currentColor" />
    </svg>
  );
}
