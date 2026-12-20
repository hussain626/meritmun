"use server";

import { authorizeDais, daisDbMessage, refreshDais } from "@/lib/dais/action-helpers";
import {
  demoAddMotion,
  demoEndCaucus,
  demoLaunchMotion,
  demoModAdd,
  demoModNext,
  demoModRemove,
  demoSetMotionStatus,
} from "@/lib/dais/demo-store";
import type { MotionKind, MotionStatus } from "@/lib/dais/motions-types";
import type { DaisActionResult } from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

const KINDS = new Set<MotionKind>(["mod", "unmod", "cow", "other"]);
const STATUSES = new Set<MotionStatus>(["pending", "passed", "failed"]);

/** One change: through the demo store, or the named SQL function. */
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

export type NewMotion = {
  sessionId: string;
  kind: MotionKind;
  proposerId: string | null;
  topic: string;
  totalMinutes: number | null;
  speakerSeconds: number | null;
};

export async function addMotion(input: NewMotion): Promise<DaisActionResult> {
  if (!input?.sessionId || !KINDS.has(input.kind)) {
    return { ok: false, message: "Pick a motion type." };
  }
  const topic = String(input.topic ?? "").trim().replace(/\s+/g, " ");
  if (topic.length < 2 || topic.length > 200) {
    return { ok: false, message: "Give the motion a topic of 2 to 200 characters." };
  }
  const totalS =
    input.kind === "other" ? null : Math.round(Number(input.totalMinutes) * 60) || null;
  const speakerS = input.kind === "mod" ? Math.round(Number(input.speakerSeconds)) || null : null;
  if (input.kind !== "other" && (!totalS || totalS < 60 || totalS > 3600)) {
    return { ok: false, message: "A caucus runs 1 to 60 minutes." };
  }
  if (input.kind === "mod" && (!speakerS || speakerS < 15 || speakerS > 300)) {
    return { ok: false, message: "Speaking time must be 15 seconds to 5 minutes." };
  }
  if (input.kind === "mod" && speakerS! > totalS!) {
    return { ok: false, message: "Speaking time cannot be longer than the whole caucus." };
  }

  return run(
    () =>
      demoAddMotion({
        sessionId: input.sessionId,
        kind: input.kind,
        proposerId: input.proposerId,
        topic,
        totalS,
        speakerS,
      }),
    "dais_add_motion",
    {
      target_session: input.sessionId,
      motion_kind: input.kind,
      proposer: input.proposerId,
      motion_topic: topic,
      total_seconds: totalS,
      speaker_seconds: speakerS,
    },
    "Motion added to the floor.",
    "The motion could not be added. Try again.",
  );
}

export async function setMotionStatus(id: string, status: MotionStatus): Promise<DaisActionResult> {
  if (!STATUSES.has(status)) return { ok: false, message: "A motion passes or fails." };
  return run(
    () => demoSetMotionStatus(id, status),
    "dais_set_motion_status",
    { target_motion: id, new_status: status },
    "",
    "The vote could not be recorded. Try again.",
  );
}

export async function launchMotion(id: string): Promise<DaisActionResult> {
  return run(
    () => demoLaunchMotion(id),
    "dais_launch_motion",
    { target_motion: id },
    "Caucus launched.",
    "The caucus could not be launched. Try again.",
  );
}

export async function endCaucus(id: string): Promise<DaisActionResult> {
  return run(
    () => demoEndCaucus(id),
    "dais_end_caucus",
    { target_motion: id },
    "Caucus ended.",
    "The caucus could not be ended. Try again.",
  );
}

export async function addModSpeakers(motionId: string, portfolioIds: string[]): Promise<DaisActionResult> {
  const ids = Array.isArray(portfolioIds)
    ? [...new Set(portfolioIds.filter((id) => typeof id === "string" && id))]
    : [];
  if (!motionId || ids.length === 0) return { ok: false, message: "Pick at least one delegation." };
  for (const id of ids) {
    const result = await run(
      () => demoModAdd(motionId, id),
      "dais_mod_add",
      { target_motion: motionId, speaker: id },
      "",
      "The delegation could not be added. Try again.",
    );
    if (!result.ok) return result;
  }
  return {
    ok: true,
    message: ids.length === 1 ? "Added to the caucus queue." : `${ids.length} delegations added to the caucus queue.`,
  };
}

export async function removeModSpeaker(entryId: string): Promise<DaisActionResult> {
  return run(
    () => demoModRemove(entryId),
    "dais_mod_remove",
    { entry: entryId },
    "",
    "The speaker could not be removed. Try again.",
  );
}

export async function nextModSpeaker(motionId: string): Promise<DaisActionResult> {
  return run(
    () => demoModNext(motionId),
    "dais_mod_next",
    { target_motion: motionId },
    "",
    "The next speaker could not be called. Try again.",
  );
}
