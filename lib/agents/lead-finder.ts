/**
 * Lead finder — the signal-first discovery pipeline.
 *
 * Phase 2 (LEAD-01..07, AGENT-01..04). Given a parsed ICP:
 *
 *   1. Build 2-4 Tavily queries via `buildSearchQueries(icp)`.
 *   2. Run those queries in parallel against the search adapter.
 *   3. Flatten + dedupe results by URL.
 *   4. For each result, call `extractLeadFromResult(result, icp, llm)`.
 *      Some return null (e.g. article isn't about a real signal).
 *   5. Dedupe by company (keep the highest-specificity signal per company).
 *   6. For each lead missing a person, call `findDecisionMaker(...)` once.
 *   7. Return up to `limit ?? 20` leads, sorted by signal specificity.
 *
 * Per-result errors never kill the run — every step is wrapped in try/catch.
 *
 * Source URLs are guaranteed to come from the search adapter, never the LLM.
 */

import type { AgentTimelineEvent, ICP, Lead, Signal } from "@/lib/types";
import { getLLMAdapter, type LLMAdapter } from "@/lib/agents/llm";
import {
  getSearchAdapter,
  MockSearchAdapter,
  type SearchAdapter,
  type SearchResult,
} from "@/lib/agents/search";
import { buildSearchQueries } from "@/lib/agents/queries";
import { extractLeadFromResult } from "@/lib/agents/extractor";
import { findDecisionMaker } from "@/lib/agents/researcher";

const SEARCH_MAX_AGE_DAYS = 60;
const SEARCH_MAX_RESULTS = 8;
const DEFAULT_LIMIT = 20;

export type DiscoverLeadsOptions = {
  limit?: number;
  llm?: LLMAdapter;
  search?: SearchAdapter;
  /**
   * Optional callback for "researcher-cam" timeline events. The orchestrator
   * passes its `emitAgent` helper here so each query / source / signal pick is
   * surfaced to the UI in real time. Errors thrown by the callback are caught
   * so a buggy listener can never break discovery.
   */
  onAgentEvent?: (
    event: AgentTimelineEvent | (Omit<AgentTimelineEvent, "ts"> & { ts?: string }),
  ) => void;
};

export async function discoverLeads(
  icp: ICP,
  opts: DiscoverLeadsOptions = {},
): Promise<Array<{ lead: Lead; signal: Signal }>> {
  const llm = opts.llm ?? getLLMAdapter();
  const search = opts.search ?? getSearchAdapter();
  const limit = opts.limit ?? DEFAULT_LIMIT;
  // Detect provider for the `query` event tag. The MockSearchAdapter is the
  // only one we know is "mock" by class — everything else (Tavily today,
  // future adapters) is treated as 'tavily' for the timeline label.
  const provider: "tavily" | "mock" =
    search instanceof MockSearchAdapter ? "mock" : "tavily";
  const emit = (
    event: Parameters<NonNullable<DiscoverLeadsOptions["onAgentEvent"]>>[0],
  ): void => {
    if (!opts.onAgentEvent) return;
    try {
      opts.onAgentEvent(event);
    } catch (err) {
      console.error("discoverLeads: onAgentEvent listener threw", err);
    }
  };

  if (!icp || typeof icp.description !== "string") {
    return [];
  }

  // 1. Build queries.
  const queries = buildSearchQueries(icp);
  if (queries.length === 0) return [];

  // 2. Parallel search. Emit a `query` event per fan-out before firing.
  for (const query of queries) {
    emit({ type: "query", query, provider });
  }
  const searchOutcomes = await Promise.allSettled(
    queries.map((query) =>
      search.search({
        query,
        maxAge: SEARCH_MAX_AGE_DAYS,
        maxResults: SEARCH_MAX_RESULTS,
      }),
    ),
  );

  const allResults: SearchResult[] = [];
  for (const outcome of searchOutcomes) {
    if (outcome.status === "fulfilled") {
      allResults.push(...outcome.value);
    } else {
      console.error("discoverLeads: search failed", outcome.reason);
    }
  }

  // 3. Dedupe by URL.
  const uniqueResults = dedupeByUrl(allResults);
  if (uniqueResults.length === 0) return [];

  // 4. Extract per result (parallel — each call is independent).
  const extractOutcomes = await Promise.allSettled(
    uniqueResults.map((r) => extractLeadFromResult(r, icp, llm)),
  );

  type Pair = { lead: Lead; signal: Signal };
  const pairs: Pair[] = [];
  // Emit `source_scanned` per unique result; `accepted` reflects whether the
  // extractor produced a {lead, signal} pair (the ranker's effective decision
  // at this stage of the pipeline).
  for (let i = 0; i < uniqueResults.length; i += 1) {
    const r = uniqueResults[i];
    const outcome = extractOutcomes[i];
    const accepted =
      outcome.status === "fulfilled" && outcome.value !== null;
    emit({
      type: "source_scanned",
      url: r.url,
      title: r.title,
      accepted,
    });
  }
  for (const outcome of extractOutcomes) {
    if (outcome.status === "fulfilled") {
      if (outcome.value) pairs.push(outcome.value);
    } else {
      console.error("discoverLeads: extraction failed", outcome.reason);
    }
  }

  // 5. Dedupe by company — keep the highest-specificity signal per company.
  const byCompany = new Map<string, Pair>();
  for (const pair of pairs) {
    const key = pair.lead.company.toLowerCase().trim();
    const existing = byCompany.get(key);
    if (!existing || pair.signal.specificity > existing.signal.specificity) {
      byCompany.set(key, pair);
    }
  }
  let deduped = Array.from(byCompany.values());

  // 6. Cap early so we don't waste LLM calls on follow-ups beyond the limit.
  // Sort by specificity first so we keep the best ones.
  deduped.sort((a, b) => b.signal.specificity - a.signal.specificity);
  if (deduped.length > limit) {
    deduped = deduped.slice(0, limit);
  }

  // 7. For each missing person, do ONE follow-up search.
  // Run sequentially-ish via Promise.allSettled — each call is independent
  // but they all hit the same search/LLM adapter so we don't fan out wildly.
  const enriched = await Promise.allSettled(
    deduped.map(async (pair) => {
      if (pair.lead.name) return pair;
      try {
        const found = await findDecisionMaker(
          pair.lead.company,
          pair.lead.role ?? icp.role,
          icp,
          search,
          llm,
        );
        if (found) {
          return {
            lead: {
              ...pair.lead,
              name: found.name ?? pair.lead.name,
              role: found.role ?? pair.lead.role ?? icp.role ?? "Founder/CEO",
            },
            signal: pair.signal,
          } satisfies Pair;
        }
        // Final fallback per LEAD-06.
        return {
          lead: {
            ...pair.lead,
            role: pair.lead.role ?? icp.role ?? "Founder/CEO",
          },
          signal: pair.signal,
        } satisfies Pair;
      } catch (err) {
        console.error(
          `discoverLeads: decision-maker lookup failed for ${pair.lead.company}`,
          err,
        );
        return {
          lead: {
            ...pair.lead,
            role: pair.lead.role ?? icp.role ?? "Founder/CEO",
          },
          signal: pair.signal,
        } satisfies Pair;
      }
    }),
  );

  const final: Pair[] = [];
  for (const outcome of enriched) {
    if (outcome.status === "fulfilled") {
      final.push(outcome.value);
    } else {
      console.error("discoverLeads: enrichment task rejected", outcome.reason);
    }
  }

  // Final sort + cap (defensive).
  final.sort((a, b) => b.signal.specificity - a.signal.specificity);
  const sliced = final.slice(0, limit);
  // Emit `signal_picked` for each finalized lead so the timeline knows which
  // sources actually became leads (vs. merely scanned).
  for (const pair of sliced) {
    emit({
      type: "signal_picked",
      leadId: pair.lead.id,
      signalTitle: pair.signal.title,
      sourceUrl: pair.signal.sourceUrl,
    });
  }
  return sliced;
}

function dedupeByUrl(results: SearchResult[]): SearchResult[] {
  const seen = new Set<string>();
  const out: SearchResult[] = [];
  for (const r of results) {
    if (!r || !r.url) continue;
    const key = r.url.split("#")[0].split("?")[0];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(r);
  }
  return out;
}
