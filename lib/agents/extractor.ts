/**
 * Lead extractor — turns ONE Tavily SearchResult into {lead, signal} via LLM.
 *
 * Phase 2 (LEAD-03, LEAD-07, AGENT-01..04):
 *   - Wraps the article in <source>...</source> tags so prompt injection
 *     inside the snippet can't break out of the user message.
 *   - LLM returns strict JSON: {company, person?, role?, signal_type,
 *     signal_title, signal_summary} or null.
 *   - Source URL is **always** copied from `result.url`, never from the LLM
 *     output — this is the hallucination guard.
 *   - Source title is copied from `result.title` for the same reason.
 *   - publishedAt is copied from `result.publishedDate` if present.
 *   - specificity is computed deterministically via signal-ranker.
 *
 * If the LLM signals "this article doesn't actually contain a lead" (returns
 * null or a clearly bogus payload), we return null and the lead-finder skips.
 */

import type { ICP, Lead, Signal } from "@/lib/types";
import type { SearchResult } from "@/lib/agents/search";
import { getLLMAdapter, type LLMAdapter } from "@/lib/agents/llm";
import { specificityScore } from "@/lib/agents/signal-ranker";

type ExtractedRaw = {
  company?: string;
  companyDomain?: string;
  person?: string;
  role?: string;
  signal_type?: Signal["type"];
  signal_title?: string;
  signal_summary?: string;
};

const VALID_SIGNAL_TYPES: ReadonlyArray<Signal["type"]> = [
  "funding",
  "product_launch",
  "hiring",
  "exec_move",
  "expansion",
  "news",
  "none",
];

const SYSTEM_PROMPT =
  "You extract structured outbound-prospecting leads from a single news article. " +
  "Reply with strict JSON only — no prose, no markdown fences. " +
  "Schema: " +
  '{"company": string, "person": string|null, "role": string|null, ' +
  '"signal_type": "funding"|"product_launch"|"hiring"|"exec_move"|"expansion"|"news"|"none", ' +
  '"signal_title": string, "signal_summary": string}. ' +
  "If the article does not describe a real, recent business event matching the user's ICP, " +
  "OR if it does not name a clearly identifiable company, " +
  'reply with the literal string null. ' +
  "Never invent a person — leave person and role as null if the article doesn't name them. " +
  "signal_summary must be ONE sentence describing what happened, not commentary.";

export async function extractLeadFromResult(
  result: SearchResult,
  icp: ICP,
  llm: LLMAdapter = getLLMAdapter(),
): Promise<{ lead: Lead; signal: Signal } | null> {
  if (!result || !result.url || !result.title) {
    return null;
  }

  const userPrompt = buildUserPrompt(result, icp);

  let raw: string;
  try {
    raw = await llm.complete({
      system: SYSTEM_PROMPT,
      user: userPrompt,
      maxTokens: 400,
      temperature: 0.2,
    });
  } catch (err) {
    console.error("extractLeadFromResult: LLM call failed", err);
    return null;
  }

  if (isLiteralNull(raw)) return null;

  const parsed = parseJsonLoose(raw);
  if (!parsed) return null;

  const company = sanitizeStr(parsed.company);
  if (!company) return null;

  const signalType = pickSignalType(parsed.signal_type);
  // Drop non-events outright; the pipeline cares about real signals only.
  if (signalType === "none") return null;

  const signalTitle = sanitizeStr(parsed.signal_title) ?? result.title;
  const signalSummary =
    sanitizeStr(parsed.signal_summary) ?? truncate(result.snippet ?? "", 240);

  // ---- HALLUCINATION GUARD ----
  // sourceUrl + sourceTitle MUST come from `result`, not the LLM output.
  const partialSignal: Signal = {
    type: signalType,
    title: signalTitle,
    summary: signalSummary,
    sourceUrl: result.url,
    sourceTitle: result.title,
    publishedAt: result.publishedDate,
    specificity: 0, // overwritten below
  };
  partialSignal.specificity = specificityScore(partialSignal);

  const personName = sanitizeStr(parsed.person);
  const role = sanitizeStr(parsed.role);

  const lead: Lead = {
    id: stableId(company, personName),
    company,
    name: personName,
    role,
    companyDomain: sanitizeStr(parsed.companyDomain) ?? deriveDomain(result.url),
    raw: result.title,
  };

  return { lead, signal: partialSignal };
}

function buildUserPrompt(result: SearchResult, icp: ICP): string {
  const icpDesc = (icp.description ?? "").slice(0, 400);
  return [
    "EXTRACT_LEAD",
    "",
    "User's ICP (target customers):",
    "<icp>",
    icpDesc,
    "</icp>",
    "",
    "News article to analyze:",
    "<source>",
    `Title: ${truncate(result.title ?? "", 200)}`,
    `URL: ${result.url}`,
    result.publishedDate ? `Published: ${result.publishedDate}` : "",
    "Snippet:",
    truncate(result.snippet ?? "", 1200),
    "</source>",
    "",
    "Return strict JSON per schema, OR the literal string null if this article",
    "does not describe a real recent event matching the ICP.",
  ]
    .filter(Boolean)
    .join("\n");
}

function isLiteralNull(raw: string): boolean {
  if (!raw) return true;
  const trimmed = raw.trim().toLowerCase().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  return trimmed === "null" || trimmed === '"null"';
}

function parseJsonLoose(raw: string): ExtractedRaw | null {
  if (!raw) return null;
  let s = raw.trim();
  if (s.startsWith("```")) {
    s = s.replace(/^```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  }
  const match = s.match(/\{[\s\S]*\}/);
  if (match) s = match[0];
  try {
    const parsed = JSON.parse(s);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as ExtractedRaw;
    }
  } catch {
    return null;
  }
  return null;
}

function pickSignalType(value: unknown): Signal["type"] {
  if (typeof value !== "string") return "news";
  const lower = value.trim().toLowerCase().replace(/[\s-]+/g, "_") as Signal["type"];
  if (VALID_SIGNAL_TYPES.includes(lower)) return lower;
  return "news";
}

function sanitizeStr(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "none") {
    return undefined;
  }
  // Cap to keep payloads sane.
  return trimmed.length > 600 ? trimmed.slice(0, 600).trimEnd() + "…" : trimmed;
}

function truncate(s: string, max: number): string {
  if (!s) return "";
  return s.length <= max ? s : s.slice(0, max).trimEnd() + "…";
}

function deriveDomain(url: string): string | undefined {
  try {
    const host = new URL(url).hostname;
    return host.startsWith("www.") ? host.slice(4) : host;
  } catch {
    return undefined;
  }
}

/**
 * Stable, hash-based id from `company + name`.
 * Deterministic so the same lead surfaces with the same id across runs.
 */
function stableId(company: string, name?: string): string {
  const seed = `${company.toLowerCase().trim()}|${(name ?? "").toLowerCase().trim()}`;
  // Simple FNV-1a 32-bit hash; collision-safe enough for ~20 leads/run.
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  // Coerce to unsigned hex.
  const hex = (h >>> 0).toString(16).padStart(8, "0");
  const slug = company
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return `lead-${slug || "unknown"}-${hex}`;
}
