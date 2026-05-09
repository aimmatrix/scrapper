/**
 * Phase 5 end-to-end smoke test.
 *
 * Boots the real adapter pipeline (Tavily + Anthropic) end-to-end via
 * `runResearch` and asserts:
 *   - the call returns at least one ResearchResult
 *   - every result with a non-null signal has a non-null `signal.sourceUrl`
 *   - every signal.sourceUrl is a real http(s) URL (Tavily output, never LLM)
 *
 * Skips gracefully (exit 0 with a message) when TAVILY_API_KEY or
 * ANTHROPIC_API_KEY is not set, so this can sit on a CI gate without keys.
 *
 * Run:
 *   TAVILY_API_KEY=... ANTHROPIC_API_KEY=... \
 *     LLM_PROVIDER=anthropic SEARCH_PROVIDER=tavily \
 *     npx sucrase-node scripts/smoke-e2e.ts
 */

// --- Path-alias shim: map "@/..." -> repo root for CJS require chain. ---
// Next.js handles this in app/ code; the orchestrator + adapters all import
// via "@/lib/...", so we install a require hook before importing them.
import * as path from "node:path";
import Module from "node:module";

const REPO_ROOT = path.resolve(__dirname, "..");
const originalResolve = (Module as unknown as {
  _resolveFilename: (
    request: string,
    parent: NodeJS.Module | null,
    ...rest: unknown[]
  ) => string;
})._resolveFilename;
(Module as unknown as {
  _resolveFilename: (
    request: string,
    parent: NodeJS.Module | null,
    ...rest: unknown[]
  ) => string;
})._resolveFilename = function patched(
  request: string,
  parent: NodeJS.Module | null,
  ...rest: unknown[]
) {
  if (request.startsWith("@/")) {
    const resolved = path.join(REPO_ROOT, request.slice(2));
    return originalResolve.call(this, resolved, parent, ...rest);
  }
  return originalResolve.call(this, request, parent, ...rest);
};

// --- Now safe to import the orchestrator. ---
// eslint-disable-next-line @typescript-eslint/no-require-imports
import { runResearch } from "@/lib/agents/orchestrator";

async function main(): Promise<void> {
  const tavily = process.env.TAVILY_API_KEY;
  const anthropic = process.env.ANTHROPIC_API_KEY;

  if (!tavily || !anthropic) {
    console.log(
      "[smoke-e2e] SKIP — set TAVILY_API_KEY and ANTHROPIC_API_KEY to run.",
    );
    process.exit(0);
  }

  // Force real adapters regardless of any local override.
  process.env.LLM_PROVIDER = "anthropic";
  process.env.SEARCH_PROVIDER = "tavily";

  const start = Date.now();
  console.log("[smoke-e2e] Running real adapter pipeline (Tavily + Anthropic)…");
  const results = await runResearch({
    mode: "icp",
    icp: {
      description: "B2B fintech Series A CTOs hiring engineers",
    },
    pitch:
      "We sell developer-tooling that cuts onboarding time in half.",
  });

  const elapsedMs = Date.now() - start;
  console.log(
    `[smoke-e2e] runResearch returned ${results.length} result(s) in ${elapsedMs}ms.`,
  );

  if (results.length === 0) {
    console.error(
      "[smoke-e2e] FAIL — expected at least one result from a real ICP search.",
    );
    process.exit(1);
  }

  // Print + verify.
  let withSignal = 0;
  let badUrls = 0;
  let withEmail = 0;
  let withVariants = 0;
  let badVariants = 0;
  const expectedVariantKinds: Array<"direct" | "story" | "question"> = [
    "direct",
    "story",
    "question",
  ];
  for (const r of results) {
    const url = r.signal?.sourceUrl ?? null;
    const ok =
      r.signal === null ||
      (typeof url === "string" &&
        url.length > 0 &&
        /^https?:\/\//i.test(url));
    if (r.signal) withSignal += 1;
    if (r.email) withEmail += 1;
    if (!ok) badUrls += 1;

    // 3-variant assertion: when present, must have exactly length 3 with
    // one each of 'direct' | 'story' | 'question'. Mock mode may skip
    // variants entirely, which we treat as a soft skip.
    if (r.variants) {
      withVariants += 1;
      const kinds = r.variants.map((v) => v.variant);
      const hasAll = expectedVariantKinds.every((k) => kinds.includes(k));
      if (r.variants.length !== 3 || !hasAll) {
        badVariants += 1;
        console.error(
          `  ! variant shape bad for ${r.lead.company}: length=${r.variants.length} kinds=${JSON.stringify(kinds)}`,
        );
      }
    }

    console.log(
      `  - [${r.status}] ${r.lead.company}` +
        (r.lead.name ? ` (${r.lead.name})` : "") +
        (r.signal
          ? ` :: ${r.signal.type} :: ${url ?? "<no-url>"}`
          : " :: <no-signal>") +
        (r.email ? ` :: email[${r.email.confidence}]` : "") +
        (r.variants ? ` :: variants[${r.variants.length}]` : ""),
    );
  }

  console.log(
    `[smoke-e2e] Summary: ${withSignal}/${results.length} have signals, ${withEmail}/${results.length} have email drafts, ${withVariants}/${results.length} have variant sets, ${badUrls} bad URLs.`,
  );

  // Hard requirement: every signal.sourceUrl must be a real URL.
  if (badUrls > 0) {
    console.error("[smoke-e2e] FAIL — some signal.sourceUrl values are missing/invalid.");
    process.exit(1);
  }
  if (withSignal === 0) {
    console.error(
      "[smoke-e2e] FAIL — no signals attached. Either Tavily returned nothing or extraction failed.",
    );
    process.exit(1);
  }

  // Variants are an additive feature — when emitted at all, they must be well-formed.
  if (badVariants > 0) {
    console.error(
      `[smoke-e2e] FAIL — ${badVariants} result(s) had malformed variants (expected length 3 with one each of direct|story|question).`,
    );
    process.exit(1);
  }
  if (withVariants === 0) {
    console.log(
      "[smoke-e2e] NOTE — no variants observed (mock mode or drafter not yet wired); skipping variant assertion.",
    );
  } else {
    console.log(
      `[smoke-e2e] PASS — ${withVariants} result(s) carry a well-formed 3-variant set.`,
    );
  }

  console.log("[smoke-e2e] PASS — every signal has a non-null sourceUrl.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[smoke-e2e] ERROR", err);
  process.exit(1);
});
