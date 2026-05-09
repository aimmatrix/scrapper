"use client";

import { useEffect, useMemo, useRef } from "react";

import type { AgentTimelineEvent } from "@/lib/types";

type Props = {
  /**
   * Append-only stream; oldest first. Prefer `AgentTimelineEvent[]`; `unknown[]`
   * is accepted where the stream is not fully typed yet (see app/page.tsx).
   */
  events: AgentTimelineEvent[] | unknown[];
  isRunning: boolean;
  leadIdToCompany?: Record<string, string>;
};

const DISCOVERY = "__discovery__";

function laneKeyFor(event: AgentTimelineEvent): string {
  return event.leadId ?? DISCOVERY;
}

function orderedLaneKeys(events: AgentTimelineEvent[]): string[] {
  const discoverySeen = events.some((e) => !e.leadId);
  const firstIdx = new Map<string, number>();

  events.forEach((e, i) => {
    const k = laneKeyFor(e);
    if (k === DISCOVERY) return;
    if (!firstIdx.has(k)) firstIdx.set(k, i);
  });

  const leadKeys = [...firstIdx.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([k]) => k);

  const keys: string[] = [];
  if (discoverySeen) keys.push(DISCOVERY);
  keys.push(...leadKeys);
  return keys;
}

function laneLabel(
  key: string,
  leadIdToCompany: Record<string, string> | undefined,
): string {
  if (key === DISCOVERY) return "Discovery";
  return leadIdToCompany?.[key] ?? key.slice(0, 8);
}

function hostnameOnly(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

const timeFmt = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function formatTime(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "—";
  return timeFmt.format(d);
}

function eventSummary(e: AgentTimelineEvent): string {
  switch (e.type) {
    case "thought":
      return e.message;
    case "query":
      return "Search query";
    case "source_scanned":
      return e.title || "Source scanned";
    case "signal_picked":
      return e.signalTitle;
    case "extracting":
      return "Extracting signal";
    case "drafting":
      return "Drafting opener";
    case "lead_done":
      return "Lead complete";
    default:
      return "";
  }
}

function eventDetail(e: AgentTimelineEvent): string | null {
  switch (e.type) {
    case "thought":
      return null;
    case "query":
      return e.query;
    case "source_scanned":
      return hostnameOnly(e.url);
    case "signal_picked":
      return hostnameOnly(e.sourceUrl);
    case "extracting":
      return null;
    case "drafting":
      return e.model;
    case "lead_done":
      return e.confidence;
    default:
      return null;
  }
}

function EventIcon({ event }: { event: AgentTimelineEvent }) {
  const base = "h-3.5 w-3.5 shrink-0 text-ink-soft";
  switch (event.type) {
    case "thought":
      return (
        <svg
          className={base}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />
        </svg>
      );
    case "query":
      return (
        <svg
          className={base}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M21 21l-4.3-4.3" />
        </svg>
      );
    case "source_scanned":
      return (
        <span className="relative inline-flex shrink-0">
          <svg
            className={base}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
            <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
          </svg>
          <span
            className="absolute -bottom-0.5 -right-0.5 flex h-2.5 w-2.5 items-center justify-center rounded-sm bg-surface ring-1 ring-rule"
            aria-hidden
          >
            {event.accepted ? (
              <svg
                className="h-2 w-2 text-emerald-700"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12l4 4L19 6" />
              </svg>
            ) : (
              <svg
                className="h-2 w-2 text-ink-mute"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 6l12 12M6 18L18 6" />
              </svg>
            )}
          </span>
        </span>
      );
    case "signal_picked":
      return (
        <svg
          className={`${base} text-brand-600`}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden
        >
          <path d="M19 21l-7-4.5L5 21V5a2 2 0 012-2h10a2 2 0 012 2v16z" />
        </svg>
      );
    case "extracting":
      return (
        <svg
          className={base}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case "drafting":
      return (
        <svg
          className={base}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
        </svg>
      );
    case "lead_done":
      return <LeadDoneGlyph confidence={event.confidence} />;
  }
}

function LeadDoneGlyph({
  confidence,
}: {
  confidence: "high" | "medium" | "low";
}) {
  if (confidence === "high") {
    return (
      <svg
        className="h-3.5 w-3.5 shrink-0 text-brand-600"
        viewBox="0 0 24 24"
        aria-hidden
      >
        <circle cx="12" cy="12" r="10" fill="currentColor" />
        <path
          d="M7.5 12.5l2.8 2.8 6.2-6.8"
          fill="none"
          stroke="var(--surface)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (confidence === "medium") {
    return (
      <svg
        className="h-3.5 w-3.5 shrink-0 text-brand-600"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M7.5 12.5l2.8 2.8 6.2-6.8" />
      </svg>
    );
  }
  return (
    <svg
      className="h-3.5 w-3.5 shrink-0 text-brand-500"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10" />
      <path
        d="M7.5 12.5l2.8 2.8 6.2-6.8"
        strokeWidth="2"
      />
    </svg>
  );
}

function SkeletonRows() {
  return (
    <div className="space-y-3 pt-2" aria-hidden>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex gap-3 rounded-lg border border-rule bg-paper/60 px-3 py-2.5 animate-pulse"
        >
          <div className="mt-0.5 h-3.5 w-3.5 shrink-0 rounded bg-[var(--rule)]" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-3/4 max-w-[16rem] rounded bg-[var(--rule)]" />
            <div className="h-3 w-1/2 max-w-[10rem] rounded bg-[var(--rule)]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ResearcherCam({
  events: eventsProp,
  isRunning,
  leadIdToCompany,
}: Props) {
  const events = eventsProp as AgentTimelineEvent[];
  const scrollRef = useRef<HTMLDivElement>(null);

  const lanes = useMemo(() => {
    const keys = orderedLaneKeys(events);
    return keys.map((key) => ({
      key,
      label: laneLabel(key, leadIdToCompany),
      items: events.filter((e) => laneKeyFor(e) === key),
    }));
  }, [events, leadIdToCompany]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [events.length]);

  const stepCount = events.length;
  const showIdleEmpty = events.length === 0 && !isRunning;
  const showRunningEmpty = events.length === 0 && isRunning;

  return (
    <section className="flex w-full max-h-[32rem] flex-col rounded-2xl border border-rule bg-surface p-5">
      <div className="mb-4 shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-sm font-semibold tracking-tight text-ink">
            Researcher-cam
          </h2>
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${
              isRunning ? "bg-emerald-600" : "bg-[var(--ink-mute)]"
            }`}
            title={isRunning ? "Live" : "Idle"}
            aria-label={isRunning ? "Live" : "Idle"}
          />
        </div>
        <span className="text-xs font-medium tabular-nums text-ink-mute">
          {stepCount} steps
        </span>
      </div>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden pr-1"
      >
        {showIdleEmpty ? (
          <p className="flex min-h-[8rem] items-center justify-center px-4 py-10 text-center text-sm text-ink-mute">
            Idle. Press Run to watch the agent work.
          </p>
        ) : showRunningEmpty ? (
          <SkeletonRows />
        ) : (
          <div className="space-y-8">
            {lanes.map(({ key, label, items }) => (
              <div key={key}>
                <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
                  {label}
                </h3>
                <ul className="relative space-y-0 border-l border-rule pl-4">
                  {items.map((event, idx) => {
                    const isLast = idx === items.length - 1;
                    const detail = eventDetail(event);
                    return (
                      <li
                        key={`${key}-${event.ts}-${idx}-${event.type}`}
                        className="relative pb-5 last:pb-0"
                      >
                        <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-surface ring-2 ring-rule" />
                        <div className="flex gap-3">
                          <div className="relative flex w-4 shrink-0 justify-center pt-0.5">
                            <EventIcon event={event} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                              <p className="text-sm leading-snug text-ink">
                                {eventSummary(event)}
                              </p>
                              {isLast && isRunning ? (
                                <span
                                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500 animate-pulse"
                                  aria-hidden
                                />
                              ) : null}
                            </div>
                            {detail ? (
                              <p className="mt-0.5 truncate text-xs text-ink-soft">
                                {detail}
                              </p>
                            ) : null}
                            <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-mute">
                              {formatTime(event.ts)}
                            </p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
