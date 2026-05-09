"use client";

/**
 * StatusCell — renders the per-row pipeline state for a ResearchResult.
 *
 * No icon library: small inline SVGs + Tailwind colors only.
 */

import type { ResearchResultStatus } from "@/lib/types";

type Props = {
  status: ResearchResultStatus;
  error?: string;
};

const LABELS: Record<ResearchResultStatus, string> = {
  pending: "Pending",
  searching: "Searching",
  extracting: "Extracting",
  drafting: "Drafting",
  done: "Ready",
  error: "Error",
};

export default function StatusCell({ status, error }: Props) {
  const cls = stylesFor(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${cls.bg} ${cls.text}`}
      title={error ?? LABELS[status]}
    >
      <StatusGlyph status={status} />
      {LABELS[status]}
    </span>
  );
}

function stylesFor(status: ResearchResultStatus): {
  bg: string;
  text: string;
} {
  switch (status) {
    case "done":
      return { bg: "bg-emerald-50 ring-1 ring-emerald-200/70", text: "text-emerald-800" };
    case "error":
      return { bg: "bg-red-50 ring-1 ring-red-200/70", text: "text-red-800" };
    case "pending":
      return { bg: "bg-stone-100 ring-1 ring-stone-200/70", text: "text-stone-700" };
    case "searching":
    case "extracting":
    case "drafting":
    default:
      return { bg: "bg-brand-50 ring-1 ring-brand-200/70", text: "text-brand-700" };
  }
}

function StatusGlyph({ status }: { status: ResearchResultStatus }) {
  if (status === "done") {
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3 w-3"
      >
        <path d="M5 12l4 4L19 6" />
      </svg>
    );
  }
  if (status === "error") {
    return (
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-3 w-3"
      >
        <path d="M6 6l12 12" />
        <path d="M6 18L18 6" />
      </svg>
    );
  }
  // pending / searching / extracting / drafting → little spinner
  return (
    <span
      aria-hidden
      className="block h-2.5 w-2.5 animate-spin rounded-full border border-current border-t-transparent"
    />
  );
}
