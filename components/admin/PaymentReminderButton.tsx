"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/admin/ConfirmDialog";
import { Mail } from "@/components/icons/Mail";
import { Button } from "@/components/ui/Button";
import {
  listPaymentReminderTargets,
  sendPaymentReminderTo,
  type ReminderTarget,
} from "@/lib/admin/actions";

/**
 * "Send payment reminders": emails every pending registration without a
 * screenshot its amount, the bank accounts, the upload link and the help
 * number. Sends one at a time from the browser so a long list never hits the
 * server's time limit or the email provider's rate limit.
 */
export function PaymentReminderButton({
  onMessage,
}: {
  onMessage: (message: string) => void;
}) {
  const [targets, setTargets] = useState<ReminderTarget[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  async function open() {
    setLoading(true);
    const result = await listPaymentReminderTargets();
    setLoading(false);
    if (!result.ok) {
      onMessage(result.message);
      return;
    }
    if (result.targets.length === 0) {
      onMessage("Nobody to remind: every pending registration has uploaded a screenshot.");
      return;
    }
    setTargets(result.targets);
  }

  async function send() {
    if (!targets) return;
    const list = targets;
    setProgress({ done: 0, total: list.length });
    let sent = 0;
    const failures: string[] = [];
    for (const [index, target] of list.entries()) {
      const result = await sendPaymentReminderTo(target.kind, target.id);
      if (result.ok) sent += 1;
      else failures.push(`${target.name}: ${result.message}`);
      setProgress({ done: index + 1, total: list.length });
    }
    setProgress(null);
    setTargets(null);
    onMessage(
      `Payment reminders sent to ${sent} of ${list.length}.` +
        (failures.length ? ` Not sent: ${failures.slice(0, 3).join(" ")}${failures.length > 3 ? ` and ${failures.length - 3} more.` : ""}` : ""),
    );
  }

  const delegations = targets?.filter((t) => t.kind === "delegation").length ?? 0;
  const individuals = (targets?.length ?? 0) - delegations;

  return (
    <>
      <Button
        variant="secondary"
        size="sm"
        iconStart={<Mail className="size-4" />}
        loading={loading}
        loadingLabel="Checking…"
        onClick={() => void open()}
      >
        Send payment reminders
      </Button>
      <ConfirmDialog
        open={targets !== null}
        onClose={() => {
          if (!progress) setTargets(null);
        }}
        onConfirm={() => void send()}
        title="Send payment reminders?"
        description={
          progress
            ? `Sending ${progress.done} of ${progress.total}… keep this page open.`
            : `Emails ${individuals} individual delegate${individuals === 1 ? "" : "s"} and ${delegations} delegation head${delegations === 1 ? "" : "s"} whose payment is pending and who have not uploaded a screenshot. Each email has the amount due, the bank accounts, their screenshot upload link and the number for questions.`
        }
        confirmLabel={`Send ${targets?.length ?? 0} reminder${targets?.length === 1 ? "" : "s"}`}
        loading={progress !== null}
      />
    </>
  );
}
