/**
 * signal-ranker tests — pure scoring logic, no I/O.
 * Run via `node_modules/.bin/sucrase-node lib/agents/__tests__/signal-ranker.test.ts`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  rankSignals,
  specificityScore,
} from "../signal-ranker";
import type { Signal } from "../../types";

const NOW = Date.parse("2026-05-09T00:00:00Z");

function mkSignal(overrides: Partial<Signal> = {}): Signal {
  return {
    type: "news",
    title: "t",
    summary: "s",
    sourceUrl: "https://example.com/x",
    sourceTitle: "x",
    publishedAt: undefined,
    specificity: 0,
    ...overrides,
  };
}

test("specificityScore: funding base score is 1.0", () => {
  const s = mkSignal({ type: "funding" });
  assert.equal(specificityScore(s, NOW), 1);
});

test("specificityScore: news base score is 0.3", () => {
  const s = mkSignal({ type: "news" });
  assert.equal(specificityScore(s, NOW), 0.3);
});

test("specificityScore: ordering — funding > exec_move > product_launch > expansion > hiring > news > none", () => {
  const types: Signal["type"][] = [
    "funding",
    "exec_move",
    "product_launch",
    "expansion",
    "hiring",
    "news",
    "none",
  ];
  const scores = types.map((t) => specificityScore(mkSignal({ type: t }), NOW));
  for (let i = 1; i < scores.length; i++) {
    assert.ok(scores[i - 1] > scores[i], `score[${i - 1}] > score[${i}] failed: ${scores}`);
  }
});

test("specificityScore: dated within 14 days adds +0.10", () => {
  const dated = mkSignal({
    type: "hiring",
    publishedAt: new Date(NOW - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  });
  const undated = mkSignal({ type: "hiring" });
  assert.equal(specificityScore(undated, NOW), 0.5);
  assert.equal(specificityScore(dated, NOW), 0.6);
});

test("specificityScore: dated >14 days does NOT add the bonus", () => {
  const old = mkSignal({
    type: "hiring",
    publishedAt: new Date(NOW - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  });
  assert.equal(specificityScore(old, NOW), 0.5);
});

test("specificityScore: reputable source adds +0.05", () => {
  const tc = mkSignal({
    type: "hiring",
    sourceUrl: "https://techcrunch.com/2026/05/05/foo",
  });
  assert.equal(specificityScore(tc, NOW), 0.55);
});

test("specificityScore: reputable + recent stacks", () => {
  const both = mkSignal({
    type: "exec_move",
    sourceUrl: "https://www.bloomberg.com/news/x",
    publishedAt: new Date(NOW - 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  });
  // 0.85 + 0.10 + 0.05 = 1.0
  assert.equal(specificityScore(both, NOW), 1.0);
});

test("specificityScore: capped at 1.0 when funding+recent+reputable would exceed", () => {
  const s = mkSignal({
    type: "funding",
    sourceUrl: "https://www.reuters.com/article",
    publishedAt: new Date(NOW).toISOString().slice(0, 10),
  });
  assert.equal(specificityScore(s, NOW), 1);
});

test("specificityScore: none type stays at 0", () => {
  const s = mkSignal({
    type: "none",
    sourceUrl: "https://www.bloomberg.com/x",
    publishedAt: new Date(NOW).toISOString().slice(0, 10),
  });
  // 0 + 0.10 + 0.05 = 0.15 — base is 0 but bonuses still apply per spec.
  assert.equal(specificityScore(s, NOW), 0.15);
});

test("specificityScore: invalid publishedAt is ignored, no bonus", () => {
  const s = mkSignal({ type: "funding", publishedAt: "not-a-date" });
  assert.equal(specificityScore(s, NOW), 1.0);
});

test("specificityScore: malformed sourceUrl doesn't throw", () => {
  const s = mkSignal({ type: "funding", sourceUrl: "not a url" });
  assert.equal(specificityScore(s, NOW), 1.0);
});

test("rankSignals: sorts descending by specificity", () => {
  const a = mkSignal({ specificity: 0.3, title: "a" });
  const b = mkSignal({ specificity: 0.9, title: "b" });
  const c = mkSignal({ specificity: 0.6, title: "c" });
  const out = rankSignals([a, b, c]);
  assert.deepEqual(
    out.map((s) => s.title),
    ["b", "c", "a"],
  );
});

test("rankSignals: does not mutate input", () => {
  const a = mkSignal({ specificity: 0.3, title: "a" });
  const b = mkSignal({ specificity: 0.9, title: "b" });
  const input = [a, b];
  const out = rankSignals(input);
  assert.equal(input[0].title, "a"); // original first element unchanged
  assert.equal(out[0].title, "b");
});

test("rankSignals: empty list returns empty list", () => {
  assert.deepEqual(rankSignals([]), []);
});
