"use client";

import { Fragment, useMemo, useState } from "react";
import { KpiCard } from "@/components/admin/KpiCard";
import { PageHeader } from "@/components/admin/PageHeader";
import { StatusBadge } from "@/components/admin/StatusBadge";
import { ChevronDown } from "@/components/icons/ChevronDown";
import { Download } from "@/components/icons/Download";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import type { ReferenceReport, ReferenceSummary } from "@/lib/admin/references";
import { cn, formatAdminDate, formatNumber } from "@/lib/utils";

type SortKey = "name" | "registrations" | "individuals" | "delegations" | "delegates" | "paidDelegates";
type Measure = "delegates" | "registrations";

const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: "name", label: "Reference", numeric: false },
  { key: "registrations", label: "Registrations", numeric: true },
  { key: "individuals", label: "Individuals", numeric: true },
  { key: "delegations", label: "Delegations", numeric: true },
  { key: "delegates", label: "Delegates", numeric: true },
  { key: "paidDelegates", label: "Paid delegates", numeric: true },
];

/** Slices past this fold into "Other" so every slice stays readable. */
const MAX_SLICES = 5;

function csvCell(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function download(name: string, header: string[], rows: (string | number)[][]) {
  const blob = new Blob(
    [[header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function percent(part: number, whole: number): string {
  if (whole === 0) return "0%";
  const value = (part / whole) * 100;
  return `${value < 10 && value % 1 !== 0 ? value.toFixed(1) : Math.round(value)}%`;
}

export function ReferencesClient({ report }: { report: ReferenceReport }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({
    key: "delegates",
    dir: "desc",
  });
  const [open, setOpen] = useState<string | null>(null);
  const [measure, setMeasure] = useState<Measure>("delegates");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = report.references.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.items.some((i) => `${i.name} ${i.code} ${i.institution}`.toLowerCase().includes(q)),
    );
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const primary =
        sort.key === "name" ? a.name.localeCompare(b.name) : a[sort.key] - b[sort.key];
      return primary * factor || a.name.localeCompare(b.name);
    });
  }, [report.references, query, sort]);

  const totals = useMemo(
    () =>
      report.references.reduce(
        (sum, r) => ({
          delegates: sum.delegates + r.delegates,
          paid: sum.paid + r.paidDelegates,
        }),
        { delegates: 0, paid: 0 },
      ),
    [report.references],
  );

  function toggleSort(key: SortKey) {
    setSort((current) =>
      current.key === key
        ? { key, dir: current.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "name" ? "asc" : "desc" },
    );
  }

  function exportSummary() {
    const total = totals.delegates;
    download(
      "meritmun-references-summary.csv",
      [
        "Reference",
        "Registrations",
        "Individuals",
        "Delegations",
        "Delegates",
        "Paid delegates",
        "Share of referred delegates",
      ],
      rows.map((r) => [
        r.name,
        r.registrations,
        r.individuals,
        r.delegations,
        r.delegates,
        r.paidDelegates,
        percent(r.delegates, total),
      ]),
    );
  }

  function exportRegistrations() {
    download(
      "meritmun-references-registrations.csv",
      [
        "Reference",
        "As typed",
        "Type",
        "Name",
        "Code",
        "Institution",
        "Delegates",
        "Payment",
        "Registered",
      ],
      rows.flatMap((r) =>
        r.items.map((i) => [
          r.name,
          i.referredBy,
          i.kind === "delegate" ? "Individual" : "Delegation",
          i.name,
          i.code,
          i.institution,
          i.delegates,
          i.paymentStatus,
          formatAdminDate(i.createdAt),
        ]),
      ),
    );
  }

  const empty = report.references.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="References"
        description="Who brought registrations in, from the optional Reference field on the delegate and delegation forms."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              iconStart={<Download className="size-4" />}
              disabled={empty}
              onClick={exportSummary}
            >
              Export summary
            </Button>
            <Button
              variant="outline"
              size="sm"
              iconStart={<Download className="size-4" />}
              disabled={empty}
              onClick={exportRegistrations}
            >
              Export registrations
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="References"
          value={formatNumber(report.references.length)}
          hint="Distinct names, ignoring case"
        />
        <KpiCard
          label="Referred registrations"
          value={formatNumber(report.referredRegistrations)}
          hint={`${percent(report.referredRegistrations, report.totalRegistrations)} of ${formatNumber(report.totalRegistrations)} registrations`}
        />
        <KpiCard
          label="Delegates via references"
          value={formatNumber(totals.delegates)}
          hint="Delegation rosters counted in full"
        />
        <KpiCard
          label="Paid delegates"
          value={formatNumber(totals.paid)}
          hint={`${percent(totals.paid, totals.delegates)} of referred delegates`}
        />
      </div>

      {empty ? (
        <EmptyState
          title="No references yet"
          body="When delegates or delegations fill in the Reference field, they show up here."
        />
      ) : (
        <>
          <ReferencePie
            references={report.references}
            measure={measure}
            onMeasure={setMeasure}
          />

          <div className="flex flex-wrap items-center gap-2 rounded-sm border border-line bg-surface px-3 py-2.5">
            <Input
              aria-label="Search references"
              placeholder="Search a reference, delegate, code or institution…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-h-9 min-w-[12rem] flex-1 text-sm"
            />
          </div>

          {rows.length === 0 ? (
            <EmptyState title="No matches" body="Nothing matches this search." />
          ) : (
            <div className="overflow-x-auto rounded-sm border border-line bg-surface shadow-sm">
              <table className="w-full min-w-[46rem] border-collapse text-left text-sm">
                <thead className="bg-surface-inset">
                  <tr className="border-b border-line text-xs text-fg-muted">
                    {COLUMNS.map((col) => {
                      const active = sort.key === col.key;
                      return (
                        <th
                          key={col.key}
                          aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                          className={cn("px-3 py-2.5 font-semibold", col.numeric && "text-right")}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-xs hover:text-fg focus-visible:outline-2 focus-visible:outline-focus",
                              active && "text-fg",
                            )}
                          >
                            {col.label}
                            <ChevronDown
                              className={cn(
                                "size-3.5 transition-transform",
                                active ? "opacity-100" : "opacity-30",
                                active && sort.dir === "asc" && "rotate-180",
                              )}
                            />
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <ReferenceRow
                      key={r.key}
                      reference={r}
                      open={open === r.key}
                      onToggle={() => setOpen(open === r.key ? null : r.key)}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ReferenceRow({
  reference: r,
  open,
  onToggle,
}: {
  reference: ReferenceSummary;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <Fragment>
      <tr className="border-b border-line last:border-0">
        <td className="px-3 py-3">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            className="inline-flex items-center gap-1.5 rounded-xs text-left font-semibold text-fg hover:text-brand-fg focus-visible:outline-2 focus-visible:outline-focus"
          >
            <ChevronDown className={cn("size-4 shrink-0 transition-transform", !open && "-rotate-90")} />
            {r.name}
          </button>
        </td>
        <td className="px-3 py-3 text-right tabular-nums">{formatNumber(r.registrations)}</td>
        <td className="px-3 py-3 text-right tabular-nums text-fg-muted">{formatNumber(r.individuals)}</td>
        <td className="px-3 py-3 text-right tabular-nums text-fg-muted">{formatNumber(r.delegations)}</td>
        <td className="px-3 py-3 text-right font-semibold tabular-nums">{formatNumber(r.delegates)}</td>
        <td className="px-3 py-3 text-right tabular-nums">{formatNumber(r.paidDelegates)}</td>
      </tr>
      {open ? (
        <tr className="border-b border-line bg-surface-inset">
          <td colSpan={COLUMNS.length} className="px-3 py-3">
            <ul className="flex flex-col divide-y divide-line">
              {r.items.map((i) => (
                <li key={`${i.kind}-${i.id}`} className="py-2">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <div className="min-w-0">
                      <p className="font-medium text-fg">{i.name}</p>
                      <p className="text-xs text-fg-faint">
                        <span className="font-mono">{i.code}</span> ·{" "}
                        {i.kind === "delegate" ? "Individual" : "Delegation"}
                        {i.kind === "delegate" ? ` · ${i.institution}` : ""} ·{" "}
                        {i.delegates} delegate{i.delegates === 1 ? "" : "s"} · {formatAdminDate(i.createdAt)}
                        {i.referredBy !== r.name ? ` · typed "${i.referredBy}"` : ""}
                      </p>
                    </div>
                    <StatusBadge kind="payment" status={i.paymentStatus} />
                  </div>
                  {i.members?.length ? (
                    <ul
                      aria-label={`${i.name} members`}
                      className="mt-2 ml-3 flex flex-col divide-y divide-line border-l-2 border-line pl-4"
                    >
                      {i.members.map((m) => (
                        <li
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1.5"
                        >
                          <p className="min-w-0 text-sm text-fg">
                            {m.name}
                            {m.isHead ? <span className="text-fg-faint"> (head)</span> : null}
                            <span className="ml-2 font-mono text-xs text-fg-faint">{m.code}</span>
                          </p>
                          <StatusBadge kind="payment" status={m.paymentStatus} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}

type Slice = { key: string; name: string; value: number; color: string };

/** Pie of each reference's share. Top five by size, the rest as "Other". */
function ReferencePie({
  references,
  measure,
  onMeasure,
}: {
  references: ReferenceSummary[];
  measure: Measure;
  onMeasure: (m: Measure) => void;
}) {
  const [hover, setHover] = useState<{ slice: Slice; x: number; y: number } | null>(null);

  const { slices, total } = useMemo(() => {
    const sorted = [...references]
      .map((r) => ({ key: r.key, name: r.name, value: r[measure] }))
      .filter((r) => r.value > 0)
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
    // Colour follows the reference (its rank by delegates), not the slice
    // order of the current measure, so switching measures never repaints.
    const colorOf = new Map(
      [...references]
        .sort((a, b) => b.delegates - a.delegates || a.name.localeCompare(b.name))
        .map((r, i) => [r.key, `var(--ref-${i < MAX_SLICES ? i + 1 : "other"})`]),
    );
    const head = sorted.slice(0, MAX_SLICES).map((s) => ({
      ...s,
      color: colorOf.get(s.key) ?? "var(--ref-other)",
    }));
    const tail = sorted.slice(MAX_SLICES);
    const list: Slice[] = tail.length
      ? [
          ...head,
          {
            key: "__other",
            name: `Other (${tail.length})`,
            value: tail.reduce((sum, s) => sum + s.value, 0),
            color: "var(--ref-other)",
          },
        ]
      : head;
    return { slices: list, total: list.reduce((sum, s) => sum + s.value, 0) };
  }, [references, measure]);

  const size = 220;
  const r = size / 2;
  // Each slice starts where the ones before it end, from twelve o'clock.
  const arcs = slices.map((slice, index) => {
    const before = slices.slice(0, index).reduce((sum, s) => sum + s.value, 0);
    const sweep = total ? (slice.value / total) * Math.PI * 2 : 0;
    const start = -Math.PI / 2 + (total ? (before / total) * Math.PI * 2 : 0);
    const end = start + sweep;
    const large = sweep > Math.PI ? 1 : 0;
    const x1 = r + r * Math.cos(start);
    const y1 = r + r * Math.sin(start);
    const x2 = r + r * Math.cos(end);
    const y2 = r + r * Math.sin(end);
    return {
      slice,
      d:
        sweep >= Math.PI * 2 - 1e-6
          ? null
          : `M ${r} ${r} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`,
    };
  });

  return (
    <section className="ref-viz rounded-sm border border-line bg-surface p-4 shadow-sm">
      <style>{`
        .ref-viz {
          --ref-1: #3987e5; --ref-2: #d95926; --ref-3: #199e70;
          --ref-4: #c98500; --ref-5: #d55181; --ref-other: #7d8a80;
        }
        [data-theme="light"] .ref-viz {
          --ref-1: #2a78d6; --ref-2: #eb6834; --ref-3: #1baf7a;
          --ref-4: #eda100; --ref-5: #e87ba4; --ref-other: #a3a29c;
        }
      `}</style>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-fg">
            Share of {measure === "delegates" ? "referred delegates" : "referred registrations"}
          </h2>
          <p className="mt-0.5 text-xs text-fg-muted">
            Top {MAX_SLICES} references
            {references.length > MAX_SLICES ? ", the rest grouped as Other" : ""}. The table below
            has every figure.
          </p>
        </div>
        <Select
          aria-label="Measure"
          value={measure}
          onChange={(e) => onMeasure(e.target.value as Measure)}
          options={[
            { value: "delegates", label: "By delegates" },
            { value: "registrations", label: "By registrations" },
          ]}
          className="min-h-9 w-44 text-sm"
        />
      </div>

      <div className="mt-4 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
        <div className="relative shrink-0" onMouseLeave={() => setHover(null)}>
          <svg
            viewBox={`-2 -2 ${size + 4} ${size + 4}`}
            width={size}
            height={size}
            role="img"
            aria-label={`Pie chart: ${slices.map((s) => `${s.name} ${percent(s.value, total)}`).join(", ")}`}
          >
            {arcs.map(({ slice, d }) => {
              const common = {
                fill: slice.color,
                // 2px surface gap between slices.
                stroke: "var(--surface)",
                strokeWidth: 2,
                strokeLinejoin: "round" as const,
                tabIndex: 0,
                className: cn(
                  "cursor-default outline-none transition-opacity",
                  hover && hover.slice.key !== slice.key && "opacity-55",
                ),
                onMouseMove: (e: React.MouseEvent<SVGElement>) => {
                  const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
                  setHover({ slice, x: e.clientX - box.left, y: e.clientY - box.top });
                },
                onFocus: () => setHover({ slice, x: r, y: r }),
                onBlur: () => setHover(null),
              };
              return d ? (
                <path key={slice.key} d={d} {...common} />
              ) : (
                <circle key={slice.key} cx={r} cy={r} r={r} {...common} />
              );
            })}
          </svg>
          {hover ? (
            <div
              role="status"
              className="pointer-events-none absolute z-10 min-w-36 rounded-sm border border-line bg-surface-raised px-3 py-2 text-xs shadow-lg"
              style={{
                left: Math.min(hover.x + 12, size - 40),
                top: Math.max(hover.y - 56, -8),
              }}
            >
              <p className="flex items-center gap-1.5 font-semibold text-fg">
                <span className="size-2.5 rounded-full" style={{ background: hover.slice.color }} />
                {hover.slice.name}
              </p>
              <p className="mt-0.5 tabular-nums text-fg-muted">
                {formatNumber(hover.slice.value)} {measure} · {percent(hover.slice.value, total)}
              </p>
            </div>
          ) : null}
        </div>

        <ul className="grid w-full min-w-0 gap-1.5 sm:max-w-md">
          {slices.map((slice) => (
            <li
              key={slice.key}
              onMouseEnter={() => setHover({ slice, x: r, y: r })}
              onMouseLeave={() => setHover(null)}
              className="flex items-center gap-2.5 rounded-xs px-2 py-1 text-sm hover:bg-surface-inset"
            >
              <span className="size-3 shrink-0 rounded-full" style={{ background: slice.color }} />
              <span className="min-w-0 flex-1 truncate text-fg">{slice.name}</span>
              <span className="tabular-nums text-fg-muted">{formatNumber(slice.value)}</span>
              <span className="w-12 text-right font-semibold tabular-nums text-fg">
                {percent(slice.value, total)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
