"use server";

import { revalidatePath } from "next/cache";
import { getDaisSession } from "@/lib/dais/auth";
import { getDaisCommittee } from "@/lib/dais/committee";
import { CRISIS_SEVERITIES, type CrisisSeverity } from "@/lib/dais/crisis-types";
import { demoAddCrisisUpdate, demoBroadcastCrisis } from "@/lib/dais/demo-store";
import type { DaisActionResult } from "@/lib/dais/roll-call-types";
import { createClient } from "@/lib/supabase/server";

const OWN_CODES = new Set(["P0001", "P0002", "42501", "22023"]);

function dbMessage(error: { message?: string; code?: string }, fallback: string): string {
  if (error.code === "PGRST202" || error.code === "42883" || error.code === "42P01") {
    return "The dais database is not set up yet. Run supabase/meritmungavel.sql in Supabase, then retry.";
  }
  return error.code && OWN_CODES.has(error.code) && error.message ? error.message : fallback;
}

/** Crises are run by the committee's dais or the Secretariat (admin, EB). */
async function authorize(committeeSlug?: string) {
  const session = await getDaisSession();
  if (!session) {
    return { ok: false as const, message: "Your sign-in has expired. Sign in again, then retry." };
  }
  const committee = await getDaisCommittee(session, session.readOnly ? committeeSlug : undefined);
  if (!committee) {
    return {
      ok: false as const,
      message: "Your account is not seated on a committee yet. Ask the Secretariat to assign you one.",
    };
  }
  return { ok: true as const, committee };
}

export type AddCrisisResult = DaisActionResult & { id?: string };

export async function addCrisisUpdate(input: {
  title: string;
  severity: CrisisSeverity;
  body: string;
  committeeSlug?: string;
}): Promise<AddCrisisResult> {
  const auth = await authorize(input?.committeeSlug);
  if (!auth.ok) return auth;

  const title = String(input?.title ?? "").trim().replace(/\s+/g, " ");
  const body = String(input?.body ?? "").trim();
  const severity = CRISIS_SEVERITIES.includes(input?.severity) ? input.severity : null;

  if (title.length < 3 || title.length > 140) {
    return { ok: false, message: "Give the update a title between 3 and 140 characters." };
  }
  if (body.length < 3 || body.length > 2000) {
    return { ok: false, message: "Write the directive in 3 to 2000 characters." };
  }
  if (!severity) return { ok: false, message: "Pick an alert level." };

  let id: string;
  if (auth.committee.demo) {
    id = demoAddCrisisUpdate(title, severity, body);
  } else {
    const client = await createClient();
    const { data, error } = await client.rpc("dais_add_crisis_update", {
      target: auth.committee.id,
      crisis_title: title,
      crisis_severity: severity,
      crisis_body: body,
    });
    if (error) {
      console.warn("[meritmun/dais] add crisis", error);
      return { ok: false, message: dbMessage(error, "The update could not be saved. Try again.") };
    }
    id = String(data);
  }

  revalidatePath("/dais/crisis");
  return { ok: true, message: "Crisis update saved and armed.", id };
}

export async function broadcastCrisis(
  id: string,
  committeeSlug?: string,
): Promise<DaisActionResult> {
  const auth = await authorize(committeeSlug);
  if (!auth.ok) return auth;

  if (auth.committee.demo) {
    demoBroadcastCrisis(id);
  } else {
    const client = await createClient();
    const { error } = await client.rpc("dais_broadcast_crisis", { target_crisis: id });
    if (error) {
      console.warn("[meritmun/dais] broadcast crisis", error);
      return { ok: false, message: dbMessage(error, "The broadcast could not be recorded.") };
    }
  }
  revalidatePath("/dais/crisis");
  return { ok: true, message: "Crisis introduced to the floor." };
}
