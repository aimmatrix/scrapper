/**
 * Phase 6 unit tests — draftThreeVariants.
 *
 * Uses MockLLMAdapter (extended to recognize THREE_VARIANTS) to verify:
 *   - returns exactly 3 EmailDraft objects ordered direct → story → question
 *   - each draft has variant set, body non-empty, no <cite> tags remaining
 *   - claims are populated and offsets are valid in the final body
 *   - confidence is assigned per signal type (high for funding)
 *   - parseThreeVariantJSON tolerates fences/prose; null on malformed input
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { Lead, Signal } from "@/lib/types";
import { MockLLMAdapter } from "@/lib/agents/llm";
import {
  draftThreeVariants,
  parseThreeVariantJSON,
} from "@/lib/agents/drafter";

const LEAD: Lead = {
  id: "lead-1",
  name: "Jane Park",
  role: "CTO",
  company: "Vault Finance",
};

const SIGNAL: Signal = {
  type: "funding",
  title: "Vault Finance closes $20M Series A",
  summary:
    "Vault Finance closed a $20M Series A led by Sequoia, expanding into the EU.",
  sourceUrl: "https://example.com/vault-series-a",
  sourceTitle: "Vault Finance closes $20M Series A — TechCrunch",
  publishedAt: "2026-04-30",
  specificity: 0.95,
};

const PITCH =
  "We help fintechs at Series A turn the funding moment into a deployment-ready compliance stack.";

describe("draftThreeVariants", () => {
  it("returns 3 drafts ordered direct → story → question", async () => {
    const drafts = await draftThreeVariants({
      lead: LEAD,
      signal: SIGNAL,
      pitch: PITCH,
      llm: new MockLLMAdapter(),
    });
    assert.equal(drafts.length, 3);
    assert.equal(drafts[0].variant, "direct");
    assert.equal(drafts[1].variant, "story");
    assert.equal(drafts[2].variant, "question");
  });

  it("produces non-empty bodies with cite tags stripped", async () => {
    const drafts = await draftThreeVariants({
      lead: LEAD,
      signal: SIGNAL,
      pitch: PITCH,
      llm: new MockLLMAdapter(),
    });
    for (const d of drafts) {
      assert.ok(d.body.length > 0, `body should not be empty for ${d.variant}`);
      assert.ok(!d.body.includes("<cite>"), `<cite> open tag in ${d.variant}`);
      assert.ok(
        !d.body.includes("</cite>"),
        `</cite> close tag in ${d.variant}`,
      );
    }
  });

  it("emits valid claim offsets that re-slice to the cite text", async () => {
    const drafts = await draftThreeVariants({
      lead: LEAD,
      signal: SIGNAL,
      pitch: PITCH,
      llm: new MockLLMAdapter(),
    });
    for (const d of drafts) {
      assert.ok(d.claims, `claims missing for ${d.variant}`);
      assert.ok(
        d.claims!.length >= 1,
        `expected >=1 claim for ${d.variant}, got ${d.claims!.length}`,
      );
      for (const c of d.claims!) {
        assert.equal(
          d.body.slice(c.start, c.end),
          c.text,
          `slice mismatch for ${d.variant}`,
        );
        assert.equal(c.sourceUrl, SIGNAL.sourceUrl);
      }
    }
  });

  it("assigns 'high' confidence for funding signals", async () => {
    const drafts = await draftThreeVariants({
      lead: LEAD,
      signal: SIGNAL,
      pitch: PITCH,
      llm: new MockLLMAdapter(),
    });
    for (const d of drafts) {
      assert.equal(
        d.confidence,
        "high",
        `expected high confidence for ${d.variant}, got ${d.confidence} (${d.rationale})`,
      );
    }
  });
});

describe("parseThreeVariantJSON", () => {
  it("parses bare JSON object with body fields", () => {
    const raw = JSON.stringify({
      direct: { body: "A" },
      story: { body: "B" },
      question: { body: "C" },
    });
    const out = parseThreeVariantJSON(raw);
    assert.deepEqual(out, { direct: "A", story: "B", question: "C" });
  });

  it("parses JSON wrapped in ```json fences and surrounding prose", () => {
    const raw =
      "Sure, here you go:\n```json\n" +
      JSON.stringify({
        direct: { body: "A" },
        story: { body: "B" },
        question: { body: "C" },
      }) +
      "\n```";
    const out = parseThreeVariantJSON(raw);
    assert.ok(out);
    assert.equal(out!.direct, "A");
    assert.equal(out!.question, "C");
  });

  it("accepts string-shaped values (no body wrapper)", () => {
    const raw = JSON.stringify({ direct: "A", story: "B", question: "C" });
    const out = parseThreeVariantJSON(raw);
    assert.deepEqual(out, { direct: "A", story: "B", question: "C" });
  });

  it("returns null on malformed JSON", () => {
    assert.equal(parseThreeVariantJSON("not json at all"), null);
    assert.equal(parseThreeVariantJSON('{"direct":"A"}'), null);
    assert.equal(parseThreeVariantJSON(""), null);
  });
});
