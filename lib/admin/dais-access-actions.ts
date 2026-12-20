"use server";

import { revalidatePath } from "next/cache";
import { authorizeAction } from "@/lib/admin/auth";
import { deleteSecretariatLogin, generateDaisPassword } from "@/lib/admin/dais-access";
import type { AdminRole } from "@/lib/admin/types";
import { DAIS_ROLE_LABELS, isDaisRole, type DaisRole } from "@/lib/dais/types";
import { sendDaisAccessEmail } from "@/lib/email/gavel";
import { deliveryNote } from "@/lib/email/send";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServiceClient } from "@/lib/supabase/server";

type ActionResult = { ok: boolean; message: string };

/** The page belongs to admin and EB; both may hand out dais logins. */
const STAFF: AdminRole[] = ["admin", "eb"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const NOT_READY =
  "Portal logins need the dais tables. Run supabase/meritmungavel.sql and migration 018_secretariat_portal_access.sql in the Supabase SQL editor first.";

function nowIso(): string {
  return new Date().toISOString();
}

type MemberContext = {
  id: string;
  name: string;
  profileId: string | null;
  committeeId: string;
  committeeName: string;
  committeeAbbr: string;
};

async function loadMember(
  service: NonNullable<ReturnType<typeof createServiceClient>>,
  memberId: string,
): Promise<MemberContext | { error: string }> {
  const { data: member, error } = await service
    .from("secretariat_members")
    .select("id, name, committee_id, profile_id")
    .eq("id", memberId)
    .maybeSingle();
  if (error) {
    return { error: /profile_id|column|schema cache/i.test(error.message) ? NOT_READY : error.message };
  }
  if (!member) return { error: "Secretariat member not found." };

  const { data: committee } = await service
    .from("committees")
    .select("name, abbr")
    .eq("id", member.committee_id)
    .maybeSingle();

  return {
    id: String(member.id),
    name: String(member.name),
    profileId: member.profile_id ? String(member.profile_id) : null,
    committeeId: String(member.committee_id),
    committeeName: String(committee?.name ?? "your committee"),
    committeeAbbr: String(committee?.abbr ?? "Dais"),
  };
}

function setup(): ActionResult | NonNullable<ReturnType<typeof createServiceClient>> {
  if (!isSupabaseConfigured()) {
    return { ok: false, message: "Portal logins need Supabase; this is demo mode." };
  }
  const service = createServiceClient();
  if (!service) {
    return {
      ok: false,
      message: "Add SUPABASE_SERVICE_ROLE_KEY to .env (Supabase → Project Settings → API) so this page can create logins.",
    };
  }
  return service;
}

/**
 * Give a secretariat member a MERITMUN Gavel login: create the account with a
 * generated password, seat them on their committee's dais, and email them
 * their sign-in details and a link to /dais/login.
 */
export async function grantDaisAccess(input: {
  memberId: string;
  email: string;
  position: DaisRole;
}): Promise<ActionResult> {
  const auth = await authorizeAction(STAFF, "create dais portal logins");
  if (!auth.ok) return auth;

  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) return { ok: false, message: "Enter a valid email address." };
  if (!isDaisRole(input.position)) return { ok: false, message: "Choose CD or ACD." };

  const service = setup();
  if ("ok" in service) return service;

  const member = await loadMember(service, input.memberId);
  if ("error" in member) return { ok: false, message: member.error };
  if (member.profileId) {
    return { ok: false, message: `${member.name} already has portal access. Use Send new password instead.` };
  }

  if (input.position === "cd") {
    const { data: existing, error } = await service
      .from("dais_assignments")
      .select("profile_id")
      .eq("committee_id", member.committeeId)
      .eq("position", "cd")
      .maybeSingle();
    if (error) return { ok: false, message: NOT_READY };
    if (existing) {
      return {
        ok: false,
        message: `${member.committeeAbbr} already has a Committee Director with portal access. Make ${member.name} an ACD, or remove the other CD's access first.`,
      };
    }
  }

  const password = generateDaisPassword();
  const { data: created, error: createError } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: member.name, role: input.position },
  });
  if (createError || !created.user) {
    const text = createError?.message.toLowerCase() ?? "";
    if (text.includes("already") || text.includes("registered")) {
      return { ok: false, message: "That email already has an account. Use a different email for the dais login." };
    }
    return { ok: false, message: createError?.message ?? "Supabase did not return the new account." };
  }
  const userId = created.user.id;

  // Undo the login if any later step fails, so a retry starts clean.
  const authAdmin = service.auth.admin;
  async function rollback(message: string): Promise<ActionResult> {
    const { error } = await authAdmin.deleteUser(userId);
    if (error) console.warn("[meritmun/admin] grantDaisAccess rollback", error);
    return { ok: false, message };
  }

  const { error: profileError } = await service
    .from("profiles")
    .upsert({ id: userId, email, full_name: member.name, role: input.position });
  if (profileError) {
    console.warn("[meritmun/admin] grantDaisAccess profile", profileError);
    return rollback(/check constraint|role/i.test(profileError.message) ? NOT_READY : profileError.message);
  }

  const { error: seatError } = await service
    .from("dais_assignments")
    .insert({ profile_id: userId, committee_id: member.committeeId, position: input.position });
  if (seatError) {
    console.warn("[meritmun/admin] grantDaisAccess seat", seatError);
    return rollback(
      /duplicate|dais_one_cd/i.test(seatError.message)
        ? `${member.committeeAbbr} already has a Committee Director with portal access.`
        : NOT_READY,
    );
  }

  const { error: linkError } = await service
    .from("secretariat_members")
    .update({ profile_id: userId, portal_invited_at: nowIso() })
    .eq("id", member.id);
  if (linkError) {
    console.warn("[meritmun/admin] grantDaisAccess link", linkError);
    return rollback(NOT_READY);
  }

  const sent = await sendDaisAccessEmail({
    to: email,
    name: member.name,
    committeeName: member.committeeName,
    committeeAbbr: member.committeeAbbr,
    position: input.position,
    password,
    isReset: false,
    relatedId: member.id,
  });

  revalidatePath("/admin/secretariat-hods");
  const role = DAIS_ROLE_LABELS[input.position];
  if (!sent.ok || sent.mocked) {
    return {
      ok: true,
      message: `${member.name} now has portal access as ${role}. ${deliveryNote(sent)} Then use Send new password to email them a login.`,
    };
  }
  return {
    ok: true,
    message: `${member.name} now has portal access as ${role}. Their password and sign-in link were emailed to ${email}.`,
  };
}

/** Replace a member's password with a new one and email it to them. */
export async function sendNewDaisPassword(memberId: string): Promise<ActionResult> {
  const auth = await authorizeAction(STAFF, "reset dais portal passwords");
  if (!auth.ok) return auth;

  const service = setup();
  if ("ok" in service) return service;

  const member = await loadMember(service, memberId);
  if ("error" in member) return { ok: false, message: member.error };
  if (!member.profileId) return { ok: false, message: `${member.name} has no portal access yet.` };

  const [{ data: profile }, { data: seat }] = await Promise.all([
    service.from("profiles").select("email, role").eq("id", member.profileId).maybeSingle(),
    service.from("dais_assignments").select("position").eq("profile_id", member.profileId).maybeSingle(),
  ]);
  const position = seat?.position ?? profile?.role;
  if (!profile?.email || !isDaisRole(position)) {
    return { ok: false, message: "Their login is not a dais account, so its password is not reset here." };
  }

  const password = generateDaisPassword();
  const { error } = await service.auth.admin.updateUserById(member.profileId, { password });
  if (error) return { ok: false, message: `Could not set a new password: ${error.message}` };

  const sent = await sendDaisAccessEmail({
    to: String(profile.email),
    name: member.name,
    committeeName: member.committeeName,
    committeeAbbr: member.committeeAbbr,
    position,
    password,
    isReset: true,
    relatedId: member.id,
  });
  await service.from("secretariat_members").update({ portal_invited_at: nowIso() }).eq("id", member.id);

  revalidatePath("/admin/secretariat-hods");
  if (!sent.ok || sent.mocked) {
    return { ok: false, message: `Their password was changed, but: ${deliveryNote(sent)}` };
  }
  return { ok: true, message: `A new password was emailed to ${String(profile.email)}. Their old one no longer works.` };
}

/** Delete a member's portal login. They stay on the public committee page. */
export async function revokeDaisAccess(memberId: string): Promise<ActionResult> {
  const auth = await authorizeAction(STAFF, "remove dais portal logins");
  if (!auth.ok) return auth;

  const service = setup();
  if ("ok" in service) return service;

  const result = await deleteSecretariatLogin(memberId);
  revalidatePath("/admin/secretariat-hods");
  if (!result.ok) return result;
  return { ok: true, message: result.message || "They had no portal login." };
}
