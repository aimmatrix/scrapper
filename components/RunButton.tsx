"use client";

/**
 * RunButton — large primary CTA. Idle / running / done states.
 */

type Props = {
  onClick: () => void;
  disabled: boolean;
  isRunning: boolean;
  isDone: boolean;
};

export default function RunButton({
  onClick,
  disabled,
  isRunning,
  isDone,
}: Props) {
  const label = isRunning ? "Working…" : isDone ? "Run again" : "Run";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || isRunning}
      className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ink px-5 py-2.5 text-sm font-semibold text-paper transition-colors hover:bg-ink-soft focus:outline-none focus:ring-2 focus:ring-brand-300 focus:ring-offset-2 focus:ring-offset-surface disabled:cursor-not-allowed disabled:bg-stone-300 disabled:text-stone-500 sm:w-auto sm:px-7"
    >
      {isRunning ? (
        <>
          <span
            aria-hidden
            className="block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
          />
          {label}
        </>
      ) : (
        <>
          <PlayIcon />
          {label}
        </>
      )}
    </button>
  );
}

function PlayIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-4 w-4"
    >
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}
