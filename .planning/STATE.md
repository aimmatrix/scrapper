# Scrapper Project State

**Last updated:** 2026-05-09 — post-pivot

## Current Status

- **Phase:** 0 (Planning complete, pivot done)
- **Hackathon:** Future Founders, Vertical 2 (10x Outbound Engine)
- **Next:** Dispatch Foundation agent (Phase 1)
- **Mode:** Hackathon (parallel-execution optimized)

## Pivot Note (2026-05-09)

Switched from "paste prospects → personalize emails" to **"ICP description → discover leads with signals → personalize emails"** to match Vertical 2's brief: *"takes an ICP description. Output: research-backed, hyper-relevant leads with high intent."*

The original "paste prospects" path is preserved as a power-user mode (INPUT-04) but is not the primary demo flow.

## Phase Progress

| Phase | Status | Notes |
|-------|--------|-------|
| 1. Foundation | ⬜ Not started | Sequential — must complete before parallel work |
| 2. Lead & Signal Discovery | ⬜ Not started | Parallel after P1 — biggest scope |
| 3. Email Drafter | ⬜ Not started | Parallel after P1 |
| 4. UI & Streaming | ⬜ Not started | Parallel after P1 |
| 5. Integration & Demo | ⬜ Not started | Sequential after P2/3/4 |

## Active Decisions Log

- **2026-05-09:** Pivoted to ICP-driven discovery for Vertical 2 alignment.
- **2026-05-09:** Signal-first search strategy (search events, back out leads) over company-first.
- **2026-05-09:** Three LLM adapters (Bedrock, Anthropic, Mock) so dev unblocks without AWS setup.
- **2026-05-09:** Source-link UI is P0 — cannot cut. Demo moment.

## Open Questions

- Bedrock Sonnet model availability in user's AWS region — verify before P5.
- Tavily API key acquired? (User to confirm before P2 hits real search.)
- Custom domain for demo, or default `*.vercel.app`?

## Blockers

None currently.
