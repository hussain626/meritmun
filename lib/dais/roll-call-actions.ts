"use server";

import { authorizeDais, daisDbMessage, refreshDais } from "@/lib/dais/action-helpers";
import { demoAddPortfolio, demoSaveRollCall, demoStartSession } from "@/lib/dais/demo-store";
import type { DaisActionResult, RollStatus } from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

const STATUSES = new Set<RollStatus>(["absent", "present", "present_voting"]);

const authorize = authorizeDais;
const dbMessage = daisDbMessage;
const refresh = refreshDais;

export async function startDaisSession(label?: string): Promise<DaisActionResult> {
  const auth = await authorize();
  if (!auth.ok) return auth;

  const clean = label?.trim().slice(0, 80) || null;

  if (auth.committee.demo) {
    demoStartSession(clean);
    refresh();
    return { ok: true, message: "Previous session locked. A new session is open." };
  }

  const client = await createClient();
  const { error } = await client.rpc("start_dais_session", {
    target: auth.committee.id,
    session_label: clean,
  });
  if (error) {
    console.warn("[meritmun/dais] start session", error);
    return { ok: false, message: dbMessage(error, "The session could not be started. Try again.") };
  }
  refresh();
  return { ok: true, message: "Previous session locked. A new session is open." };
}

export async function saveRollCall(
  sessionId: string,
  entries: Array<{ portfolioId: string; status: RollStatus }>,
): Promise<DaisActionResult> {
  const auth = await authorize();
  if (!auth.ok) return auth;

  if (!sessionId || !Array.isArray(entries)) {
    return { ok: false, message: "Nothing to save. Refresh the page, then try again." };
  }
  const clean = entries.filter(
    (e) => typeof e?.portfolioId === "string" && STATUSES.has(e.status),
  );

  if (auth.committee.demo) {
    const failure = demoSaveRollCall(sessionId, clean);
    if (failure) return { ok: false, message: failure };
    refresh();
    return { ok: true, message: "Roll call saved." };
  }

  const client = await createClient();
  const { error } = await client.rpc("save_roll_call", {
    target_session: sessionId,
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

  const clean = String(country ?? "").trim().replace(/\s+/g, " ");
  if (clean.length < 2 || clean.length > 80) {
    return { ok: false, message: "Enter a country or portfolio name between 2 and 80 characters." };
  }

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
