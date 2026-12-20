"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { revokeDaisAccess, sendNewDaisPassword } from "@/lib/admin/dais-access-actions";
import type { SecretariatAccess } from "@/lib/admin/dais-access";
import { DAIS_ROLE_LABELS, positionFromRole } from "@/lib/dais/types";

const POSITION_OPTIONS = [
  { value: "cd", label: "CD: Committee Director" },
  { value: "acd", label: "ACD: Assistant Committee Director" },
];

function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** The Portal column of the secretariat table. */
export function PortalCell({ access }: { access: SecretariatAccess | undefined }) {
  if (!access) return <span className="text-xs text-fg-faint">No access</span>;
  return (
    <div className="flex flex-col gap-0.5">
      <span className="flex items-center gap-1.5">
        <span className="inline-flex rounded-sm bg-brand px-1.5 py-0.5 text-xs font-semibold uppercase text-on-brand">
          {access.position ?? "dais"}
        </span>
        <span className="truncate text-xs text-fg">{access.email}</span>
      </span>
      {access.invitedAt ? (
        <span className="text-xs text-fg-faint">Login emailed {formatDate(access.invitedAt)}</span>
      ) : null}
    </div>
  );
}

type PortalAccessSectionProps = {
  /** The member's current login, when they have one. */
  access: SecretariatAccess | undefined;
  memberId: string | undefined;
  /** False until migration 018 has run. */
  ready: boolean;
  defaultRole: string;
  onMessage: (message: string) => void;
};

/**
 * The "Dais portal" part of the secretariat member drawer. Without a login it
 * adds an email and CD/ACD to the form (fields portalEmail, portalPosition),
 * which the drawer uses after saving. With one, it can email a new password
 * or remove the login.
 */
export function PortalAccessSection({
  access,
  memberId,
  ready,
  defaultRole,
  onMessage,
}: PortalAccessSectionProps) {
  const [pending, startTransition] = useTransition();
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  function run(action: () => Promise<{ ok: boolean; message: string }>) {
    startTransition(async () => {
      const result = await action();
      onMessage(result.message);
      setConfirmingRemove(false);
    });
  }

  return (
    <fieldset className="mt-2 flex flex-col gap-3 rounded-sm border border-line bg-surface-inset p-3">
      <legend className="px-1 text-sm font-semibold text-fg">Dais portal (MERITMUN Gavel)</legend>

      {!ready ? (
        <p className="text-sm text-fg-muted">
          Portal logins are off until the dais tables exist. Run{" "}
          <code className="text-xs">supabase/meritmungavel.sql</code> and{" "}
          <code className="text-xs">018_secretariat_portal_access.sql</code> in the Supabase SQL
          editor.
        </p>
      ) : access && memberId ? (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
            <dt className="text-fg-muted">Email</dt>
            <dd className="truncate text-fg">{access.email}</dd>
            <dt className="text-fg-muted">Role</dt>
            <dd className="text-fg">{access.position ? DAIS_ROLE_LABELS[access.position] : "Not seated"}</dd>
            {access.invitedAt ? (
              <>
                <dt className="text-fg-muted">Last emailed</dt>
                <dd className="text-fg">{formatDate(access.invitedAt)}</dd>
              </>
            ) : null}
          </dl>
          <p className="text-xs text-fg-faint">
            Passwords are never stored or shown here. Send a new one if they lost theirs; the old
            one stops working.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              loading={pending && !confirmingRemove}
              loadingLabel="Sending"
              disabled={pending}
              onClick={() => run(() => sendNewDaisPassword(memberId))}
            >
              Send new password
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() =>
                confirmingRemove ? run(() => revokeDaisAccess(memberId)) : setConfirmingRemove(true)
              }
            >
              {confirmingRemove ? "Confirm: delete their login" : "Remove access"}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs text-fg-muted">
            Add an email to create their login. They get a branded email with a password and a
            link to sign in at /dais/login. Leave it empty to list them without a login.{" "}
            <a
              href="/admin/secretariat-hods/email-preview"
              target="_blank"
              rel="noopener"
              className="text-brand-fg underline underline-offset-2 hover:text-fg"
            >
              Preview the email
            </a>
          </p>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-fg">Email</span>
            <Input name="portalEmail" type="email" autoComplete="off" placeholder="chair@example.com" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium text-fg">Portal role</span>
            <Select
              name="portalPosition"
              defaultValue={positionFromRole(defaultRole)}
              options={POSITION_OPTIONS}
            />
          </label>
        </>
      )}
    </fieldset>
  );
}
