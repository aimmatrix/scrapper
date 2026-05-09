/**
 * Email drafter — Phase 3 of Scrapper.
 *
 * Given a {lead, signal, pitch}, calls the configured LLM through the
 * adapter (lib/agents/llm.ts) and produces an EmailDraft satisfying
 * DRAFT-01..05:
 *   - Under 80 words (post-processor enforces this)
 *   - References the signal specifically (hallucination guard verifies)
 *   - Bridges to the pitch with a soft CTA
 *   - Confidence inherited from signal type
 *
 * Pure function aside from the LLM call. The orchestrator (Phase 5) calls
 * draftEmail per-lead inside its loop.
 */
import type {
  Citation,
  EmailDraft,
  EmailDraftVariant,
  Lead,
  Signal,
} from "@/lib/types";
import { getLLMAdapter, type LLMAdapter } from "@/lib/agents/llm";
import {
  DRAFT_EMAIL_PROMPT_VERSION,
  buildDraftPrompt,
  buildThreeVariantPrompt,
} from "@/lib/agents/prompts";

const WORD_LIMIT = 80;

/** Banned opener phrases (lowercase). Used by tests + the post-processor. */
export const BANNED_PHRASES: readonly string[] = [
  "i hope this finds you well",
  "i came across",
  "just wanted to reach out",
];

/**
 * Stop-words filtered out when checking that the drafted email actually
 * references the signal title. Kept short — we only need enough to drop
 * articles/prepositions/etc. so a real keyword survives.
 */
const STOP_WORDS = new Set<string>([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "but",
  "by",
  "for",
  "from",
  "has",
  "have",
  "i",
  "in",
  "is",
  "it",
  "its",
  "of",
  "on",
  "or",
  "that",
  "the",
  "their",
  "them",
  "they",
  "this",
  "to",
  "was",
  "were",
  "will",
  "with",
  "you",
  "your",
  "we",
  "our",
  "us",
  "new",
  "into",
]);

export async function draftEmail(args: {
  lead: Lead;
  signal: Signal;
  pitch: string;
  llm?: LLMAdapter;
}): Promise<EmailDraft> {
  const { lead, signal, pitch } = args;
  const llm = args.llm ?? getLLMAdapter();

  const { system, user } = buildDraftPrompt({ lead, signal, pitch });
  const raw = await llm.complete({
    system,
    user,
    maxTokens: 200,
    temperature: 0.7,
  });

  // Post-process: clean up, extract <cite> spans, enforce word limit.
  const cleaned = cleanResponse(raw);
  const { body: stripped, claims } = extractCitations(cleaned, signal);
  const body = enforceWordLimit(stripped, WORD_LIMIT);
  // If word-limit truncation cut off claim spans, drop those (offsets invalid).
  const safeClaims = claims.filter(
    (c) => c.end <= body.length && body.slice(c.start, c.end) === c.text,
  );

  // Confidence from signal type (DRAFT-05).
  const confidence = confidenceForSignalType(signal.type);

  // Hallucination guard: did the body mention any keyword from signal.title?
  const referencesSignal = bodyReferencesSignal(body, signal);
  let finalConfidence = confidence;
  let rationaleParts: string[] = [
    `prompt=${DRAFT_EMAIL_PROMPT_VERSION}`,
    `signal_type=${signal.type}`,
    `cites=${safeClaims.length}`,
  ];
  if (!referencesSignal) {
    finalConfidence = "low";
    rationaleParts = [
      "[low confidence: signal not clearly referenced]",
      ...rationaleParts,
    ];
  }

  return {
    body,
    confidence: finalConfidence,
    rationale: rationaleParts.join(" "),
    claims: safeClaims,
  };
}

// ---------------------------------------------------------------------------
// 3-variant generation (single LLM call returning JSON)
// ---------------------------------------------------------------------------

/** Order returned by draftThreeVariants. UI consumes variants[0] as primary. */
const VARIANT_ORDER: readonly EmailDraftVariant[] = [
  "direct",
  "story",
  "question",
];

/**
 * Single-call 3-variant drafter. Asks the LLM for {direct, story, question}
 * in one JSON response, then runs each body through the same post-processor
 * pipeline as draftEmail (cite extraction, word-cap, confidence assignment).
 *
 * Throws on parse failure — the orchestrator is expected to fall back to a
 * single draftEmail() so a malformed response never crashes the lead.
 */
export async function draftThreeVariants(args: {
  lead: Lead;
  signal: Signal;
  pitch: string;
  llm?: LLMAdapter;
}): Promise<EmailDraft[]> {
  const { lead, signal, pitch } = args;
  const llm = args.llm ?? getLLMAdapter();

  const { system, user } = buildThreeVariantPrompt({ lead, signal, pitch });
  const raw = await llm.complete({
    system,
    user,
    maxTokens: 700,
    temperature: 0.8,
  });

  const parsed = parseThreeVariantJSON(raw);
  if (!parsed) {
    throw new Error("draftThreeVariants: failed to parse JSON response");
  }

  const drafts: EmailDraft[] = [];
  for (const variant of VARIANT_ORDER) {
    const rawBody = parsed[variant];
    if (typeof rawBody !== "string" || rawBody.trim().length === 0) {
      throw new Error(
        `draftThreeVariants: missing or empty body for variant=${variant}`,
      );
    }
    drafts.push(
      finalizeDraftBody({ rawBody, signal, variant }),
    );
  }
  return drafts;
}

/**
 * Run the same post-processing the single-draft path uses, but parameterized
 * for one of the three variants. Exported only via draftThreeVariants —
 * keeping the module surface small.
 */
function finalizeDraftBody(args: {
  rawBody: string;
  signal: Signal;
  variant: EmailDraftVariant;
}): EmailDraft {
  const { rawBody, signal, variant } = args;
  const cleaned = cleanResponse(rawBody);
  const { body: stripped, claims } = extractCitations(cleaned, signal);
  const body = enforceWordLimit(stripped, WORD_LIMIT);
  const safeClaims = claims.filter(
    (c) => c.end <= body.length && body.slice(c.start, c.end) === c.text,
  );

  const confidence = confidenceForSignalType(signal.type);
  const referencesSignal = bodyReferencesSignal(body, signal);
  let finalConfidence = confidence;
  let rationaleParts: string[] = [
    `prompt=${DRAFT_EMAIL_PROMPT_VERSION}`,
    `signal_type=${signal.type}`,
    `variant=${variant}`,
    `cites=${safeClaims.length}`,
  ];
  if (!referencesSignal) {
    finalConfidence = "low";
    rationaleParts = [
      "[low confidence: signal not clearly referenced]",
      ...rationaleParts,
    ];
  }

  return {
    body,
    confidence: finalConfidence,
    rationale: rationaleParts.join(" "),
    claims: safeClaims,
    variant,
  };
}

/**
 * Extract a JSON object of shape `{ direct: string, story: string, question: string }`
 * from the raw LLM response. Tolerant to surrounding prose, code fences, or
 * the body field being either a string or `{ body: string }`.
 *
 * Returns null on any parse error — callers must fall back.
 */
export function parseThreeVariantJSON(
  raw: string,
): { direct: string; story: string; question: string } | null {
  if (!raw || typeof raw !== "string") return null;

  // Strip markdown fences and isolate the JSON object.
  let s = raw.trim();
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  // If the model wrapped the JSON in prose, find the first { ... } block.
  const firstBrace = s.indexOf("{");
  const lastBrace = s.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }
  const slice = s.slice(firstBrace, lastBrace + 1);

  let obj: unknown;
  try {
    obj = JSON.parse(slice);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;
  const o = obj as Record<string, unknown>;

  const pick = (v: unknown): string | null => {
    if (typeof v === "string") return v;
    if (v && typeof v === "object" && "body" in v) {
      const b = (v as { body: unknown }).body;
      return typeof b === "string" ? b : null;
    }
    return null;
  };

  const direct = pick(o.direct);
  const story = pick(o.story);
  const question = pick(o.question);
  if (!direct || !story || !question) return null;
  return { direct, story, question };
}

// ---------------------------------------------------------------------------
// Citation extraction
// ---------------------------------------------------------------------------

/**
 * Find every <cite>...</cite> span in `rawBody`, strip the tags, and emit
 * Citation objects whose start/end offsets are valid in the FINAL stripped
 * body. If no <cite> tags are present, returns the body unchanged with an
 * empty claims[].
 *
 * Notes:
 *   - We do NOT support nested <cite> tags. The regex matches non-greedy.
 *   - Tags with no inner text are dropped (no zero-length claim).
 *   - sourceUrl/sourceTitle/publishedAt are copied from the supplied signal.
 */
export function extractCitations(
  rawBody: string,
  signal: Signal,
): { body: string; claims: Citation[] } {
  if (!rawBody || rawBody.indexOf("<cite>") === -1) {
    return { body: rawBody, claims: [] };
  }

  const claims: Citation[] = [];
  let out = "";
  let i = 0;
  // Match <cite>...</cite> non-greedy. Tags must be lowercase and contiguous.
  const re = /<cite>([\s\S]*?)<\/cite>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(rawBody)) !== null) {
    const matchStart = m.index;
    const matchEnd = matchStart + m[0].length;
    // Append text between the previous cursor and this match.
    out += rawBody.slice(i, matchStart);
    const inner = m[1];
    if (inner.length > 0) {
      const start = out.length;
      out += inner;
      const end = out.length;
      claims.push({
        text: inner,
        start,
        end,
        sourceUrl: signal.sourceUrl,
        sourceTitle: signal.sourceTitle,
        publishedAt: signal.publishedAt,
      });
    }
    i = matchEnd;
  }
  out += rawBody.slice(i);
  return { body: out, claims };
}

// ---------------------------------------------------------------------------
// Post-processing helpers (exported for tests + the eval harness).
// ---------------------------------------------------------------------------

/**
 * Strip whitespace, accidental "Subject:" prefixes, and common preambles
 * the model might emit despite instructions.
 */
export function cleanResponse(raw: string): string {
  let s = raw.replace(/\r\n/g, "\n").trim();

  // Drop a leading "Subject: ..." line (and any blank lines after).
  const lines = s.split("\n");
  while (lines.length > 0 && /^\s*subject\s*:/i.test(lines[0])) {
    lines.shift();
    while (lines.length > 0 && lines[0].trim() === "") lines.shift();
  }
  s = lines.join("\n").trim();

  // Strip leading code fences (```email, ```text, etc.).
  s = s.replace(/^```[a-zA-Z]*\n/, "").replace(/\n```$/, "").trim();

  // Strip preamble labels like "Here's the email:", "Draft:", "Email:".
  const preambleRe =
    /^\s*(here(?:'s| is)? (?:the |your |a )?(?:email|draft|opener)|draft|email|opener)\s*[:\-]\s*/i;
  s = s.replace(preambleRe, "").trim();

  return s;
}

/**
 * Truncate `body` so it has at most `limit` words. Try to land on the last
 * full sentence (".", "!", "?", "—") within the limit; if the resulting body
 * would be empty, fall back to a hard word-boundary truncation with an
 * ellipsis suffix.
 */
export function enforceWordLimit(body: string, limit: number): string {
  const words = body.split(/\s+/).filter(Boolean);
  if (words.length <= limit) return body.trim();

  const head = words.slice(0, limit).join(" ");
  // Try to truncate at the last sentence-ending punctuation in head.
  const lastBoundary = Math.max(
    head.lastIndexOf("."),
    head.lastIndexOf("!"),
    head.lastIndexOf("?"),
  );
  if (lastBoundary > 0) {
    const trimmed = head.slice(0, lastBoundary + 1).trim();
    // Only accept the sentence-trim if it's not absurdly short.
    if (trimmed.split(/\s+/).filter(Boolean).length >= Math.min(20, limit)) {
      return trimmed;
    }
  }
  // Fall back: hard cut at word boundary + ellipsis.
  return head.replace(/[\s\p{P}]+$/u, "") + "…";
}

export function confidenceForSignalType(
  type: Signal["type"],
): EmailDraft["confidence"] {
  switch (type) {
    case "funding":
    case "exec_move":
    case "product_launch":
      return "high";
    case "hiring":
    case "expansion":
      return "medium";
    case "news":
    case "none":
    default:
      return "low";
  }
}

/**
 * Returns true if `body` contains at least one substantive (non-stopword)
 * keyword from `signal.title`. Case-insensitive substring match on whole
 * tokens of length >= 3.
 */
export function bodyReferencesSignal(body: string, signal: Signal): boolean {
  const bodyLower = body.toLowerCase();
  const tokens = signal.title
    .toLowerCase()
    .split(/[^a-z0-9$]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));

  if (tokens.length === 0) {
    // Title was all stopwords — fall back to checking the signal type word.
    return bodyLower.includes(signal.type.replace("_", " "));
  }

  return tokens.some((t) => bodyLower.includes(t));
}

export { WORD_LIMIT };
