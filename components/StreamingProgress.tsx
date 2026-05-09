"use client";

/**
 * StreamingProgress — sticky banner that shows the current pipeline step
 * during a run. TRUST-01 ("live progress per lead").
 */

type Props = {
  message: string | null;
  isRunning: boolean;
  isDone: boolean;
  error: string | null;
};

export default function StreamingProgress({
  message,
  isRunning,
  isDone,
  error,
}: Props) {
  if (!message && !error) return null;

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
      >
        <span className="font-medium">Error: </span>
        {error}
      </div>
    );
  }

  const tone = isDone
    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
    : "border-rule bg-paper text-ink-soft";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-sm ${tone}`}
    >
      {isRunning ? (
        <span
          aria-hidden
          className="block h-3 w-3 flex-shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      ) : isDone ? (
        <CheckIcon />
      ) : null}
      <span className="font-medium">{message}</span>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4 flex-shrink-0"
    >
      <path d="M5 12l4 4L19 6" />
    </svg>
  );
}
