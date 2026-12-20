"use server";

import { authorizeDais, daisDbMessage, refreshDais } from "@/lib/dais/action-helpers";
import {
  demoGslAdd,
  demoGslMove,
  demoGslNext,
  demoGslRemove,
  demoGslYield,
  demoSetGslTime,
} from "@/lib/dais/demo-store";
import { GSL_MAX_TIME_S, GSL_MIN_TIME_S, type GslYield } from "@/lib/dais/gsl-types";
import type { DaisActionResult } from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

const YIELDS = new Set<GslYield>(["chair", "delegate", "questions"]);

/**
 * Runs one speakers' list change: in demo mode through the in-memory store,
 * otherwise through the named function in supabase/meritmungavel.sql.
 */
async function run(
  demo: () => string | null,
  rpc: string,
  args: Record<string, unknown>,
  ok: string,
  failure: string,
): Promise<DaisActionResult> {
  const auth = await authorizeDais();
  if (!auth.ok) return auth;

  if (auth.committee.demo) {
    const error = demo();
    if (error) return { ok: false, message: error };
    refreshDais();
    return { ok: true, message: ok };
  }

  const client = await createClient();
  const { error } = await client.rpc(rpc, args);
  if (error) {
    console.warn(`[meritmun/dais] ${rpc}`, error);
    return { ok: false, message: daisDbMessage(error, failure) };
  }
  refreshDais();
  return { ok: true, message: ok };
}

export async function addGslSpeakers(
  sessionId: string,
  portfolioIds: string[],
): Promise<DaisActionResult> {
  const ids = Array.isArray(portfolioIds)
    ? [...new Set(portfolioIds.filter((id) => typeof id === "string" && id))]
    : [];
  if (!sessionId || ids.length === 0) {
    return { ok: false, message: "Pick at least one delegation to add." };
  }
  // Added one by one, in the order picked, so the queue keeps that order.
  for (const id of ids) {
    const result = await run(
      () => demoGslAdd(sessionId, id),
      "dais_gsl_add",
      { target_session: sessionId, speaker: id },
      "",
      "The delegation could not be added. Try again.",
    );
    if (!result.ok) return result;
  }
  return {
    ok: true,
    message: ids.length === 1 ? "Added to the speakers' list." : `${ids.length} delegations added to the speakers' list.`,
  };
}

export async function removeGslSpeaker(entryId: string): Promise<DaisActionResult> {
  return run(
    () => demoGslRemove(entryId),
    "dais_gsl_remove",
    { entry: entryId },
    "Removed from the speakers' list.",
    "The speaker could not be removed. Try again.",
  );
}

export async function moveGslSpeaker(entryId: string, direction: -1 | 1): Promise<DaisActionResult> {
  const step = direction < 0 ? -1 : 1;
  return run(
    () => demoGslMove(entryId, step),
    "dais_gsl_move",
    { entry: entryId, direction: step },
    "",
    "The queue could not be reordered. Try again.",
  );
}

export async function yieldGslSpeaker(
  entryId: string,
  yieldTo: GslYield,
  yieldPortfolioId?: string,
): Promise<DaisActionResult> {
  if (!YIELDS.has(yieldTo)) {
    return { ok: false, message: "Yield to the Chair, another delegate or to questions." };
  }
  if (yieldTo === "delegate" && !yieldPortfolioId) {
    return { ok: false, message: "Pick the delegation to yield to." };
  }
  return run(
    () => demoGslYield(entryId, yieldTo, yieldPortfolioId ?? null),
    "dais_gsl_yield",
    { entry: entryId, yield_target: yieldTo, yield_delegation: yieldPortfolioId ?? null },
    "Yield recorded.",
    "The yield could not be recorded. Try again.",
  );
}

export async function nextGslSpeaker(sessionId: string): Promise<DaisActionResult> {
  return run(
    () => demoGslNext(sessionId),
    "dais_gsl_next",
    { target_session: sessionId },
    "",
    "The next speaker could not be called. Try again.",
  );
}

export async function setGslSpeakingTime(seconds: number): Promise<DaisActionResult> {
  const clean = Math.round(Number(seconds));
  if (!Number.isFinite(clean) || clean < GSL_MIN_TIME_S || clean > GSL_MAX_TIME_S) {
    return { ok: false, message: "Speaking time must be between 15 seconds and 10 minutes." };
  }
  const auth = await authorizeDais();
  if (!auth.ok) return auth;
  return run(
    () => {
      demoSetGslTime(clean);
      return null;
    },
    "dais_gsl_set_time",
    { target: auth.committee.id, seconds: clean },
    "",
    "The speaking time could not be changed. Try again.",
  );
}
