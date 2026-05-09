"use client";

import type { ReactNode } from "react";
import type { AgentTimelineEvent } from "@/lib/types";

type Props = {
  event: AgentTimelineEvent;
  isLive?: boolean;
  isFirstInLane?: boolean;
};

export default function AgentTimelineItem({
  event,
  isLive = false,
  isFirstInLane = false,
}: Props) {
  const rendered = renderEvent(event);

  return (
    <li
      className={`flex items-start gap-3 border-rule py-2.5 ${
        isFirstInLane ? "" : "border-t"
      }`}
    >
      <div className="flex w-6 flex-shrink-0 items-center justify-end gap-1 pt-0.5 text-brand-700">
        {isLive ? (
          <span
            aria-hidden
            className="h-1.5 w-1.5 flex-shrink-0 animate-pulse rounded-full bg-emerald-500"
          />
        ) : null}
        <span className={`relative flex items-center ${rendered.iconClass ?? ""}`}>
          {rendered.icon}
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="text-sm text-ink">{rendered.primary}</div>
        {rendered.secondary ? (
          <div className="mt-0.5 truncate text-xs text-ink-mute">
            {rendered.secondary}
          </div>
        ) : null}
      </div>

      <time
        dateTime={event.ts}
        className="w-20 flex-shrink-0 pt-0.5 text-right font-mono text-xs tabular-nums text-ink-mute"
      >
        {formatTime(event.ts)}
      </time>
    </li>
  );
}

function renderEvent(event: AgentTimelineEvent): {
  icon: ReactNode;
  primary: ReactNode;
  secondary?: string;
  iconClass?: string;
} {
  switch (event.type) {
    case "thought":
      return {
        icon: <ThoughtIcon />,
        primary: <span className="italic">Thinking…</span>,
        secondary: event.message,
      };
    case "query":
      return {
        icon: <SearchIcon />,
        primary: <>Searching: &quot;{truncate(event.query, 70)}&quot;</>,
        secondary: `via ${event.provider}`,
      };
    case "source_scanned":
      return {
        icon: (
          <>
            <PageIcon />
            <SourceDecisionIcon accepted={event.accepted} />
          </>
        ),
        primary: (
          <>
            Scanned <strong className="font-semibold">{hostnameFor(event.url)}</strong>
          </>
        ),
        secondary: truncate(event.title, 60),
        iconClass: event.accepted ? "text-emerald-700" : "text-ink-mute",
      };
    case "signal_picked":
      return {
        icon: <BookmarkIcon />,
        primary: "Picked signal",
        secondary: truncate(event.signalTitle, 80),
      };
    case "extracting":
      return {
        icon: <GridIcon />,
        primary: "Extracting lead structure",
      };
    case "drafting":
      return {
        icon: <PenIcon />,
        primary: "Drafting opener",
        secondary: `model: ${event.model}`,
      };
    case "lead_done":
      return {
        icon: <ConfidenceIcon />,
        primary: (
          <>
            Done — confidence{" "}
            <strong className="font-semibold">{event.confidence}</strong>
          </>
        ),
        iconClass: confidenceClass(event.confidence),
      };
  }
}

function formatTime(ts: string): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function hostnameFor(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return truncate(url, 38);
  }
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function confidenceClass(confidence: "high" | "medium" | "low"): string {
  switch (confidence) {
    case "high":
      return "text-emerald-700";
    case "medium":
      return "text-amber-700";
    case "low":
      return "text-ink-mute";
  }
}

function ThoughtIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <path d="M7.5 17.5 4 21v-4.5A7.5 7.5 0 0 1 5.5 2h13A3.5 3.5 0 0 1 22 5.5v5A7.5 7.5 0 0 1 14.5 18h-7Z" />
      <path d="M8 8h8" />
      <path d="M8 12h5" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4.5-4.5" />
    </svg>
  );
}

function PageIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7Z" />
      <path d="M14 2v5h5" />
      <path d="M8 13h8" />
      <path d="M8 17h5" />
    </svg>
  );
}

function SourceDecisionIcon({ accepted }: { accepted: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute -bottom-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-surface ${
        accepted ? "text-emerald-600" : "text-ink-mute"
      }`}
    >
      <svg
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="h-2.5 w-2.5"
      >
        {accepted ? (
          <path d="M2.5 6.2 4.8 8.5 9.5 3.5" />
        ) : (
          <>
            <path d="M3.2 3.2 8.8 8.8" />
            <path d="M8.8 3.2 3.2 8.8" />
          </>
        )}
      </svg>
    </span>
  );
}

function BookmarkIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <path d="M4 4h6v6H4z" />
      <path d="M14 4h6v6h-6z" />
      <path d="M4 14h6v6H4z" />
      <path d="M14 14h6v6h-6z" />
    </svg>
  );
}

function PenIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function ConfidenceIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <circle cx="12" cy="12" r="9" />
      <path
        d="m8.5 12.2 2.2 2.2 4.8-5"
        fill="none"
        stroke="currentColor"
        className="text-surface"
      />
    </svg>
  );
}
