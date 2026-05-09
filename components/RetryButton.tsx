"use client";

import { useState, useCallback } from "react";

type Props = {
  onRetry: () => void | Promise<void>;
  size?: "sm" | "md";
};

/**
 * RetryButton — ghost-style button that shows an inline spinner while the
 * retry promise is in flight.
 */
export default function RetryButton({ onRetry, size = "sm" }: Props) {
  const [retrying, setRetrying] = useState(false);

  const handleClick = useCallback(async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  }, [onRetry]);

  const sizeClasses =
    size === "md"
      ? "px-3 py-1.5 text-sm gap-1.5"
      : "px-2 py-1 text-xs gap-1";

  return (
    <button
      type="button"
      disabled={retrying}
      onClick={handleClick}
      className={`inline-flex items-center rounded-md border border-neutral-200 bg-white font-medium text-neutral-700 transition-colors hover:bg-neutral-50 active:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-60 ${sizeClasses}`}
    >
      {retrying && <Spinner />}
      Retry
    </button>
  );
}

function Spinner() {
  return (
    <svg
      aria-hidden="true"
      className="h-3 w-3 animate-spin text-neutral-500"
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  );
}
