/**
 * Researcher — two responsibilities:
 *
 *   1. `findDecisionMaker(company, role, icp)`:
 *      Used by lead-finder when a result is missing a person. Runs ONE
 *      Tavily search like `"<company>" "<role>"`, asks the LLM to extract
 *      a name. Falls back to `{role: "Founder/CEO"}` if nothing usable.
 *
 *   2. `researchSignal(lead, icp?)`:
 *      Entry point for **paste mode** — when the user provides a Lead
 *      without a signal (CSV upload). Searches "<company> recent news",
 *      ranks results, picks the best, extracts a Signal via the same
 *      extractor used in signal-first mode. Returns null if no usable
 *      signal is found.
 *
 * Source URLs always come from the search adapter, never from the LLM.
 */

import type { ICP, Lead, Signal } from "@/lib/types";
import {
  getSearchAdapter,
  type SearchAdapter,
  type SearchResult,
} from "@/lib/agents/search";
import { getLLMAdapter, type LLMAdapter } from "@/lib/agents/llm";
import { extractLeadFromResult } from "@/lib/agents/extractor";
import { rankSignals } from "@/lib/agents/signal-ranker";

const DECISION_MAKER_SYSTEM =
  "You extract one person's name and role from a brief news snippet. " +
  "Reply with strict JSON only: " +
  '{"name": string|null, "role": string|null}. ' +
  "If the snippet does not name a clearly identifiable person at the company, " +
  "return both fields as null. Never invent a name.";

export async function findDecisionMaker(
  company: string,
  role: string | undefined,
  icp: ICP,
  search: SearchAdapter = getSearchAdapter(),
  llm: LLMAdapter = getLLMAdapter(),
): Promise<{ name?: string; role?: string } | null> {
  const targetRole = role ?? icp.role ?? "CTO";
  if (!company || company.trim().length === 0) {
    return { role: "Founder/CEO" };
  }

  const query = `"${company}" "${targetRole}"`;
  let results: SearchResult[] = [];
  try {
    results = await search.search({
      query,
      maxAge: 365, // research bio pages can be older
      maxResults: 4,
    });
  } catch (err) {
    console.error("findDecisionMaker: search failed", err);
    return { role: "Founder/CEO" };
  }

  for (const result of results) {
    if (!result || !result.snippet) continue;
    const found = await extractName(result, company, targetRole, llm);
    if (found && found.name) {
      return found;
    }
  }

  return { role: "Founder/CEO" };
}

async function extractName(
  result: SearchResult,
  company: string,
  role: string,
  llm: LLMAdapter,
): Promise<{ name?: string; role?: string } | null> {
  const userPrompt = [
    "EXTRACT_LEAD",
    "",
    `Find the name of the ${role} at ${company} in this snippet, if mentioned.`,
    "",
    "<source>",
    `Title: ${truncate(result.title ?? "", 200)}`,
    "Snippet:",
    truncate(result.snippet ?? "", 800),
    "</source>",
    "",
    "Return strict JSON per schema. Never invent a name.",
  ].join("\n");

  let raw: string;
  try {
    raw = await llm.complete({
      system: DECISION_MAKER_SYSTEM,
      user: userPrompt,
      maxTokens: 150,
      temperature: 0.1,
    });
  } catch (err) {
    console.error("findDecisionMaker: LLM call failed", err);
    return null;
  }

  const parsed = parseJsonLoose(raw);
  if (!parsed) return null;

  const name = sanitizeStr(parsed.name);
  const extractedRole = sanitizeStr(parsed.role) ?? role;
  if (!name) return null;

  // Cheap guard: name should look like a person (>= 2 tokens, alpha-ish).
  if (!looksLikePerson(name)) return null;

  return { name, role: extractedRole };
}

/**
 * Paste-mode entry point. Given a Lead without a signal, find the most
 * specific recent signal for that company. Returns null if nothing fits.
 */
export async function researchSignal(
  lead: Lead,
  icp: ICP | undefined = undefined,
  llm: LLMAdapter = getLLMAdapter(),
  search: SearchAdapter = getSearchAdapter(),
): Promise<Signal | null> {
  if (!lead || !lead.company || lead.company.trim().length === 0) {
    return null;
  }

  const queries = buildPasteQueries(lead);
  const allResults: SearchResult[] = [];

  for (const query of queries) {
    try {
      const results = await search.search({
        query,
        maxAge: 60,
        maxResults: 6,
      });
      allResults.push(...results);
    } catch (err) {
      console.error(`researchSignal: search failed for "${query}"`, err);
    }
  }

  // Dedupe by URL.
  const uniqueResults = dedupeByUrl(allResults);
  if (uniqueResults.length === 0) return null;

  // Use the user's ICP if available so the extractor can ground in it,
  // else synthesize one from the lead.
  const effectiveICP: ICP = icp ?? {
    description: `Recent news about ${lead.company}`,
    industry: undefined,
    role: lead.role,
  };

  const signals: Signal[] = [];
  for (const result of uniqueResults) {
    try {
      const extracted = await extractLeadFromResult(result, effectiveICP, llm);
      if (extracted) {
        // Only accept signals that actually concern this company.
        if (companyMatches(extracted.lead.company, lead.company)) {
          signals.push(extracted.signal);
        }
      }
    } catch (err) {
      console.error("researchSignal: extraction failed", err);
    }
  }

  if (signals.length === 0) return null;
  const ranked = rankSignals(signals);
  return ranked[0] ?? null;
}

function buildPasteQueries(lead: Lead): string[] {
  const company = lead.company.trim();
  const year = new Date().getUTCFullYear();
  return [
    `"${company}" funding announcement ${year}`,
    `"${company}" news ${year}`,
  ];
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

function companyMatches(extracted: string, target: string): boolean {
  const a = extracted.toLowerCase().replace(/[^a-z0-9]/g, "");
  const b = target.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function looksLikePerson(name: string): boolean {
  const tokens = name.trim().split(/\s+/);
  if (tokens.length < 2) return false;
  // Reject obviously-non-person strings.
  const banned = ["the", "company", "team", "ceo", "cto", "cfo", "press"];
  for (const t of tokens) {
    if (banned.includes(t.toLowerCase())) return false;
    if (!/^[A-Za-z][A-Za-z'\-\.]*$/.test(t)) return false;
  }
  return true;
}

function sanitizeStr(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "none") {
    return undefined;
  }
  return trimmed.length > 200 ? trimmed.slice(0, 200) : trimmed;
}

function parseJsonLoose(raw: string): { name?: unknown; role?: unknown } | null {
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
      return parsed as { name?: unknown; role?: unknown };
    }
  } catch {
    return null;
  }
  return null;
}

function truncate(s: string, max: number): string {
  if (!s) return "";
  return s.length <= max ? s : s.slice(0, max).trimEnd() + "…";
}
