"use client";

/**
 * PitchInput — single textarea for the user's "what I sell" paragraph
 * (INPUT-02). Sample prefill button for fast demoing.
 */

export const SAMPLE_PITCH =
  "We help fintech CTOs ship compliant infrastructure 10x faster. Our SDK handles SOC2 + PCI scope reduction so engineering teams stop building it from scratch.";

type Props = {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
};

export default function PitchInput({
  value,
  onChange,
  disabled = false,
}: Props) {
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <label
          htmlFor="pitch"
          className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft"
        >
          Your pitch
        </label>
        <button
          type="button"
          onClick={() => onChange(SAMPLE_PITCH)}
          disabled={disabled}
          className="text-xs font-medium text-brand-600 transition-colors hover:text-brand-800 disabled:opacity-50"
        >
          Use sample
        </button>
      </div>
      <textarea
        id="pitch"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        rows={3}
        placeholder="What you sell + ideal customer fit. One paragraph."
        className="w-full resize-y rounded-lg border border-rule bg-surface px-3.5 py-2.5 text-base text-ink transition-colors placeholder:text-ink-mute focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200/60 disabled:cursor-not-allowed disabled:bg-paper disabled:text-ink-mute"
      />
    </div>
  );
}
