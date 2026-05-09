/**
 * agent-events tests — verifies that runResearchStream surfaces a
 * "researcher-cam" timeline of AgentTimelineEvent instances at every
 * observable step in the pipeline (ICP parse, query fan-out, source scan,
 * signal pick, drafting, lead done).
 *
 * Runs end-to-end with the deterministic Mock adapters so no network
 * keys are required.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import type { AgentTimelineEvent, ResearchRequest } from "@/lib/types";
import { runResearchStream, type StreamEvent } from "@/lib/agents/orchestrator";

test("runResearchStream emits a researcher-cam timeline (mock adapters)", async () => {
  // Force mock adapters regardless of ambient env. The factories read these
  // each call, so setting them here is sufficient.
  process.env.LLM_PROVIDER = "mock";
  process.env.SEARCH_PROVIDER = "mock";

  const request: ResearchRequest = {
    mode: "icp",
    icp: {
      description:
        "B2B fintech CTOs at Series A who raised funding in the last 90 days",
      industry: "fintech",
      role: "CTO",
      companyStage: "Series A",
      signalHint: "raised funding",
    },
    pitch: "We help fintech CTOs turn funding moments into pipeline.",
  };

  const agentEvents: AgentTimelineEvent[] = [];
  const allEvents: StreamEvent[] = [];
  for await (const event of runResearchStream(request)) {
    allEvents.push(event);
    if (event.type === "agent_event") {
      agentEvents.push(event.event);
    }
  }

  // Every emitted agent event must carry a non-empty ISO timestamp.
  for (const e of agentEvents) {
    assert.ok(
      typeof e.ts === "string" && e.ts.length > 0,
      `agent event ${e.type} missing ts`,
    );
    assert.ok(
      !Number.isNaN(Date.parse(e.ts)),
      `agent event ${e.type} ts not parseable: ${e.ts}`,
    );
  }

  const countByType = (t: AgentTimelineEvent["type"]) =>
    agentEvents.filter((e) => e.type === t).length;

  assert.ok(
    countByType("thought") >= 1,
    `expected >=1 thought event (ICP parse), got ${countByType("thought")}`,
  );
  assert.ok(
    countByType("query") >= 1,
    `expected >=1 query event, got ${countByType("query")}`,
  );
  assert.ok(
    countByType("source_scanned") >= 1,
    `expected >=1 source_scanned event, got ${countByType("source_scanned")}`,
  );
  assert.ok(
    countByType("signal_picked") >= 1,
    `expected >=1 signal_picked event, got ${countByType("signal_picked")}`,
  );
  assert.ok(
    countByType("drafting") >= 1,
    `expected >=1 drafting event, got ${countByType("drafting")}`,
  );
  assert.ok(
    countByType("lead_done") >= 1,
    `expected >=1 lead_done event, got ${countByType("lead_done")}`,
  );

  // The orchestrator must still emit a final `done` event so callers can
  // close the stream. Sanity-check that here.
  assert.ok(
    allEvents.some((e) => e.type === "done"),
    "expected a terminal done event",
  );
});
