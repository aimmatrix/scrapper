/**
 * Signal ranker — pure functions, no I/O.
 *
 * Phase 2 (AGENT-03, AGENT-04): rank signals by specificity so the strongest
 * verified events surface first. Used by the extractor (to populate
 * `Signal.specificity`) and the lead-finder (to dedupe per company and to
 * order final output).
 *
 * Scoring is deterministic and fully unit-testable.
 *
 * Base by signal type:
 *   funding          1.00
 *   exec_move        0.85
 *   product_launch   0.75
 *   expansion        0.65
 *   hiring           0.50
 *   news             0.30
 *   none             0.00
 *
 * Bonuses (additive, then capped at 1.0):
 *   - Dated within 14 days of "now": +0.10
 *   - Source URL on a reputable outlet (techcrunch / reuters / bloomberg /
 *     wsj / forbes / ft.com / theinformation / axios / venturebeat): +0.05
 *
 * Pure: no env reads, no Date.now() at import time.
 */
import type { Signal } from "@/lib/types";

const BASE_BY_TYPE: Record<Signal["type"], number> = {
  funding: 1.0,
  exec_move: 0.85,
  product_launch: 0.75,
  expansion: 0.65,
  hiring: 0.5,
  news: 0.3,
  none: 0.0,
};

const REPUTABLE_HOSTS = [
  "techcrunch.com",
  "reuters.com",
  "bloomberg.com",
  "wsj.com",
  "forbes.com",
  "ft.com",
  "theinformation.com",
  "axios.com",
  "venturebeat.com",
];

const RECENCY_BONUS_DAYS = 14;
const RECENCY_BONUS = 0.1;
const REPUTABLE_BONUS = 0.05;

/**
 * Compute a deterministic specificity score in [0, 1] for a signal.
 * `now` is injectable for testability; defaults to `Date.now()` at call time.
 */
export function specificityScore(signal: Signal, now: number = Date.now()): number {
  let score = BASE_BY_TYPE[signal.type] ?? 0;

  if (signal.publishedAt) {
    const ts = Date.parse(signal.publishedAt);
    if (!Number.isNaN(ts)) {
      const ageDays = (now - ts) / (1000 * 60 * 60 * 24);
      if (ageDays >= 0 && ageDays <= RECENCY_BONUS_DAYS) {
        score += RECENCY_BONUS;
      }
    }
  }

  if (signal.sourceUrl && isReputable(signal.sourceUrl)) {
    score += REPUTABLE_BONUS;
  }

  if (score > 1) score = 1;
  if (score < 0) score = 0;

  // Round to 4dp to keep test snapshots stable.
  return Math.round(score * 10000) / 10000;
}

/**
 * Sort signals descending by specificity.
 * Returns a new array; original is not mutated.
 */
export function rankSignals(signals: Signal[]): Signal[] {
  return [...signals].sort((a, b) => b.specificity - a.specificity);
}

function isReputable(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  // Strip leading "www."
  if (host.startsWith("www.")) host = host.slice(4);
  return REPUTABLE_HOSTS.some((rep) => host === rep || host.endsWith("." + rep));
}
