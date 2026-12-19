"use client";

import { Download } from "@/components/icons/Download";
import type { DelegationAllotmentSheet } from "@/lib/admin/delegation-allotments";

function csvCell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "delegation";
}

/** The same rows as the sheet, as a spreadsheet. */
export function AllotmentsCsvButton({ sheets }: { sheets: DelegationAllotmentSheet[] }) {
  function download() {
    const header = [
      "Delegation",
      "Reference",
      "Delegate",
      "Head delegate",
      "Delegate code",
      "Email",
      "Phone",
      "Committee",
      "Committee name",
      "Allotment",
    ];
    const rows = sheets.flatMap((s) =>
      s.rows.map((r) => [
        s.name,
        s.reference,
        r.name,
        r.isHead ? "Yes" : "",
        r.code,
        r.email,
        r.phone,
        r.committee?.abbr ?? "Not yet allotted",
        r.committee?.name ?? "",
        r.country ?? "",
      ]),
    );
    // BOM so Excel reads names with accents correctly.
    const csv = "\uFEFF" + [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${sheets.length === 1 ? slug(sheets[0]!.name) : "delegation"}-allotments.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    // Plain styles: the print page is always black on white, whatever the theme.
    <button
      type="button"
      disabled={sheets.length === 0}
      onClick={download}
      className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#0F430C]/40 bg-white px-4 text-sm font-semibold text-[#0F430C] transition-colors hover:bg-[#EEF3E6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F430C] disabled:opacity-50"
    >
      <Download className="size-4" />
      Download CSV
    </button>
  );
}
