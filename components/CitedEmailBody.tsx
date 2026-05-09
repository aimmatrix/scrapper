"use client";

import type { Citation, EmailDraft } from "@/lib/types";

type Props = {
  body: EmailDraft["body"];
  claims: Citation[];
  className?: string;
};

export default function CitedEmailBody({ body, claims, className }: Props) {
  const validClaims = getValidClaims(body, claims);
  const baseClassName = `whitespace-pre-wrap text-ink ${className ?? ""}`.trim();

  if (validClaims.length === 0) {
    return <div className={baseClassName}>{body}</div>;
  }

  const parts: React.ReactNode[] = [];
  let cursor = 0;

  validClaims.forEach((claim, index) => {
    if (claim.start > cursor) {
      parts.push(body.slice(cursor, claim.start));
    }

    const popoverId = `cited-email-source-${index}-${claim.start}-${claim.end}`;
    parts.push(
      <mark
        key={popoverId}
        tabIndex={0}
        role="button"
        aria-describedby={popoverId}
        className="cited-claim group relative cursor-help border-b-2 border-dotted border-brand-300 bg-transparent text-ink transition-colors hover:border-solid hover:border-brand-500 focus:border-solid focus:border-brand-500 focus:outline-none"
      >
        {body.slice(claim.start, claim.end)}
        <div
          id={popoverId}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-20 mb-2 hidden w-max max-w-sm -translate-x-1/2 animate-tail-in whitespace-normal rounded-lg border border-rule bg-surface p-3 text-left shadow-sm group-hover:block group-focus:block group-focus-within:block"
        >
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-mute">
            Source
          </div>
          <div className="mb-1 text-sm font-semibold text-ink">
            {claim.sourceTitle}
          </div>
          {claim.publishedAt ? (
            <div className="mb-2 text-xs text-ink-mute">
              {relativeTime(claim.publishedAt)}
            </div>
          ) : null}
          <a
            href={claim.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all text-xs text-brand-600 hover:text-brand-800"
          >
            {sourceDisplayUrl(claim.sourceUrl)}
          </a>
        </div>
      </mark>,
    );

    cursor = claim.end;
  });

  if (cursor < body.length) {
    parts.push(body.slice(cursor));
  }

  return <div className={baseClassName}>{parts}</div>;
}

function getValidClaims(body: string, claims: Citation[] | undefined): Citation[] {
  return (claims ?? [])
    .slice()
    .sort((a, b) => a.start - b.start)
    .filter((claim, index, sorted) => {
      if (claim.start < 0 || claim.end > body.length || claim.start >= claim.end) {
        return false;
      }
      if (index > 0 && claim.start < sorted[index - 1].end) {
        return false;
      }
      return claim.text === body.slice(claim.start, claim.end);
    });
}

function relativeTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  const diffMs = date.getTime() - Date.now();
  const absMs = Math.abs(diffMs);
  const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ["year", 1000 * 60 * 60 * 24 * 365],
    ["month", 1000 * 60 * 60 * 24 * 30],
    ["week", 1000 * 60 * 60 * 24 * 7],
    ["day", 1000 * 60 * 60 * 24],
    ["hour", 1000 * 60 * 60],
    ["minute", 1000 * 60],
  ];

  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [unit, unitMs] of units) {
    if (absMs >= unitMs) {
      return formatter.format(Math.round(diffMs / unitMs), unit);
    }
  }
  return "just now";
}

function sourceDisplayUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname}${parsed.pathname}`;
  } catch {
    return url;
  }
}
