"use client";

import { useMemo, useState } from "react";
import { DataTable, type DataTableColumn } from "@/components/admin/DataTable";
import { KpiCard } from "@/components/admin/KpiCard";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { Download } from "@/components/icons/Download";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Select";
import type { SocialDelegate, SocialReport } from "@/lib/admin/socials";
import type { PaymentStatus } from "@/lib/admin/types";
import { formatAdminDate, formatNumber } from "@/lib/utils";

const COLUMNS: DataTableColumn<SocialDelegate>[] = [
  {
    key: "name",
    header: "Delegate",
    render: (d) => (
      <div className="min-w-0">
        <p className="font-semibold text-fg">{d.name}</p>
        <p className="font-mono text-xs text-fg-faint">{d.code}</p>
      </div>
    ),
  },
  {
    key: "institution",
    header: "Institution",
    render: (d) => (
      <div className="min-w-0">
        <p>{d.institution}</p>
        <p className="text-xs text-fg-faint">{registeredAs(d)}</p>
      </div>
    ),
  },
  {
    key: "phone",
    header: "Contact",
    render: (d) => (
      <div className="min-w-0">
        <p className="whitespace-nowrap tabular-nums">{d.phone}</p>
        <p className="text-xs text-fg-faint">{d.email}</p>
      </div>
    ),
  },
  {
    key: "createdAt",
    header: "Registered",
    className: "whitespace-nowrap",
    render: (d) => formatAdminDate(d.createdAt),
  },
  {
    key: "paymentStatus",
    header: "Payment",
    render: (d) => <StatusBadge kind="payment" status={d.paymentStatus} />,
  },
];

function registeredAs(d: SocialDelegate): string {
  if (!d.delegation) return "Individual";
  return d.isHead ? "Delegation (head)" : "Delegation";
}

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function exportCsv(rows: SocialDelegate[]) {
  const lines = [
    ["Name", "Code", "Institution", "Registered as", "Phone", "Email", "Payment", "Registered"],
    ...rows.map((d) => [
      d.name,
      d.code,
      d.institution,
      registeredAs(d),
      d.phone,
      d.email,
      d.paymentStatus,
      formatAdminDate(d.createdAt),
    ]),
  ];
  const blob = new Blob([lines.map((r) => r.map(csvCell).join(",")).join("\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "meritmun-socials.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}

export function SocialsClient({ report }: { report: SocialReport }) {
  const { attending, totalDelegates } = report;
  const [payment, setPayment] = useState("");
  const [type, setType] = useState("");

  const rows = useMemo(
    () =>
      attending.filter(
        (d) =>
          (!payment || d.paymentStatus === payment) &&
          (!type || (type === "delegation") === (d.delegation !== null)),
      ),
    [attending, payment, type],
  );

  const count = (status: PaymentStatus) =>
    attending.filter((d) => d.paymentStatus === status).length;
  const rejected = count("rejected");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Socials"
        description="Delegates who picked the fee with social, including delegation members and co-delegates."
        actions={
          <Button
            variant="outline"
            size="sm"
            iconStart={<Download className="size-4" />}
            disabled={rows.length === 0}
            onClick={() => exportCsv(rows)}
          >
            Export CSV
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Picked social"
          value={formatNumber(attending.length)}
          hint={`Of ${formatNumber(totalDelegates)} registered delegates`}
        />
        <KpiCard
          label="Paid"
          value={formatNumber(count("confirmed"))}
          hint="Payment confirmed"
        />
        <KpiCard
          label="Awaiting payment"
          value={formatNumber(count("pending"))}
          hint={rejected > 0 ? `Plus ${formatNumber(rejected)} rejected` : "Not confirmed yet"}
        />
        <KpiCard
          label="Without social"
          value={formatNumber(totalDelegates - attending.length)}
          hint="Not on this list"
        />
      </div>

      {attending.length === 0 ? (
        <EmptyState
          title="No one yet"
          body="Delegates who register with social show up here."
        />
      ) : (
        <DataTable
          columns={COLUMNS}
          rows={rows}
          rowKey={(d) => d.id}
          searchableKeys={["name", "code", "institution", "delegation", "email", "phone"]}
          searchPlaceholder="Search delegates…"
          emptyState={<EmptyState title="No matches" body="Nothing matches this search or filter." />}
          toolbar={
            <>
              <Select
                aria-label="Filter by payment"
                value={payment}
                onChange={(e) => setPayment(e.target.value)}
                options={[
                  { value: "", label: "All payments" },
                  { value: "confirmed", label: "Confirmed" },
                  { value: "pending", label: "Pending" },
                  { value: "rejected", label: "Rejected" },
                ]}
                className="min-h-9 w-40 text-sm"
              />
              <Select
                aria-label="Filter by registration type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                options={[
                  { value: "", label: "Everyone" },
                  { value: "individual", label: "Individuals" },
                  { value: "delegation", label: "Delegations" },
                ]}
                className="min-h-9 w-40 text-sm"
              />
            </>
          }
        />
      )}
    </div>
  );
}
