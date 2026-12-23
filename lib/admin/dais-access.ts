import "server-only";
import { randomInt } from "node:crypto";
import { isDaisRole, type DaisRole } from "@/lib/dais/types";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/**
 * MERITMUN Gavel (dais portal) logins for committee secretariat members.
 * The secretariat row links to the profile; the email lives on the profile
 * (secretariat rows are public). Writes go through the service client, and
 * only after the calling action has checked the admin role.
 */

export type SecretariatAccess = {
  profileId: string;
  email: string;
  position: DaisRole | null;
  invitedAt: string | null;
};

export type SecretariatAccessList = {
  /** False until migration 018 has run (no profile_id column yet). */
  ready: boolean;
  byMember: Record<string, SecretariatAccess>;
};

const PASSWORD_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Readable and strong: "Gavel-K7QM-3XPA-H9TZ" (about 60 bits). */
export function generateDaisPassword(): string {
  const group = () =>
    Array.from({ length: 4 }, () => PASSWORD_ALPHABET[randomInt(PASSWORD_ALPHABET.length)]).join("");
  return `Gavel-${group()}-${group()}-${group()}`;
}

function isMissingColumn(error: { message?: string } | null): boolean {
  return Boolean(error?.message && /profile_id|portal_invited_at|column|schema cache/i.test(error.message));
}

/** Who on the secretariat has a portal login, keyed by secretariat member id. */
export async function listSecretariatAccess(): Promise<SecretariatAccessList> {
  if (!isSupabaseConfigured()) return { ready: false, byMember: {} };

  try {
    const client = await createClient();
    const { data: links, error } = await client
      .from("secretariat_members")
      .select("id, profile_id, portal_invited_at")
      .not("profile_id", "is", null);
    if (error) {
      if (isMissingColumn(error)) return { ready: false, byMember: {} };
      throw error;
    }

    const rows = (links ?? []).map((row) => ({
      memberId: String(row.id),
      profileId: String(row.profile_id),
      invitedAt: row.portal_invited_at ? String(row.portal_invited_at) : null,
    }));
    if (!rows.length) return { ready: true, byMember: {} };

    const ids = rows.map((row) => row.profileId);
    const [{ data: profiles }, { data: seats }] = await Promise.all([
      client.from("profiles").select("id, email").in("id", ids),
      client.from("dais_assignments").select("profile_id, position").in("profile_id", ids),
    ]);
    const emails = new Map((profiles ?? []).map((p) => [String(p.id), String(p.email ?? "")]));
    const positions = new Map((seats ?? []).map((s) => [String(s.profile_id), s.position]));

    const byMember: Record<string, SecretariatAccess> = {};
    for (const row of rows) {
      const position = positions.get(row.profileId);
      byMember[row.memberId] = {
        profileId: row.profileId,
        email: emails.get(row.profileId) ?? "",
        position: isDaisRole(position) ? position : null,
        invitedAt: row.invitedAt,
      };
    }
    return { ready: true, byMember };
  } catch (error) {
    console.warn("[meritmun/admin] listSecretariatAccess", error);
    return { ready: true, byMember: {} };
  }
}

/**
 * After a secretariat member is edited: keep their login's name and
 * committee in step. Returns a warning to show, or null.
 */
export async function syncSecretariatAccess(memberId: string): Promise<string | null> {
  const service = createServiceClient();
  if (!service) return null;

  const { data: member, error } = await service
    .from("secretariat_members")
    .select("name, committee_id, profile_id")
    .eq("id", memberId)
    .maybeSingle();
  if (error || !member?.profile_id) return null;

  const profileId = String(member.profile_id);
  await service.from("profiles").update({ full_name: String(member.name) }).eq("id", profileId);

  const { error: seatError } = await service
    .from("dais_assignments")
    .update({ committee_id: String(member.committee_id) })
    .eq("profile_id", profileId);
  if (seatError) {
    console.warn("[meritmun/admin] syncSecretariatAccess", seatError);
    return /dais_one_cd_per_committee|duplicate/i.test(seatError.message)
      ? "Their portal login still points at the old committee: the database still allows one Committee Director per committee. Run supabase/migrations/019_allow_multiple_cds.sql, then save again."
      : "Their portal login could not be moved to the new committee.";
  }
  return null;
}

/**
 * Delete the portal login linked to a secretariat member. Only dais logins
 * (CD / ACD) are deleted; an admin or EB account is only unlinked.
 */
export async function deleteSecretariatLogin(memberId: string): Promise<{ ok: boolean; message: string }> {
  // Without the service key no login can have been created from this page.
  const service = createServiceClient();
  if (!service) return { ok: true, message: "" };

  const { data: member, error } = await service
    .from("secretariat_members")
    .select("profile_id")
    .eq("id", memberId)
    .maybeSingle();
  if (error) {
    if (isMissingColumn(error)) return { ok: true, message: "" };
    return { ok: false, message: "Could not read the member's portal login." };
  }
  if (!member?.profile_id) return { ok: true, message: "" };
  const profileId = String(member.profile_id);

  const { data: profile } = await service.from("profiles").select("role").eq("id", profileId).maybeSingle();
  await service
    .from("secretariat_members")
    .update({ profile_id: null, portal_invited_at: null })
    .eq("id", memberId);

  if (!isDaisRole(profile?.role)) {
    return { ok: true, message: "Unlinked their account (it is not a dais login, so it was kept)." };
  }
  const { error: deleteError } = await service.auth.admin.deleteUser(profileId);
  if (deleteError) {
    console.warn("[meritmun/admin] deleteSecretariatLogin", deleteError);
    return { ok: false, message: `Could not delete their portal login: ${deleteError.message}` };
  }
  return { ok: true, message: "Their portal login was deleted." };
}
