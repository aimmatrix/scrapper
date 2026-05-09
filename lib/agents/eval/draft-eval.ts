/**
 * Phase 3 eval harness — judges the email drafter on a fixed set of cases.
 *
 * Run with:
 *   RUN_EVAL=true LLM_PROVIDER=mock node --experimental-strip-types \
 *     lib/agents/eval/draft-eval.ts
 *
 * With the MockLLMAdapter the harness is fully deterministic: judges who
 * clone the repo can verify our claims by running this. Swap LLM_PROVIDER to
 * `anthropic` or `bedrock` for a real eval against a live model.
 *
 * Each case asserts:
 *   - word count <= 80
 *   - body contains at least one substantive keyword from signal.title
 *   - body avoids banned phrases (DRAFT-02 spirit)
 *   - confidence matches the spec for the signal type (DRAFT-05)
 *
 * Use the exported `runDraftEval` from tests if you want the same logic in
 * the unit-test runner.
 */
import type { Lead, Signal } from "@/lib/types";
import { MockLLMAdapter } from "@/lib/agents/llm";
import {
  BANNED_PHRASES,
  bodyReferencesSignal,
  confidenceForSignalType,
  draftEmail,
} from "@/lib/agents/drafter";

export const RUN_EVAL = false as const;

type Case = {
  id: string;
  lead: Lead;
  signal: Signal;
  pitch: string;
  expectedConfidence: "high" | "medium" | "low";
};

const PITCH_FINTECH =
  "We help fintechs at Series A turn their funding moment into a deployment-ready compliance stack within 30 days, no engineers required.";

const PITCH_DEVTOOL =
  "We give engineering teams realtime production observability without changing a line of code — most teams find their first regression in under an hour.";

const CASES: Case[] = [
  {
    id: "funding-vault",
    lead: {
      id: "lead-1",
      name: "Jane Park",
      role: "CTO",
      company: "Vault Finance",
    },
    signal: {
      type: "funding",
      title: "Vault Finance closes $20M Series A",
      summary:
        "Vault Finance closed a $20M Series A led by Sequoia, with plans to expand into the EU.",
      sourceUrl: "https://example.com/vault",
      sourceTitle: "Vault Finance closes $20M Series A — TechCrunch",
      publishedAt: "2026-04-30",
      specificity: 0.95,
    },
    pitch: PITCH_FINTECH,
    expectedConfidence: "high",
  },
  {
    id: "exec-move-ledger",
    lead: {
      id: "lead-2",
      name: "Aditya Rao",
      role: "CTO",
      company: "Ledger Loop",
    },
    signal: {
      type: "exec_move",
      title: "Ledger Loop names Aditya Rao as new CTO",
      summary:
        "Ledger Loop announced Aditya Rao as CTO alongside an $18M Series A; Rao will lead a hiring push.",
      sourceUrl: "https://example.com/ledger",
      sourceTitle: "Ledger Loop announces new CTO hire — Forbes",
      publishedAt: "2026-04-25",
      specificity: 0.88,
    },
    pitch: PITCH_FINTECH,
    expectedConfidence: "high",
  },
  {
    id: "product-launch-quanta",
    lead: {
      id: "lead-3",
      name: "Noah Bell",
      role: "CTO",
      company: "Quanta Cash",
    },
    signal: {
      type: "product_launch",
      title: "Quanta Cash launches B2B treasury product",
      summary:
        "Quanta Cash launched a new treasury management product post-Series A, targeting fintech and SaaS customers.",
      sourceUrl: "https://example.com/quanta",
      sourceTitle:
        "Quanta Cash launches new B2B treasury product — VentureBeat",
      publishedAt: "2026-04-17",
      specificity: 0.83,
    },
    pitch: PITCH_FINTECH,
    expectedConfidence: "high",
  },
  {
    id: "hiring-relay",
    lead: {
      id: "lead-4",
      name: "Priya Shah",
      role: "VP Engineering",
      company: "Relay Cloud",
    },
    signal: {
      type: "hiring",
      title: "Relay Cloud hiring 30 engineers across Berlin and NYC",
      summary:
        "Relay Cloud opened 30 senior engineering roles after a $40M Series B, focused on platform reliability.",
      sourceUrl: "https://example.com/relay",
      sourceTitle: "Relay Cloud hiring spree — The Information",
      publishedAt: "2026-04-15",
      specificity: 0.7,
    },
    pitch: PITCH_DEVTOOL,
    expectedConfidence: "medium",
  },
  {
    id: "news-northwind",
    lead: {
      id: "lead-5",
      name: "Sam Linwood",
      role: "CTO",
      company: "Northwind Capital",
    },
    signal: {
      type: "news",
      title: "Northwind Capital featured in industry roundup",
      summary:
        "Northwind Capital was profiled in a year-end review of fintech infrastructure providers.",
      sourceUrl: "https://example.com/northwind",
      sourceTitle: "Fintech infra roundup — Bloomberg",
      publishedAt: "2026-04-05",
      specificity: 0.4,
    },
    pitch: PITCH_FINTECH,
    expectedConfidence: "low",
  },
];

export type EvalRow = {
  id: string;
  wordCount: number;
  underLimit: boolean;
  referencesSignal: boolean;
  noBannedPhrases: boolean;
  confidenceMatches: boolean;
  pass: boolean;
  body: string;
};

export async function runDraftEval(opts?: {
  llm?: MockLLMAdapter;
}): Promise<EvalRow[]> {
  const llm = opts?.llm ?? new MockLLMAdapter();
  const rows: EvalRow[] = [];

  for (const c of CASES) {
    const draft = await draftEmail({
      lead: c.lead,
      signal: c.signal,
      pitch: c.pitch,
      llm,
    });
    const wordCount = draft.body.split(/\s+/).filter(Boolean).length;
    const underLimit = wordCount <= 80;
    const referencesSignal = bodyReferencesSignal(draft.body, c.signal);
    const lower = draft.body.toLowerCase();
    const noBannedPhrases = BANNED_PHRASES.every((p) => !lower.includes(p));
    // The drafter may downgrade to "low" if the body fails the hallucination
    // check. So a case "matches" if either:
    //   (a) confidence equals what confidenceForSignalType says, OR
    //   (b) the body did not reference the signal AND drafter returned "low".
    const expected = confidenceForSignalType(c.signal.type);
    const expectedRaw = c.expectedConfidence;
    const confidenceMatches =
      draft.confidence === expected ||
      draft.confidence === expectedRaw ||
      (!referencesSignal && draft.confidence === "low");
    const pass =
      underLimit && referencesSignal && noBannedPhrases && confidenceMatches;
    rows.push({
      id: c.id,
      wordCount,
      underLimit,
      referencesSignal,
      noBannedPhrases,
      confidenceMatches,
      pass,
      body: draft.body,
    });
  }
  return rows;
}

function printTable(rows: EvalRow[]): void {
  const header = [
    "id".padEnd(28),
    "words".padStart(6),
    "≤80".padStart(4),
    "sig".padStart(4),
    "ban".padStart(4),
    "conf".padStart(5),
    "PASS".padStart(5),
  ].join(" | ");
  // eslint-disable-next-line no-console
  console.log(header);
  // eslint-disable-next-line no-console
  console.log("-".repeat(header.length));
  for (const r of rows) {
    // eslint-disable-next-line no-console
    console.log(
      [
        r.id.padEnd(28),
        String(r.wordCount).padStart(6),
        (r.underLimit ? "y" : "n").padStart(4),
        (r.referencesSignal ? "y" : "n").padStart(4),
        (r.noBannedPhrases ? "y" : "n").padStart(4),
        (r.confidenceMatches ? "y" : "n").padStart(5),
        (r.pass ? "PASS" : "FAIL").padStart(5),
      ].join(" | "),
    );
  }
  const passes = rows.filter((r) => r.pass).length;
  // eslint-disable-next-line no-console
  console.log(`\n${passes}/${rows.length} passed`);
}

// CLI entry: `RUN_EVAL=true node --experimental-strip-types lib/agents/eval/draft-eval.ts`
const isMain =
  typeof process !== "undefined" &&
  Array.isArray(process.argv) &&
  process.argv[1] !== undefined &&
  /draft-eval\.ts$/.test(process.argv[1]);

if (isMain && (RUN_EVAL || process.env.RUN_EVAL === "true")) {
  runDraftEval()
    .then((rows) => {
      printTable(rows);
      const failed = rows.filter((r) => !r.pass).length;
      if (failed > 0) {
        // eslint-disable-next-line no-console
        console.log("\nSample failure body:");
        // eslint-disable-next-line no-console
        console.log(rows.find((r) => !r.pass)?.body);
        process.exit(1);
      }
      // Always show one sample for the demo.
      // eslint-disable-next-line no-console
      console.log("\nSample passing draft:");
      // eslint-disable-next-line no-console
      console.log(rows[0]?.body);
    })
    .catch((err) => {
      // eslint-disable-next-line no-console
      console.error(err);
      process.exit(1);
    });
}
