/**
 * Phase 6 unit tests — extractCitations.
 *
 * Verifies the cite-tag post-processor:
 *   - 0 cites: body unchanged, claims=[]
 *   - 1/2/3 cites: tags stripped, offsets land on the cited substring
 *   - sourceUrl/sourceTitle/publishedAt propagate from signal
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";

import type { Signal } from "@/lib/types";
import { extractCitations } from "@/lib/agents/drafter";

const SIGNAL: Signal = {
  type: "funding",
  title: "Vault Finance closes $20M Series A",
  summary:
    "Vault Finance closed a $20M Series A led by Sequoia, with plans to expand into the EU.",
  sourceUrl: "https://example.com/vault-series-a",
  sourceTitle: "Vault Finance closes $20M Series A — TechCrunch",
  publishedAt: "2026-04-30",
  specificity: 0.95,
};

function assertOffsetsValid(body: string, claims: ReturnType<typeof extractCitations>["claims"]) {
  for (const c of claims) {
    assert.equal(
      body.slice(c.start, c.end),
      c.text,
      `body.slice(${c.start},${c.end}) should equal ${JSON.stringify(c.text)}; got ${JSON.stringify(body.slice(c.start, c.end))}`,
    );
  }
}

describe("extractCitations", () => {
  it("returns body unchanged and claims=[] when no <cite> tags appear", () => {
    const raw = "Saw your Series A. Worth a chat?";
    const { body, claims } = extractCitations(raw, SIGNAL);
    assert.equal(body, raw);
    assert.equal(claims.length, 0);
  });

  it("extracts a single cite, strips the tags, and produces a valid offset", () => {
    const raw = "Saw your <cite>$20M Series A</cite> last week. Worth a chat?";
    const { body, claims } = extractCitations(raw, SIGNAL);
    assert.ok(!body.includes("<cite>"), "body should have no <cite> open tag");
    assert.ok(!body.includes("</cite>"), "body should have no </cite> close tag");
    assert.equal(claims.length, 1);
    assert.equal(claims[0].text, "$20M Series A");
    assertOffsetsValid(body, claims);
    assert.equal(claims[0].sourceUrl, SIGNAL.sourceUrl);
    assert.equal(claims[0].sourceTitle, SIGNAL.sourceTitle);
    assert.equal(claims[0].publishedAt, SIGNAL.publishedAt);
  });

  it("extracts two cites with correct offsets after tag stripping", () => {
    const raw =
      "Saw your <cite>$20M Series A</cite> from <cite>Sequoia</cite>. Worth a chat?";
    const { body, claims } = extractCitations(raw, SIGNAL);
    assert.equal(claims.length, 2);
    assert.equal(claims[0].text, "$20M Series A");
    assert.equal(claims[1].text, "Sequoia");
    assertOffsetsValid(body, claims);
    assert.ok(!body.includes("<cite>"));
    assert.equal(
      body,
      "Saw your $20M Series A from Sequoia. Worth a chat?",
    );
  });

  it("extracts three cites and offsets remain valid for each", () => {
    const raw =
      "<cite>Vault Finance</cite> closed a <cite>$20M Series A</cite> led by <cite>Sequoia</cite> last month.";
    const { body, claims } = extractCitations(raw, SIGNAL);
    assert.equal(claims.length, 3);
    assert.deepEqual(
      claims.map((c) => c.text),
      ["Vault Finance", "$20M Series A", "Sequoia"],
    );
    assertOffsetsValid(body, claims);
    for (const c of claims) {
      assert.equal(c.sourceUrl, SIGNAL.sourceUrl);
      assert.equal(c.sourceTitle, SIGNAL.sourceTitle);
      assert.equal(c.publishedAt, SIGNAL.publishedAt);
    }
  });

  it("drops empty <cite></cite> spans without producing zero-length claims", () => {
    const raw = "Hello <cite></cite> world.";
    const { body, claims } = extractCitations(raw, SIGNAL);
    assert.equal(claims.length, 0);
    assert.equal(body, "Hello  world.");
  });
});
