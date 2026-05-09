/**
 * GET /api/prewarm
 *
 * Tiny no-op call against the configured LLM and search adapters to warm cold
 * lambdas before the live demo. Safe to call repeatedly.
 *
 * Each adapter is invoked with the smallest plausible request:
 *   - LLM: 1-token completion against a trivial prompt.
 *   - Search: a single short query.
 *
 * Errors per-adapter are caught and reported in the response so a partial
 * outage (e.g. only Tavily down) still returns 200 with a diagnostic.
 */

import { NextResponse } from "next/server";

import { getLLMAdapter } from "@/lib/agents/llm";
import { getSearchAdapter } from "@/lib/agents/search";

export const dynamic = "force-dynamic";

type ProbeResult = "ok" | string;

export async function GET() {
  const llmProvider = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();
  const searchProvider = (process.env.SEARCH_PROVIDER ?? "mock").toLowerCase();

  const [llm, search] = await Promise.all([
    probeLLM(),
    probeSearch(),
  ]);

  return NextResponse.json({
    ok: llm === "ok" && search === "ok",
    llm: { provider: llmProvider, status: llm },
    search: { provider: searchProvider, status: search },
  });
}

async function probeLLM(): Promise<ProbeResult> {
  try {
    const adapter = getLLMAdapter();
    await adapter.complete({
      system: "ping",
      user: "ping",
      maxTokens: 1,
      temperature: 0,
    });
    return "ok";
  } catch (err) {
    return errMessage(err);
  }
}

async function probeSearch(): Promise<ProbeResult> {
  try {
    const adapter = getSearchAdapter();
    await adapter.search({ query: "ping", maxResults: 1 });
    return "ok";
  } catch (err) {
    return errMessage(err);
  }
}

function errMessage(err: unknown): string {
  if (err instanceof Error) return err.message.slice(0, 200);
  return String(err).slice(0, 200);
}
