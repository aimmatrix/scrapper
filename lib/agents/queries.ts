/**
 * Tavily query builder — pure function from ICP -> query strings.
 *
 * Phase 2 (LEAD-02): the signal-first approach means we search for *recent
 * events* matching the ICP, then back the company out of each result.
 * That makes the query the single most leveraged input we control.
 *
 * Strategy:
 *   - Always include the user's industry (or a reasonable noun derived from
 *     the description) and the current year so Tavily prefers recent items.
 *   - Always include the company stage when known (e.g., "Series A").
 *   - Generate one query per signal type the ICP suggests (funding, hiring,
 *     exec_move, product_launch, expansion). If the signalHint is generic,
 *     prioritize funding + exec_move because those are the two highest-
 *     specificity events per signal-ranker.ts.
 *   - Append the role keyword to one variant when role is specified, since
 *     Tavily often returns articles that mention the exec by title.
 *
 * Returns 2-4 queries, ordered most-relevant-first. Pure: no env reads,
 * no LLM calls, no I/O.
 */
import type { ICP } from "@/lib/types";

type SignalKind = "funding" | "exec_move" | "product_launch" | "hiring" | "expansion";

const HINT_PATTERNS: Array<[RegExp, SignalKind]> = [
  [/funding|raised|raise|series\s*[a-d]|seed|capital|round/i, "funding"],
  [/exec|hire(d)? as|appoint|named\s+(\w+\s+){0,3}as|new\s+(cto|ceo|cfo|coo|head|vp)/i, "exec_move"],
  [/launch|release|ship(ped)?|unveil|debut|go(es)? live/i, "product_launch"],
  [/hiring|recruit|build(ing)? a team|head of/i, "hiring"],
  [/expand|expansion|open(ed)?|new market|enter(ed)?\s+/i, "expansion"],
];

const DEFAULT_PRIORITIES: SignalKind[] = ["funding", "exec_move", "product_launch", "hiring"];

export function buildSearchQueries(icp: ICP): string[] {
  const year = new Date().getUTCFullYear();
  const industry = sanitize(icp.industry) ?? deriveIndustry(icp.description);
  const stage = sanitize(icp.companyStage);
  const role = sanitize(icp.role);

  // Pick which signal kinds to query for, ordered by relevance.
  const kinds = pickSignalKinds(icp);

  const queries: string[] = [];
  for (const kind of kinds) {
    const q = buildQuery({
      industry,
      stage,
      role,
      kind,
      year,
      description: icp.description,
    });
    if (q && !queries.includes(q)) {
      queries.push(q);
    }
    if (queries.length >= 4) break;
  }

  // Always guarantee at least one query — fall back to industry+year news.
  if (queries.length === 0) {
    queries.push(
      [industry ?? "startup", "funding announcement", year]
        .filter(Boolean)
        .join(" "),
    );
  }

  return queries.slice(0, 4);
}

function pickSignalKinds(icp: ICP): SignalKind[] {
  const matched = new Set<SignalKind>();
  const haystack = `${icp.signalHint ?? ""} ${icp.description ?? ""}`;
  for (const [pattern, kind] of HINT_PATTERNS) {
    if (pattern.test(haystack)) matched.add(kind);
  }

  if (matched.size === 0) {
    return DEFAULT_PRIORITIES.slice(0, 3);
  }

  // Preserve a stable order: matched kinds first (in priority order), then
  // top up with default priorities to ensure 2-4 queries.
  const ordered: SignalKind[] = [];
  for (const kind of DEFAULT_PRIORITIES) {
    if (matched.has(kind)) ordered.push(kind);
  }
  // Add any matched kinds not already in DEFAULT_PRIORITIES (e.g. expansion).
  for (const kind of matched) {
    if (!ordered.includes(kind)) ordered.push(kind);
  }
  // Top up until we have 3 queries
  for (const kind of DEFAULT_PRIORITIES) {
    if (ordered.length >= 3) break;
    if (!ordered.includes(kind)) ordered.push(kind);
  }
  return ordered;
}

function buildQuery(args: {
  industry?: string;
  stage?: string;
  role?: string;
  kind: SignalKind;
  year: number;
  description?: string;
}): string {
  const parts: string[] = [];
  if (args.industry) parts.push(args.industry);
  if (args.stage) parts.push(args.stage);

  switch (args.kind) {
    case "funding":
      parts.push("funding announcement");
      break;
    case "exec_move":
      parts.push(args.role ? `new ${args.role}` : "executive hire");
      break;
    case "product_launch":
      parts.push("product launch");
      break;
    case "hiring":
      parts.push(args.role ? `hiring ${args.role}` : "hiring engineering");
      break;
    case "expansion":
      parts.push("expansion announcement");
      break;
  }
  parts.push(String(args.year));
  return parts.filter(Boolean).join(" ").trim();
}

function sanitize(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const trimmed = s.trim();
  if (!trimmed) return undefined;
  // Strip newlines / quotes that would corrupt the query.
  return trimmed.replace(/["\n\r\t]+/g, " ").replace(/\s+/g, " ");
}

function deriveIndustry(description: string | undefined): string | undefined {
  if (!description) return undefined;
  const known = [
    "fintech",
    "healthtech",
    "edtech",
    "saas",
    "ai",
    "ml",
    "biotech",
    "climate",
    "logistics",
    "ecommerce",
    "marketplace",
    "devtools",
    "cybersecurity",
    "security",
    "data",
    "infrastructure",
    "payments",
    "insurance",
    "insurtech",
    "real estate",
    "proptech",
  ];
  const lower = description.toLowerCase();
  for (const k of known) {
    if (lower.includes(k)) return k;
  }
  return undefined;
}
