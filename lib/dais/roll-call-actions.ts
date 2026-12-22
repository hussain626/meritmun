"use server";

import { authorizeDais, daisDbMessage, refreshDais } from "@/lib/dais/action-helpers";
import { demoAddPortfolio, demoSaveRollCall, demoStartSession } from "@/lib/dais/demo-store";
import type { DaisCommittee } from "@/lib/dais/committee";
import { getRollCall } from "@/lib/dais/roll-call";
import type { DaisActionResult, RollStatus } from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

const STATUSES = new Set<RollStatus>(["absent", "present", "present_voting"]);

const authorize = authorizeDais;
const dbMessage = daisDbMessage;
const refresh = refreshDais;

/** Today's record id, opened quietly the first time the dais saves something. */
async function todaysSessionId(
  committee: DaisCommittee,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const failed = "The roll call could not be opened. Try again.";
  try {
    const { session } = await getRollCall(committee);
    if (session) return { ok: true, id: session.id };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : failed };
  }
  if (committee.demo) return { ok: true, id: demoStartSession(null) };

  const client = await createClient();
  const { data, error } = await client.rpc("start_dais_session", {
    target: committee.id,
    session_label: null,
  });
  if (error || !data) {
    console.warn("[meritmun/dais] open roll call", error);
    return { ok: false, message: dbMessage(error, failed) };
  }
  return { ok: true, id: String(data) };
}

export async function saveRollCall(
  entries: Array<{ portfolioId: string; status: RollStatus }>,
): Promise<DaisActionResult> {
  const auth = await authorize();
  if (!auth.ok) return auth;

  if (!Array.isArray(entries) || entries.length === 0) {
    return { ok: false, message: "Nothing to save. Refresh the page, then try again." };
  }
  const clean = entries.filter((e) => typeof e?.portfolioId === "string" && STATUSES.has(e.status));

  const today = await todaysSessionId(auth.committee);
  if (!today.ok) return today;

  if (auth.committee.demo) {
    const failure = demoSaveRollCall(today.id, clean);
    if (failure) return { ok: false, message: failure };
    refresh();
    return { ok: true, message: "Roll call saved." };
  }

  const client = await createClient();
  const { error } = await client.rpc("save_roll_call", {
    target_session: today.id,
    entries: clean.map((e) => ({ portfolio_id: e.portfolioId, status: e.status })),
  });
  if (error) {
    console.warn("[meritmun/dais] save roll call", error);
    return { ok: false, message: dbMessage(error, "The roll call could not be saved. Try again.") };
  }
  refresh();
  return { ok: true, message: "Roll call saved." };
}

export async function addFloorMember(country: string): Promise<DaisActionResult> {
  const auth = await authorize();
  if (!auth.ok) return auth;

  const clean = String(country ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 80) {
    return { ok: false, message: "Enter a country or portfolio name between 2 and 80 characters." };
  }

  // Opened first, so the new country joins today's roll as present.
  const today = await todaysSessionId(auth.committee);
  if (!today.ok) return today;

  if (auth.committee.demo) {
    demoAddPortfolio(clean, false);
    refresh();
    return { ok: true, message: `${clean} added to the committee and marked present.` };
  }

  const client = await createClient();
  const { error } = await client.rpc("dais_add_portfolio", {
    target: auth.committee.id,
    country: clean,
    observer: false,
  });
  if (error) {
    console.warn("[meritmun/dais] add portfolio", error);
    return { ok: false, message: dbMessage(error, `${clean} could not be added. Try again.`) };
  }
  refresh();
  return { ok: true, message: `${clean} added to the committee and marked present.` };
}
