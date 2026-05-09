/**
 * ICP parser — turns a free-text description into a structured ICP.
 *
 * Phase 2 (LEAD-01): we ask the LLM to return JSON with industry / role /
 * companyStage / signalHint. If the LLM produces invalid JSON (or the
 * MockLLMAdapter is in use without recognizing the prompt), we fall back to
 * a deterministic regex extractor so the rest of the pipeline still works.
 *
 * The free-text `description` is always preserved verbatim on the returned
 * ICP. We only fill in extracted fields when they're missing.
 */
import type { ICP } from "@/lib/types";
import { getLLMAdapter, type LLMAdapter } from "@/lib/agents/llm";

const SYSTEM_PROMPT =
  "You extract structured fields from a sales-prospecting ICP description. " +
  "Reply with strict JSON only, no prose, no markdown fences. " +
  "Schema: " +
  '{"industry": string, "role": string, "companyStage": string, "signalHint": string}. ' +
  "If a field cannot be inferred, use an empty string. " +
  "Examples of companyStage: 'Series A', 'Series B', 'Seed', 'public'. " +
  "Examples of signalHint: 'raised funding', 'hiring', 'product launch', 'exec move', 'expansion'.";

const STAGE_PATTERNS: Array<[RegExp, string]> = [
  [/series\s*a/i, "Series A"],
  [/series\s*b/i, "Series B"],
  [/series\s*c/i, "Series C"],
  [/series\s*d/i, "Series D"],
  [/\bseed\b/i, "Seed"],
  [/\bpre[-\s]?seed\b/i, "Pre-seed"],
  [/\bgrowth(\s+stage)?\b/i, "Growth"],
  [/\bpublic(\s+company)?\b/i, "Public"],
];

const ROLE_PATTERNS: Array<[RegExp, string]> = [
  [/\bcto\b/i, "CTO"],
  [/\bceo\b/i, "CEO"],
  [/\bcfo\b/i, "CFO"],
  [/\bcoo\b/i, "COO"],
  [/\bcmo\b/i, "CMO"],
  [/\bcpo\b/i, "CPO"],
  [/\bvp\s+of\s+(\w+)/i, "VP"],
  [/\bhead\s+of\s+(\w+)/i, "Head of"],
  [/\bfounder\b/i, "Founder"],
  [/\bdirector\s+of\s+(\w+)/i, "Director"],
];

const INDUSTRY_PATTERNS: Array<[RegExp, string]> = [
  [/\bfintech\b/i, "fintech"],
  [/\bhealth\s*tech\b|\bhealthcare\b/i, "healthtech"],
  [/\bed\s*tech\b/i, "edtech"],
  [/\bsaas\b/i, "saas"],
  [/\bb2b\b/i, "b2b"],
  [/\bbiotech\b/i, "biotech"],
  [/\bdevtools?\b/i, "devtools"],
  [/\bcyber\s*security\b|\binfosec\b/i, "cybersecurity"],
  [/\bai\b|\bml\b|\bartificial intelligence\b/i, "ai"],
  [/\binsur\s*tech\b|\binsurance\b/i, "insurtech"],
  [/\bproptech\b|\breal\s+estate\b/i, "proptech"],
  [/\blogistics\b/i, "logistics"],
  [/\becommerce\b|\be-commerce\b/i, "ecommerce"],
];

const SIGNAL_HINT_PATTERNS: Array<[RegExp, string]> = [
  [/raise|raised|funding|series\s*[a-d]|seed round|capital/i, "raised funding"],
  [/exec\s+(move|hire)|new\s+(cto|ceo|cfo|coo|cmo)|appointed/i, "exec move"],
  [/product\s+launch|launch(ed|ing)?|release|unveil/i, "product launch"],
  [/hiring|recruit|head of|head\s+count/i, "hiring"],
  [/expand|expansion|open(ed)?\s+(an\s+)?office|new market/i, "expansion"],
];

export async function parseICP(
  description: string,
  llm: LLMAdapter = getLLMAdapter(),
): Promise<ICP> {
  const desc = (description ?? "").trim();
  const fallback = fallbackExtract(desc);

  // Empty or near-empty descriptions: skip the LLM, return regex-only result.
  if (desc.length < 4) {
    return { ...fallback, description: desc };
  }

  let llmExtract: Partial<ICP> = {};
  try {
    const raw = await llm.complete({
      system: SYSTEM_PROMPT,
      user:
        "EXTRACT_ICP\n" +
        "Extract structured fields from this ICP description.\n\n" +
        "<description>\n" +
        desc +
        "\n</description>\n\n" +
        "Return strict JSON only.",
      maxTokens: 300,
      temperature: 0.1,
    });
    llmExtract = parseJsonLoose(raw);
  } catch (err) {
    console.error("parseICP: LLM extraction failed, falling back", err);
  }

  // Merge: LLM wins when it returned a non-empty value, else fallback.
  return {
    description: desc,
    industry: pick(llmExtract.industry, fallback.industry),
    role: pick(llmExtract.role, fallback.role),
    companyStage: pick(llmExtract.companyStage, fallback.companyStage),
    signalHint: pick(llmExtract.signalHint, fallback.signalHint),
  };
}

function pick(...vals: Array<string | undefined>): string | undefined {
  for (const v of vals) {
    if (v && typeof v === "string" && v.trim().length > 0) {
      return v.trim();
    }
  }
  return undefined;
}

function fallbackExtract(description: string): ICP {
  const out: ICP = { description };
  for (const [pattern, value] of INDUSTRY_PATTERNS) {
    if (pattern.test(description)) {
      out.industry = value;
      break;
    }
  }
  for (const [pattern, value] of ROLE_PATTERNS) {
    const m = description.match(pattern);
    if (m) {
      // For "VP of engineering" / "Head of product" etc, capture the suffix.
      if (m[1] && (value === "VP" || value === "Head of" || value === "Director")) {
        out.role = `${value} ${capitalize(m[1])}`;
      } else {
        out.role = value;
      }
      break;
    }
  }
  for (const [pattern, value] of STAGE_PATTERNS) {
    if (pattern.test(description)) {
      out.companyStage = value;
      break;
    }
  }
  for (const [pattern, value] of SIGNAL_HINT_PATTERNS) {
    if (pattern.test(description)) {
      out.signalHint = value;
      break;
    }
  }
  return out;
}

function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Parse JSON that may be wrapped in markdown fences or other prose.
 * Returns {} on any failure.
 */
function parseJsonLoose(raw: string): Record<string, unknown> {
  if (!raw) return {};
  // Strip markdown code fences if present.
  let s = raw.trim();
  if (s.startsWith("```")) {
    s = s.replace(/^```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  }
  // Extract first {...} block.
  const match = s.match(/\{[\s\S]*\}/);
  if (match) s = match[0];

  try {
    const parsed = JSON.parse(s);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // fall through
  }
  return {};
}
