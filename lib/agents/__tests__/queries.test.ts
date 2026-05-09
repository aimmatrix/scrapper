/**
 * queries tests — pure ICP -> Tavily query strings.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import { buildSearchQueries } from "../queries";
import type { ICP } from "../../types";

test("buildSearchQueries: returns 2-4 queries", () => {
  const icp: ICP = {
    description: "fintech CTOs at Series A who raised funding",
    industry: "fintech",
    role: "CTO",
    companyStage: "Series A",
    signalHint: "raised funding",
  };
  const queries = buildSearchQueries(icp);
  assert.ok(queries.length >= 2 && queries.length <= 4, `got ${queries.length}`);
});

test("buildSearchQueries: funding-hint puts funding query first", () => {
  const icp: ICP = {
    description: "fintech Series A funding",
    industry: "fintech",
    role: "CTO",
    companyStage: "Series A",
    signalHint: "raised funding",
  };
  const [first] = buildSearchQueries(icp);
  assert.match(first, /funding/i);
  assert.match(first, /fintech/i);
  assert.match(first, /Series A/);
});

test("buildSearchQueries: hiring-hint includes a hiring query", () => {
  const icp: ICP = {
    description: "fintech head of engineering",
    industry: "fintech",
    role: "Head of Engineering",
    signalHint: "hiring",
  };
  const queries = buildSearchQueries(icp);
  assert.ok(
    queries.some((q) => /hiring/i.test(q)),
    `expected at least one hiring query: ${JSON.stringify(queries)}`,
  );
});

test("buildSearchQueries: exec move hint produces an exec-related query", () => {
  const icp: ICP = {
    description: "saas CTOs",
    industry: "saas",
    role: "CTO",
    signalHint: "exec move",
  };
  const queries = buildSearchQueries(icp);
  assert.ok(
    queries.some((q) => /\bnew CTO\b|executive hire/i.test(q)),
    `expected exec-related query: ${JSON.stringify(queries)}`,
  );
});

test("buildSearchQueries: with no signalHint, defaults cover funding+exec+launch", () => {
  const icp: ICP = {
    description: "fintech CTOs",
    industry: "fintech",
    role: "CTO",
  };
  const queries = buildSearchQueries(icp);
  assert.ok(queries.length >= 2);
  assert.ok(queries.some((q) => /funding/i.test(q)));
});

test("buildSearchQueries: includes the current year", () => {
  const icp: ICP = { description: "fintech CTOs", industry: "fintech" };
  const queries = buildSearchQueries(icp);
  const year = String(new Date().getUTCFullYear());
  assert.ok(
    queries.every((q) => q.includes(year)),
    `every query should include ${year}: ${JSON.stringify(queries)}`,
  );
});

test("buildSearchQueries: never returns an empty array even with empty ICP", () => {
  const icp: ICP = { description: "" };
  const queries = buildSearchQueries(icp);
  assert.ok(queries.length >= 1);
});

test("buildSearchQueries: dedupes identical query strings", () => {
  const icp: ICP = {
    description: "fintech Series A",
    industry: "fintech",
    companyStage: "Series A",
    signalHint: "raised funding raised funding raised funding",
  };
  const queries = buildSearchQueries(icp);
  const set = new Set(queries);
  assert.equal(queries.length, set.size);
});

test("buildSearchQueries: derives industry from description when not explicit", () => {
  const icp: ICP = {
    description: "B2B fintech Series A CTOs",
    role: "CTO",
    companyStage: "Series A",
    signalHint: "raised funding",
  };
  const queries = buildSearchQueries(icp);
  assert.ok(
    queries.some((q) => /fintech/i.test(q)),
    "queries should still mention fintech via description",
  );
});

test("buildSearchQueries: sanitizes quotes in inputs", () => {
  const icp: ICP = {
    description: 'fintech "exotic" stage',
    industry: 'fintech "weird"',
    companyStage: 'Series "A"',
  };
  const queries = buildSearchQueries(icp);
  // Should not contain double-quotes (we strip them).
  assert.ok(queries.every((q) => !q.includes('"')));
});
