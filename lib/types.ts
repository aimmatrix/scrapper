/**
 * Core data types for Scrapper (post-pivot: ICP-driven discovery).
 *
 * Pipeline:
 *   ResearchRequest -> orchestrator -> ResearchResult[] -> CSV export
 *
 * - `ICP` is the user's target description (Phase 4 collects it).
 * - `Lead` is one company/person the discovery agent surfaced (Phase 2).
 * - `Signal` is the verified, dated, sourced event attached to that lead (Phase 2).
 * - `EmailDraft` is what the drafter produces from {lead, signal, pitch} (Phase 3).
 * - `ResearchResult` ties one lead to its signal + email + status row.
 *
 * Phase 2/3/4 must import from this file only — do not redefine these shapes.
 */

export type ICP = {
  /** Freeform: e.g. "B2B fintech CTOs at Series A who raised in last 90 days". */
  description: string;
  industry?: string;
  role?: string;
  /** "Series A", "Seed", etc. */
  companyStage?: string;
  /** "raised funding", "hiring", "exec move", etc. */
  signalHint?: string;
};

export type Lead = {
  /** Generated, stable across renders. */
  id: string;
  name?: string;
  role?: string;
  /** Company is required — it's the anchor we hang every signal off of. */
  company: string;
  companyDomain?: string;
  /** Original raw row text (for paste mode) or source line, for UI display. */
  raw?: string;
};

export type Signal = {
  type:
    | "funding"
    | "product_launch"
    | "hiring"
    | "exec_move"
    | "expansion"
    | "news"
    | "none";
  title: string;
  /** One sentence. */
  summary: string;
  sourceUrl: string;
  sourceTitle: string;
  /** ISO date string (YYYY-MM-DD or full ISO) when known. */
  publishedAt?: string;
  /** 0-1, used by the ranker. Higher = more specific/recent/credible. */
  specificity: number;
};

export type Citation = {
  /** The exact text span being cited (substring of body[start..end]). */
  text: string;
  /** Inclusive char offset in body where the span begins. */
  start: number;
  /** Exclusive char offset in body where the span ends. */
  end: number;
  /** Source URL — currently always equals signal.sourceUrl. */
  sourceUrl: string;
  /** Source page title for the popover. */
  sourceTitle: string;
  /** Optional ISO date for the popover. */
  publishedAt?: string;
};

export type EmailDraftVariant = "direct" | "story" | "question";

export type EmailDraft = {
  /** Plain text body. Target <80 words. May have <cite> stripped to claims[]. */
  body: string;
  confidence: "high" | "medium" | "low";
  /** Optional debug field, e.g. "matched signal type=funding". */
  rationale?: string;
  /** Extracted citation spans referencing the source signal. Empty when no
   * cites were emitted by the model or post-processor. */
  claims?: Citation[];
  /** When this draft is one of N variants, its angle label. */
  variant?: EmailDraftVariant;
};

export type ResearchResultStatus =
  | "pending"
  | "searching"
  | "extracting"
  | "drafting"
  | "done"
  | "error";

export type ResearchResult = {
  lead: Lead;
  signal: Signal | null;
  /** Primary draft. When variants exist, this equals variants[0] for back-compat. */
  email: EmailDraft | null;
  /** Optional 3-variant set: Direct / Story / Question. UI picks between them. */
  variants?: EmailDraft[];
  status: ResearchResultStatus;
  error?: string;
};

export type ResearchRequest = {
  mode: "icp" | "paste";
  /** Required when mode === 'icp'. */
  icp?: ICP;
  /** Required when mode === 'paste'. */
  leads?: Lead[];
  /** User's "what I sell" paragraph. Always required. */
  pitch: string;
};

/**
 * AgentTimelineEvent — discriminated union surfaced by the orchestrator
 * so the UI can show what the agent is actually doing in real time
 * ("researcher-cam"). Each event carries its own ISO timestamp `ts` so
 * the timeline survives reordering by the SSE transport.
 *
 * `leadId` ties the event to a row in the results table when known.
 * Discovery-phase events (initial Tavily fan-out, ICP parsing) emit
 * with no leadId and are grouped under a synthetic "discovery" lane.
 */
export type AgentTimelineEvent =
  | {
      type: "thought";
      ts: string;
      leadId?: string;
      message: string;
    }
  | {
      type: "query";
      ts: string;
      leadId?: string;
      query: string;
      provider: "tavily" | "mock";
    }
  | {
      type: "source_scanned";
      ts: string;
      leadId?: string;
      url: string;
      title: string;
      /** Whether the signal-ranker accepted this source. */
      accepted: boolean;
    }
  | {
      type: "signal_picked";
      ts: string;
      leadId: string;
      signalTitle: string;
      sourceUrl: string;
    }
  | {
      type: "extracting";
      ts: string;
      leadId: string;
    }
  | {
      type: "drafting";
      ts: string;
      leadId: string;
      model: string;
    }
  | {
      type: "lead_done";
      ts: string;
      leadId: string;
      confidence: "high" | "medium" | "low";
    };
