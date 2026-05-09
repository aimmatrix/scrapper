"use client";

import { useEffect, useMemo, useState } from "react";

import type { EmailDraft, ResearchResult } from "@/lib/types";
import CopyButton from "@/components/CopyButton";
import VariantTabs from "@/components/VariantTabs";
import CitedEmailBody from "@/components/CitedEmailBody";
import SourceLink from "@/components/SourceLink";
import StatusCell from "@/components/StatusCell";

type Props = {
  results: ResearchResult[];
  onUpdate: (id: string, patch: Partial<ResearchResult>) => void;
};

const CONFIDENCE_ORDER: Record<EmailDraft["confidence"], number> = {
  high: 0,
  medium: 1,
  low: 2,
};

function formatRelativeTime(iso?: string): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const now = Date.now();
  const diffMs = date.getTime() - now;
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  const divisions = [
    { limit: 60_000, unit: "minute" as const, divisor: 60_000 },
    { limit: 3_600_000, unit: "hour" as const, divisor: 3_600_000 },
    { limit: 86_400_000, unit: "day" as const, divisor: 86_400_000 },
    { limit: 604_800_000, unit: "week" as const, divisor: 604_800_000 },
    { limit: 2_592_000_000, unit: "month" as const, divisor: 2_592_000_000 },
    { limit: Infinity, unit: "year" as const, divisor: 31_536_000_000 },
  ];

  const abs = Math.abs(diffMs);
  if (abs < 60_000) {
    return rtf.format(Math.round(diffMs / 1000), "second");
  }
  for (const { limit, unit, divisor } of divisions) {
    if (abs < limit) {
      const n = Math.round(diffMs / divisor);
      return rtf.format(n, unit);
    }
  }
  return "—";
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return `${s.slice(0, Math.max(0, max - 1))}…`;
}

function confidenceBadgeClass(c: EmailDraft["confidence"]): string {
  switch (c) {
    case "high":
      return "bg-emerald-50 text-emerald-800 ring-emerald-200/70";
    case "medium":
      return "bg-amber-50 text-amber-900 ring-amber-200/70";
    case "low":
    default:
      return "bg-stone-100 text-stone-700 ring-stone-200/80";
  }
}

function EmailOpenerCell({
  result,
  onUpdate,
}: {
  result: ResearchResult;
  onUpdate: (id: string, patch: Partial<ResearchResult>) => void;
}) {
  const variants: EmailDraft[] =
    result.variants && result.variants.length > 0
      ? result.variants
      : result.email
        ? [result.email]
        : [];

  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [editedBody, setEditedBody] = useState(
    variants[0]?.body ?? "",
  );

  // Keep state in sync when upstream data changes
  useEffect(() => {
    const idx = selectedVariantIndex < variants.length ? selectedVariantIndex : 0;
    setEditedBody(variants[idx]?.body ?? "");
    setEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result.lead.id, result.variants, result.email]);

  // Clamp index if variants shrink
  const safeIndex =
    selectedVariantIndex < variants.length ? selectedVariantIndex : 0;
  const current = variants[safeIndex] ?? null;

  const displayBody = editing ? editedBody : (current?.body ?? "");
  const wordCount = displayBody.trim()
    ? displayBody.trim().split(/\s+/).length
    : 0;

  // Empty state — no variants at all
  if (variants.length === 0) {
    return (
      <div className="letter-card rounded-lg p-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-ink-mute">
          <span>Draft opener</span>
          <span>0w</span>
        </div>
        <textarea
          value=""
          readOnly
          rows={6}
          placeholder="Draft will appear here…"
          className="block min-h-[10rem] w-full resize-y border-0 bg-transparent p-0 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink-mute focus:ring-0"
        />
      </div>
    );
  }

  function handleVariantChange(idx: number) {
    setSelectedVariantIndex(idx);
    setEditedBody(variants[idx]?.body ?? "");
    setEditing(false);
  }

  function handleBlur() {
    const prev = current?.body ?? "";
    if (editedBody === prev) return;
    const updatedVariants = variants.map((v, i) =>
      i === safeIndex ? { ...v, body: editedBody, claims: [] } : v,
    );
    onUpdate(result.lead.id, {
      variants: updatedVariants,
      email:
        safeIndex === 0
          ? { ...variants[0], body: editedBody, claims: [] }
          : result.email,
    });
  }

  return (
    <div className="letter-card rounded-lg p-3">
      {/* Top row: eyebrow + word count + edit toggle */}
      <div className="mb-1.5 flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-ink-mute">
        <span>Draft opener</span>
        <div className="flex items-center gap-2">
          <span>{wordCount}w</span>
          <button
            type="button"
            onClick={() => {
              if (!editing) {
                setEditedBody(current?.body ?? "");
              }
              setEditing((e) => !e);
            }}
            className="text-xs normal-case tracking-normal text-ink-mute hover:text-ink"
          >
            {editing ? "View" : "Edit"}
          </button>
        </div>
      </div>

      {/* Variant tabs (only when multiple) + body area */}
      {variants.length > 1 ? (
        <VariantTabs
          variants={variants}
          selectedIndex={safeIndex}
          onChange={handleVariantChange}
          renderVariant={() =>
            editing ? (
              <textarea
                value={editedBody}
                onChange={(e) => setEditedBody(e.target.value)}
                onBlur={handleBlur}
                rows={6}
                placeholder="Draft will appear here…"
                className="block min-h-[10rem] w-full resize-y border-0 bg-transparent p-0 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink-mute focus:ring-0"
              />
            ) : (
              <CitedEmailBody
                body={current.body}
                claims={current.claims ?? []}
                className="text-[15px] leading-relaxed text-ink whitespace-pre-wrap min-h-[10rem]"
              />
            )
          }
        />
      ) : editing ? (
        <textarea
          value={editedBody}
          onChange={(e) => setEditedBody(e.target.value)}
          onBlur={handleBlur}
          rows={6}
          placeholder="Draft will appear here…"
          className="block min-h-[10rem] w-full resize-y border-0 bg-transparent p-0 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink-mute focus:ring-0"
        />
      ) : (
        <CitedEmailBody
          body={current.body}
          claims={current.claims ?? []}
          className="text-[15px] leading-relaxed text-ink whitespace-pre-wrap min-h-[10rem]"
        />
      )}

      {/* Copy active variant */}
      <div className="mt-3 flex items-center justify-end">
        <CopyButton text={current.body} />
      </div>
    </div>
  );
}

function SourceCell({ result }: { result: ResearchResult }) {
  const sig = result.signal;
  if (!sig?.sourceUrl) {
    return (
      <span className="text-sm text-ink-mute" aria-hidden>
        —
      </span>
    );
  }
  return (
    <div className="rounded-lg border border-rule bg-paper/60 p-2.5 md:min-w-[14rem]">
      <SourceLink
        url={sig.sourceUrl}
        title={sig.sourceTitle || "Source"}
        publishedAt={sig.publishedAt}
      />
    </div>
  );
}

function ConfidenceBadge({ email }: { email: EmailDraft | null }) {
  if (!email) {
    return (
      <span className="text-sm text-ink-mute" aria-hidden>
        —
      </span>
    );
  }
  const label =
    email.confidence.slice(0, 1).toUpperCase() + email.confidence.slice(1);
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${confidenceBadgeClass(email.confidence)}`}
    >
      {label}
    </span>
  );
}

export default function ResultsTable({ results, onUpdate }: Props) {
  const [sortKey, setSortKey] = useState<"confidence" | "company">(
    "confidence",
  );
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const sorted = useMemo(() => {
    const copy = [...results];
    copy.sort((a, b) => {
      if (sortKey === "company") {
        const cmp = a.lead.company.localeCompare(b.lead.company, undefined, {
          sensitivity: "base",
        });
        return sortDir === "asc" ? cmp : -cmp;
      }
      const ar = a.email?.confidence
        ? CONFIDENCE_ORDER[a.email.confidence]
        : 999;
      const br = b.email?.confidence
        ? CONFIDENCE_ORDER[b.email.confidence]
        : 999;
      if (ar !== br) return sortDir === "asc" ? ar - br : br - ar;
      return a.lead.company.localeCompare(b.lead.company, undefined, {
        sensitivity: "base",
      });
    });
    return copy;
  }, [results, sortKey, sortDir]);

  function toggleSort(key: "confidence" | "company") {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const sortIndicator = (key: "confidence" | "company") =>
    sortKey === key ? (sortDir === "asc" ? " ↑" : " ↓") : "";

  if (results.length === 0) {
    return (
      <div className="rounded-xl border border-rule bg-paper/60 px-6 py-16 text-center text-sm text-ink-mute">
        Run a search to see leads here.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sort controls — visible on every breakpoint, doesn't hide in <thead> */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold uppercase tracking-[0.14em] text-ink-mute">
          Sort
        </span>
        <button
          type="button"
          onClick={() => toggleSort("confidence")}
          className={`rounded-full border px-3 py-1 font-medium transition-colors ${
            sortKey === "confidence"
              ? "border-brand-300 bg-brand-50 text-brand-700"
              : "border-rule bg-surface text-ink-soft hover:bg-paper"
          }`}
        >
          Confidence{sortIndicator("confidence")}
        </button>
        <button
          type="button"
          onClick={() => toggleSort("company")}
          className={`rounded-full border px-3 py-1 font-medium transition-colors ${
            sortKey === "company"
              ? "border-brand-300 bg-brand-50 text-brand-700"
              : "border-rule bg-surface text-ink-soft hover:bg-paper"
          }`}
        >
          Company{sortIndicator("company")}
        </button>
      </div>

      {/* Card layout at every breakpoint — readable and gives email room to breathe */}
      <ul className="flex flex-col gap-5">
        {sorted.map((r) => (
          <li
            key={r.lead.id}
            className="rounded-2xl border border-rule bg-surface"
          >
            <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:gap-8">
              {/* Left rail: lead identity + signal + source */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <StatusCell status={r.status} error={r.error} />
                  <ConfidenceBadge email={r.email} />
                </div>

                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
                    Lead
                  </div>
                  <div className="mt-1.5 text-base font-semibold text-ink">
                    {r.lead.company || "—"}
                  </div>
                  {r.lead.companyDomain ? (
                    <div className="text-xs text-ink-mute">
                      {r.lead.companyDomain}
                    </div>
                  ) : null}
                  <div className="mt-2 text-sm text-ink-soft">
                    {r.lead.name ?? "—"}
                    {r.lead.role ? (
                      <span className="text-ink-mute">
                        {" · "}
                        {r.lead.role}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
                    Signal
                  </div>
                  <div className="mt-1.5 text-sm text-ink">
                    {r.signal ? truncate(r.signal.title, 120) : "—"}
                  </div>
                  <div className="mt-0.5 text-xs text-ink-mute">
                    {r.signal?.publishedAt
                      ? formatRelativeTime(r.signal.publishedAt)
                      : "—"}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
                    Source
                  </div>
                  <SourceCell result={r} />
                </div>
              </div>

              {/* Right: the deliverable — large, readable, editable */}
              <div className="space-y-3">
                <EmailOpenerCell result={r} onUpdate={onUpdate} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
