"use client";

/**
 * ICPInput — large textarea with rotating placeholder examples and a
 * "Use sample ICP" button. Capped at 500 chars.
 */

import { useEffect, useRef, useState } from "react";

const MAX_CHARS = 500;

const PLACEHOLDERS = [
  "B2B fintech CTOs at Series A companies who raised in the last 90 days",
  "VPs of Engineering at climate tech startups hiring senior platform engineers",
  "Founders of B2B SaaS companies that recently expanded into the EU market",
];

export const SAMPLE_ICP =
  "B2B fintech CTOs at Series A companies who raised in the last 90 days";

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export default function ICPInput({ value, onChange, disabled = false }: Props) {
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const userTouched = useRef(false);

  useEffect(() => {
    if (userTouched.current || value.length > 0) return;
    const id = setInterval(() => {
      setPlaceholderIndex((i) => (i + 1) % PLACEHOLDERS.length);
    }, 3000);
    return () => clearInterval(id);
  }, [value]);

  function handleChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    userTouched.current = true;
    const next = e.target.value.slice(0, MAX_CHARS);
    onChange(next);
  }

  const remaining = MAX_CHARS - value.length;
  const remainingClass =
    remaining < 50
      ? "text-amber-700"
      : remaining < 0
        ? "text-red-700"
        : "text-ink-mute";

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <label
          htmlFor="icp"
          className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft"
        >
          Your ICP
        </label>
        <button
          type="button"
          onClick={() => {
            userTouched.current = true;
            onChange(SAMPLE_ICP);
          }}
          disabled={disabled}
          className="text-xs font-medium text-brand-600 transition-colors hover:text-brand-800 disabled:opacity-50"
        >
          Use sample
        </button>
      </div>
      <textarea
        id="icp"
        value={value}
        onChange={handleChange}
        disabled={disabled}
        rows={4}
        placeholder={`e.g. ${PLACEHOLDERS[placeholderIndex]}`}
        className="w-full resize-y rounded-lg border border-rule bg-surface px-3.5 py-2.5 text-base text-ink transition-colors placeholder:text-ink-mute focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200/60 disabled:cursor-not-allowed disabled:bg-paper disabled:text-ink-mute"
      />
      <div className="flex items-center justify-between text-xs">
        <span className="text-ink-mute">
          One sentence describing who you want to reach.
        </span>
        <span className={remainingClass}>{value.length} / {MAX_CHARS}</span>
      </div>
    </div>
  );
}
