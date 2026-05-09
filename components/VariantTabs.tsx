"use client";

import {
  useCallback,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";

type Props<T extends { variant?: "direct" | "story" | "question" }> = {
  variants: T[];
  selectedIndex: number;
  onChange: (index: number) => void;
  /** Render the body of the active variant. Keeps this component content-agnostic. */
  renderVariant: (variant: T, index: number) => ReactNode;
};

function tabLabel<T extends { variant?: "direct" | "story" | "question" }>(
  v: T,
  index: number,
): string {
  const raw = v.variant;
  return raw
    ? raw.slice(0, 1).toUpperCase() + raw.slice(1)
    : `Variant ${index + 1}`;
}

function VariantGlyph({ variant }: { variant?: "direct" | "story" | "question" }) {
  const cls = "shrink-0";
  switch (variant) {
    case "direct":
      return (
        <svg
          className={`${cls} h-3 w-2 text-current`}
          viewBox="0 0 8 12"
          fill="currentColor"
          aria-hidden
        >
          <rect x="3" y="1" width="2" height="10" rx="0.5" />
        </svg>
      );
    case "story":
      return (
        <span className={`${cls} text-[0.7rem] leading-none`} aria-hidden>
          &#x275D;
        </span>
      );
    case "question":
      return (
        <span className={`${cls} text-xs font-semibold leading-none`} aria-hidden>
          ?
        </span>
      );
    default:
      return (
        <span className={`${cls} text-[10px] leading-none`} aria-hidden>
          &#8226;
        </span>
      );
  }
}

export default function VariantTabs<
  T extends { variant?: "direct" | "story" | "question" },
>({
  variants,
  selectedIndex,
  onChange,
  renderVariant,
}: Props<T>) {
  const reactId = useId();
  const baseId = `variant-tabs-${reactId.replace(/:/g, "")}`;
  const panelId = `${baseId}-panel`;
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const clamp = useCallback(
    (i: number) =>
      variants.length === 0
        ? 0
        : Math.min(Math.max(0, i), variants.length - 1),
    [variants.length],
  );

  const idx = clamp(selectedIndex);
  const active = variants[idx];
  const showStrip = variants.length > 1;

  const setTabRef = useCallback((i: number, el: HTMLButtonElement | null) => {
    tabRefs.current[i] = el;
  }, []);

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!showStrip) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = Math.min(index + 1, variants.length - 1);
      if (next !== index) {
        onChange(next);
        tabRefs.current[next]?.focus();
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = Math.max(index - 1, 0);
      if (prev !== index) {
        onChange(prev);
        tabRefs.current[prev]?.focus();
      }
    }
  }

  if (variants.length === 0) {
    return null;
  }

  if (!showStrip) {
    const v0 = variants[0];
    return (
      <div className="w-full" key={selectedIndex}>
        {renderVariant(v0, 0)}
      </div>
    );
  }

  return (
    <div className="w-full space-y-3">
      <div
        role="tablist"
        aria-label="Opening line variants"
        className="inline-flex w-full max-w-full rounded-full border border-rule p-0.5"
      >
        {variants.map((v, i) => {
          const selected = i === idx;
          const tabId = `${baseId}-tab-${i}`;
          return (
            <button
              key={tabId}
              ref={(el) => setTabRef(i, el)}
              type="button"
              role="tab"
              id={tabId}
              aria-selected={selected}
              aria-controls={panelId}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(i)}
              onKeyDown={(e) => handleTabKeyDown(e, i)}
              className={
                "inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors " +
                (selected
                  ? "bg-ink text-paper"
                  : "bg-surface text-ink-soft hover:bg-paper")
              }
            >
              <VariantGlyph variant={v.variant} />
              <span className="truncate">{tabLabel(v, i)}</span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={panelId}
        aria-labelledby={`${baseId}-tab-${idx}`}
        key={selectedIndex}
      >
        {active ? renderVariant(active, idx) : null}
      </div>
    </div>
  );
}
