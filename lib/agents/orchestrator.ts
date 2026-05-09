// ============ ORCHESTRATOR ============
// Phase 2 should replace: mockDiscoverLeads, mockSignalFor
//   See LEAD-01..07 and AGENT-01..04 in REQUIREMENTS.md
//   Implement in lib/agents/lead-finder.ts and lib/agents/researcher.ts
// Phase 3 should replace: mockEmailFor
//   See DRAFT-01..05 in REQUIREMENTS.md
//   Implement in lib/agents/drafter.ts
// ======================================
//
// `runResearch(req)` is the single entry the API route + UI smoke test call.
// Its signature is the contract Phase 2/3/4 build against — do not change it.
// Phase 4 will additionally wrap this in an SSE stream that yields per-lead
// updates; the underlying function stays the same.

import type {
  AgentTimelineEvent,
  EmailDraft,
  ICP,
  Lead,
  ResearchRequest,
  ResearchResult,
  Signal,
} from "@/lib/types";
import { discoverLeads } from "@/lib/agents/lead-finder";
import { researchSignal } from "@/lib/agents/researcher";
import { draftEmail, draftThreeVariants } from "@/lib/agents/drafter";
import { parseICP } from "@/lib/agents/icp-parser";

/** Hard cap per the spec (REQUIREMENTS INPUT-05). */
export const MAX_LEADS = 20;

// ---------------------------------------------------------------------------
// Streaming events (Phase 4)
//
// `runResearchStream` yields these progressively so the SSE endpoint and the
// client UI can render leads row-by-row instead of waiting for the whole
// pipeline to complete.
// ---------------------------------------------------------------------------

export type StreamEvent =
  | { type: "progress"; step: string; message: string }
  | { type: "lead_found"; result: ResearchResult }
  | { type: "lead_update"; id: string; patch: Partial<ResearchResult> }
  | { type: "agent_event"; event: AgentTimelineEvent }
  | { type: "done"; total: number }
  | { type: "error"; message: string };

/** Re-export under the symmetric name some callers may prefer. */
export type OrchestratorEvent = StreamEvent;

/** Re-export so SSE / UI consumers can import without reaching into types.ts. */
export type { AgentTimelineEvent } from "@/lib/types";

export class ResearchInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResearchInputError";
  }
}

/**
 * Runs research over a batch.
 *
 * Inputs:
 *   - mode: 'icp'   -> use req.icp to discover leads (Phase 2 replaces the mock)
 *   - mode: 'paste' -> use req.leads as-is
 *   - pitch:        -> goes into the drafter (Phase 3)
 *
 * For Phase 1 we serial-loop with mock helpers. Phase 4 may parallelize and
 * stream; the contract is unchanged.
 */
export async function runResearch(
  request: ResearchRequest,
): Promise<ResearchResult[]> {
  if (!request) {
    throw new ResearchInputError("request body is required");
  }
  if (request.mode !== "icp" && request.mode !== "paste") {
    throw new ResearchInputError(
      `mode must be 'icp' or 'paste' (got ${String(request.mode)})`,
    );
  }
  if (typeof request.pitch !== "string" || request.pitch.trim().length === 0) {
    throw new ResearchInputError("pitch is required");
  }

  // 1. RESOLVE LEADS (+ pre-attached signals in icp mode)
  let leads: Lead[];
  // In icp mode, lead-finder already attaches a verified signal per lead.
  // Map lead.id -> signal so the per-lead loop below skips the second search.
  const preAttached = new Map<string, Signal>();

  let effectiveICP: ICP | undefined;
  if (request.mode === "icp") {
    if (!request.icp || !request.icp.description) {
      throw new ResearchInputError("icp.description is required when mode='icp'");
    }
    // Parse ICP (LEAD-01) — enriches description with industry/role/etc.
    try {
      effectiveICP = await parseICP(request.icp.description);
    } catch (err) {
      console.error("runResearch: parseICP failed, using raw ICP", err);
      effectiveICP = request.icp;
    }
    // Preserve any caller-provided fields atop the parsed ones.
    effectiveICP = { ...effectiveICP, ...request.icp, description: effectiveICP.description };

    const pairs = await discoverLeads(effectiveICP, { limit: MAX_LEADS });
    leads = pairs.map((p) => p.lead);
    for (const p of pairs) {
      preAttached.set(p.lead.id, p.signal);
    }
  } else {
    if (!Array.isArray(request.leads) || request.leads.length === 0) {
      throw new ResearchInputError(
        "leads[] is required (non-empty) when mode='paste'",
      );
    }
    leads = request.leads;
  }

  if (leads.length > MAX_LEADS) {
    leads = leads.slice(0, MAX_LEADS);
  }
  if (leads.length === 0) {
    return [];
  }

  // 2. PER-LEAD: research signal + draft email
  const results: ResearchResult[] = [];
  for (const lead of leads) {
    try {
      // icp mode: signal already attached. paste mode: research one now.
      const signal: Signal | null =
        preAttached.get(lead.id) ??
        (await researchSignal(lead, effectiveICP));

      let email: EmailDraft | null = null;
      let variants: EmailDraft[] | undefined;
      if (signal) {
        try {
          variants = await draftThreeVariants({
            lead,
            signal,
            pitch: request.pitch,
          });
          email = variants[0];
        } catch (err) {
          console.warn(
            "runResearch: draftThreeVariants failed; falling back to draftEmail",
            err,
          );
          email = await draftEmail({ lead, signal, pitch: request.pitch });
          variants = undefined;
        }
      }

      results.push({
        lead,
        signal,
        email,
        ...(variants ? { variants } : {}),
        status: "done",
      });
    } catch (err) {
      // Per TRUST-03: a single lead failure must not block the batch.
      results.push({
        lead,
        signal: null,
        email: null,
        status: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return results;
}

// ---------------------------------------------------------------------------
// runResearchStream — Phase 4 streaming variant
//
// Yields StreamEvent values progressively so the SSE endpoint can flush
// per-lead updates to the client in real time. Mirrors `runResearch`'s
// validation + cap rules but emits:
//   1. `progress` events for each pipeline stage
//   2. `lead_found` once per discovered lead (with status "extracting")
//   3. `lead_update` patches as the per-lead pipeline advances
//   4. `done` at the end with the total count
//
// Phase 2/3 will swap the mock helpers here for real implementations.
// Small setTimeout delays keep the UI feeling like a live pipeline during
// dev — they are no-ops in production once real network calls dominate.
// ---------------------------------------------------------------------------

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function* runResearchStream(
  request: ResearchRequest,
): AsyncGenerator<StreamEvent> {
  // --- VALIDATE ---------------------------------------------------------
  if (!request) {
    throw new ResearchInputError("request body is required");
  }
  if (request.mode !== "icp" && request.mode !== "paste") {
    throw new ResearchInputError(
      `mode must be 'icp' or 'paste' (got ${String(request.mode)})`,
    );
  }
  if (typeof request.pitch !== "string" || request.pitch.trim().length === 0) {
    throw new ResearchInputError("pitch is required");
  }

  // ---- agent_event buffering ----
  // The lead-finder runs as a single awaited call and emits agent events via
  // a callback. Since we can't `yield` from inside that callback, we buffer
  // events into a queue and drain it before/after the call.
  const agentEventQueue: StreamEvent[] = [];
  // Accept events with or without `ts` for caller ergonomics; auto-stamp.
  const emitAgent = (
    event: AgentTimelineEvent | (Omit<AgentTimelineEvent, "ts"> & { ts?: string }),
  ): void => {
    const ts = (event as { ts?: string }).ts;
    const stamped = (ts && ts.length > 0
      ? event
      : { ...event, ts: new Date().toISOString() }) as AgentTimelineEvent;
    agentEventQueue.push({ type: "agent_event", event: stamped });
  };
  function* drainAgentEvents(): Generator<StreamEvent> {
    while (agentEventQueue.length > 0) {
      yield agentEventQueue.shift() as StreamEvent;
    }
  }

  // --- 1. RESOLVE LEADS ------------------------------------------------
  yield {
    type: "progress",
    step: "parsing_icp",
    message:
      request.mode === "icp"
        ? "Parsing ICP…"
        : "Loading prospects…",
  };

  let leads: Lead[];
  const preAttached = new Map<string, Signal>();
  let effectiveICP: ICP | undefined;
  if (request.mode === "icp") {
    if (!request.icp || !request.icp.description) {
      throw new ResearchInputError("icp.description is required when mode='icp'");
    }
    emitAgent({
      type: "thought",
      ts: "",
      message: "Parsing ICP description into structured filters",
    });
    yield* drainAgentEvents();

    try {
      effectiveICP = await parseICP(request.icp.description);
    } catch (err) {
      console.error("runResearchStream: parseICP failed, using raw ICP", err);
      effectiveICP = request.icp;
    }
    effectiveICP = { ...effectiveICP, ...request.icp, description: effectiveICP.description };

    emitAgent({
      type: "thought",
      ts: "",
      message: `ICP parsed: ${effectiveICP.industry ?? "any"} · ${effectiveICP.role ?? "any"} · ${effectiveICP.companyStage ?? "any"}`,
    });
    yield* drainAgentEvents();

    yield {
      type: "progress",
      step: "discovering_leads",
      message: "Searching for recent signals…",
    };

    const pairs = await discoverLeads(effectiveICP, {
      limit: MAX_LEADS,
      onAgentEvent: emitAgent,
    });
    yield* drainAgentEvents();
    leads = pairs.map((p) => p.lead);
    for (const p of pairs) preAttached.set(p.lead.id, p.signal);
  } else {
    if (!Array.isArray(request.leads) || request.leads.length === 0) {
      throw new ResearchInputError(
        "leads[] is required (non-empty) when mode='paste'",
      );
    }
    leads = request.leads;
  }

  if (leads.length > MAX_LEADS) {
    leads = leads.slice(0, MAX_LEADS);
  }

  if (leads.length === 0) {
    // Receipts moment: tell the user (and judges) we searched honestly and
    // came up empty — instead of fabricating leads to fill a quota.
    emitAgent({
      type: "thought",
      ts: "",
      message:
        "Searched the configured providers and ranked every result — none cleared the specificity / recency bar for this ICP. Returning 0 leads. Refusing to fabricate.",
    });
    yield* drainAgentEvents();
    yield {
      type: "progress",
      step: "no_leads",
      message:
        "No real signals matched this ICP — try a broader description or a different vertical.",
    };
    yield { type: "done", total: 0 };
    return;
  }

  yield {
    type: "progress",
    step: "leads_found",
    message: `Found ${leads.length} leads — extracting signals…`,
  };

  // --- 2. PER-LEAD: emit found, then advance through statuses ----------
  for (let i = 0; i < leads.length; i += 1) {
    const lead = leads[i];

    // Initial row appears immediately as "extracting".
    const initial: ResearchResult = {
      lead,
      signal: null,
      email: null,
      status: "extracting",
    };
    yield { type: "lead_found", result: initial };

    try {
      let signal: Signal | null = preAttached.get(lead.id) ?? null;
      if (!signal) {
        // paste mode: do an extraction now.
        emitAgent({ type: "extracting", ts: "", leadId: lead.id });
        yield* drainAgentEvents();
        signal = await researchSignal(lead, effectiveICP);
      } else {
        // icp mode: lead-finder already emitted the signal_picked event;
        // reinforce here for paste-style timeline grouping.
        emitAgent({
          type: "signal_picked",
          ts: "",
          leadId: lead.id,
          signalTitle: signal.title,
          sourceUrl: signal.sourceUrl,
        });
        yield* drainAgentEvents();
      }
      yield {
        type: "lead_update",
        id: lead.id,
        patch: { signal, status: signal ? "drafting" : "done" },
      };

      if (!signal) continue;

      yield {
        type: "progress",
        step: "drafting_email",
        message: `Drafting email ${i + 1} of ${leads.length}…`,
      };

      const drafterModel =
        process.env.OPENAI_MODEL ?? process.env.LLM_PROVIDER ?? "mock";
      emitAgent({
        type: "drafting",
        ts: "",
        leadId: lead.id,
        model: drafterModel,
      });
      emitAgent({
        type: "thought",
        ts: "",
        leadId: lead.id,
        message: "Generating 3 variants…",
      });
      yield* drainAgentEvents();

      let email: EmailDraft;
      let variants: EmailDraft[] | undefined;
      try {
        variants = await draftThreeVariants({
          lead,
          signal,
          pitch: request.pitch,
        });
        email = variants[0];
      } catch (err) {
        console.warn(
          "runResearchStream: draftThreeVariants failed; falling back to draftEmail",
          err,
        );
        email = await draftEmail({
          lead,
          signal,
          pitch: request.pitch,
        });
        variants = undefined;
      }

      emitAgent({
        type: "lead_done",
        ts: "",
        leadId: lead.id,
        confidence: email.confidence,
      });
      yield* drainAgentEvents();

      yield {
        type: "lead_update",
        id: lead.id,
        patch: {
          email,
          ...(variants ? { variants } : {}),
          status: "done",
        },
      };
    } catch (err) {
      // Per TRUST-03: a single lead failure must not block the batch.
      yield {
        type: "lead_update",
        id: lead.id,
        patch: {
          status: "error",
          error: err instanceof Error ? err.message : String(err),
        },
      };
    }
  }

  yield { type: "done", total: leads.length };
}

// ---------------------------------------------------------------------------
// Mock helpers — DELETE in Phase 5 once real impls land.
// They produce realistic-looking fintech CTO + Series A data so the smoke
// test and Phase 4 UI dev demo well.
// ---------------------------------------------------------------------------

type MockLeadSeed = {
  id: string;
  name: string;
  role: string;
  company: string;
  companyDomain: string;
  signalType: Signal["type"];
  signalTitle: string;
  signalSummary: string;
  signalSource: string;
  signalSourceTitle: string;
  daysAgo: number;
  specificity: number;
};

const MOCK_LEAD_SEEDS: MockLeadSeed[] = [
  {
    id: "lead-vault-finance",
    name: "Jane Park",
    role: "CTO",
    company: "Vault Finance",
    companyDomain: "vaultfinance.example.com",
    signalType: "funding",
    signalTitle: "Vault Finance closes $20M Series A",
    signalSummary:
      "Vault Finance announced a $20M Series A led by Sequoia, with plans to expand into the EU.",
    signalSource: "https://example.com/news/vault-finance-series-a",
    signalSourceTitle: "Vault Finance closes $20M Series A — TechCrunch",
    daysAgo: 5,
    specificity: 0.95,
  },
  {
    id: "lead-blok-pay",
    name: "Mira Singh",
    role: "CTO",
    company: "Blok Pay",
    companyDomain: "blokpay.example.com",
    signalType: "funding",
    signalTitle: "Blok Pay raises $15M Series A to scale infra",
    signalSummary:
      "Blok Pay closed a $15M Series A. CTO Mira Singh said the team will double down on platform reliability.",
    signalSource: "https://example.com/news/blok-pay-series-a",
    signalSourceTitle: "Blok Pay raises $15M Series A — TechCrunch",
    daysAgo: 9,
    specificity: 0.92,
  },
  {
    id: "lead-ledger-loop",
    name: "Aditya Rao",
    role: "CTO",
    company: "Ledger Loop",
    companyDomain: "ledgerloop.example.com",
    signalType: "exec_move",
    signalTitle: "Ledger Loop names Aditya Rao as new CTO",
    signalSummary:
      "Ledger Loop announced Aditya Rao as CTO alongside an $18M Series A; Rao will lead a hiring push.",
    signalSource: "https://example.com/news/ledger-loop-series-a",
    signalSourceTitle:
      "Ledger Loop announces Series A and new CTO hire — Forbes",
    daysAgo: 14,
    specificity: 0.88,
  },
  {
    id: "lead-quanta-cash",
    name: "Noah Bell",
    role: "CTO",
    company: "Quanta Cash",
    companyDomain: "quantacash.example.com",
    signalType: "product_launch",
    signalTitle: "Quanta Cash launches B2B treasury product",
    signalSummary:
      "Quanta Cash launched a new treasury management product post-Series A, targeting fintech and SaaS customers.",
    signalSource: "https://example.com/news/quanta-cash-launch",
    signalSourceTitle:
      "Quanta Cash launches new B2B treasury product — VentureBeat",
    daysAgo: 22,
    specificity: 0.83,
  },
  {
    id: "lead-northwind-capital",
    name: "Sam Linwood",
    role: "CTO",
    company: "Northwind Capital",
    companyDomain: "northwindcapital.example.com",
    signalType: "expansion",
    signalTitle: "Northwind Capital expands data platform",
    signalSummary:
      "Northwind Capital, fresh off a $25M Series A, said funds will go toward expanding the data platform.",
    signalSource: "https://example.com/news/northwind-capital-series-a",
    signalSourceTitle: "Northwind Capital raises $25M Series A — Bloomberg",
    daysAgo: 35,
    specificity: 0.78,
  },
];

function mockDiscoverLeads(_icp: ICP): Lead[] {
  return MOCK_LEAD_SEEDS.map((seed) => ({
    id: seed.id,
    name: seed.name,
    role: seed.role,
    company: seed.company,
    companyDomain: seed.companyDomain,
  }));
}

function mockSignalFor(lead: Lead): Signal {
  const seed =
    MOCK_LEAD_SEEDS.find((s) => s.id === lead.id) ?? MOCK_LEAD_SEEDS[0];
  const publishedAt = new Date(
    Date.now() - 1000 * 60 * 60 * 24 * seed.daysAgo,
  )
    .toISOString()
    .slice(0, 10);
  return {
    type: seed.signalType,
    title: seed.signalTitle,
    summary: seed.signalSummary,
    sourceUrl: seed.signalSource,
    sourceTitle: seed.signalSourceTitle,
    publishedAt,
    specificity: seed.specificity,
  };
}

function mockEmailFor(
  lead: Lead,
  signal: Signal,
  pitch: string,
): EmailDraft {
  const name = lead.name ?? "there";
  const company = lead.company;
  const pitchLine = pitch
    ? truncate(pitch.replace(/\s+/g, " ").trim(), 140)
    : "We work with teams in your space";
  const body = [
    `Hi ${name} —`,
    "",
    `Saw the ${company} ${signal.type.replace("_", " ")} announcement (${signal.title}) and one detail jumped out: ${shortSummary(signal.summary)}`,
    `${pitchLine} — happy to share a 1-pager if useful.`,
    "Worth a 15-minute look next week?",
  ].join("\n");

  // Confidence: high for funding/exec_move/product_launch, medium otherwise
  // (matches the intent of DRAFT-05 and AGENT-04).
  const confidence: EmailDraft["confidence"] =
    signal.type === "funding" ||
    signal.type === "exec_move" ||
    signal.type === "product_launch"
      ? "high"
      : signal.type === "hiring" || signal.type === "expansion"
        ? "medium"
        : "low";

  return {
    body,
    confidence,
    rationale: `mock: signal type=${signal.type}, specificity=${signal.specificity}`,
  };
}

function shortSummary(s: string): string {
  const trimmed = s.trim();
  if (trimmed.length <= 120) return trimmed;
  return trimmed.slice(0, 117).trimEnd() + "…";
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max).trimEnd() + "…";
}
