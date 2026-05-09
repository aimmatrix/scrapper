/**
 * Phase 2 hallucination-guard tests for the extractor.
 *
 * Verifies that `signal.sourceUrl` and `signal.sourceTitle` are ALWAYS copied
 * from the SearchResult that Tavily actually returned — never from LLM
 * output. Even if the LLM tries to fabricate or mutate a URL, the extractor
 * must ignore it.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { ICP } from "../../types";
import type { LLMAdapter, LLMCompleteOptions } from "../llm";
import type { SearchResult } from "../search";
import { extractLeadFromResult } from "../extractor";

class FixedLLMAdapter implements LLMAdapter {
  private response: string;
  constructor(response: string) {
    this.response = response;
  }
  async complete(_opts: LLMCompleteOptions): Promise<string> {
    return this.response;
  }
}

const ICP_FIXTURE: ICP = {
  description: "B2B fintech Series A CTOs hiring engineers",
  industry: "fintech",
  role: "CTO",
  companyStage: "Series A",
};

const REAL_SEARCH_RESULT: SearchResult = {
  title: "Vault Finance closes $20M Series A — TechCrunch",
  url: "https://techcrunch.com/2026/05/01/vault-finance-series-a",
  snippet:
    "Vault Finance announced a $20M Series A led by Sequoia. CTO Jane Park said the team will expand into the EU.",
  publishedDate: "2026-05-01",
};

describe("extractLeadFromResult — hallucination guard", () => {
  it("uses Tavily's URL even when the LLM fabricates a different one", async () => {
    // LLM tries to insert a fabricated 'signal_url' / 'sourceUrl'.
    const llm = new FixedLLMAdapter(
      JSON.stringify({
        company: "Vault Finance",
        person: "Jane Park",
        role: "CTO",
        signal_type: "funding",
        signal_title: "Vault Finance closes $20M Series A",
        signal_summary:
          "Vault Finance closed a $20M Series A led by Sequoia.",
        // These are the bait fields — extractor must ignore them.
        signal_url: "https://evil.example.com/fabricated",
        sourceUrl: "https://evil.example.com/fabricated",
      }),
    );
    const out = await extractLeadFromResult(REAL_SEARCH_RESULT, ICP_FIXTURE, llm);
    assert.ok(out, "extractor should return a result");
    assert.equal(
      out!.signal.sourceUrl,
      REAL_SEARCH_RESULT.url,
      "sourceUrl must come from the SearchResult, never the LLM",
    );
    assert.equal(
      out!.signal.sourceTitle,
      REAL_SEARCH_RESULT.title,
      "sourceTitle must come from the SearchResult",
    );
  });

  it("returns null when the LLM replies with literal 'null'", async () => {
    const llm = new FixedLLMAdapter("null");
    const out = await extractLeadFromResult(REAL_SEARCH_RESULT, ICP_FIXTURE, llm);
    assert.equal(out, null);
  });

  it("returns null when the LLM emits malformed JSON", async () => {
    const llm = new FixedLLMAdapter("not json at all { broken");
    const out = await extractLeadFromResult(REAL_SEARCH_RESULT, ICP_FIXTURE, llm);
    assert.equal(out, null);
  });

  it("publishedAt is copied from result.publishedDate, not from the LLM", async () => {
    const llm = new FixedLLMAdapter(
      JSON.stringify({
        company: "Vault Finance",
        signal_type: "funding",
        signal_title: "Series A",
        signal_summary: "Closed Series A.",
        signal_date: "1999-01-01", // bait
        publishedAt: "1999-01-01", // bait
      }),
    );
    const out = await extractLeadFromResult(REAL_SEARCH_RESULT, ICP_FIXTURE, llm);
    assert.ok(out);
    assert.equal(out!.signal.publishedAt, REAL_SEARCH_RESULT.publishedDate);
  });

  it("never returns a sourceUrl outside the set of URLs the search adapter produced", async () => {
    // Simulate the lead-finder invariant: feed several results and assert
    // every emitted signal.sourceUrl is one of the input URLs.
    const results: SearchResult[] = [
      REAL_SEARCH_RESULT,
      {
        title: "Blok Pay raises $15M Series A — TechCrunch",
        url: "https://techcrunch.com/2026/04/22/blok-pay",
        snippet: "Blok Pay closed $15M Series A.",
        publishedDate: "2026-04-22",
      },
    ];
    const knownUrls = new Set(results.map((r) => r.url));

    // For each input, the LLM tries (poorly) to inject a different URL.
    const fabrications = [
      "https://evil.example.com/a",
      "https://evil.example.com/b",
    ];
    for (let i = 0; i < results.length; i += 1) {
      const llm = new FixedLLMAdapter(
        JSON.stringify({
          company: i === 0 ? "Vault Finance" : "Blok Pay",
          signal_type: "funding",
          signal_title: "Series A",
          signal_summary: "Closed Series A.",
          signal_url: fabrications[i],
          sourceUrl: fabrications[i],
        }),
      );
      const out = await extractLeadFromResult(results[i], ICP_FIXTURE, llm);
      assert.ok(out);
      assert.ok(
        knownUrls.has(out!.signal.sourceUrl),
        `sourceUrl ${out!.signal.sourceUrl} not in adapter-provided URL set`,
      );
    }
  });
});
