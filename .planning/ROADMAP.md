# Scrapper Roadmap (post-pivot)

**5 phases** | **27 requirements** | Optimized for 3-agent parallel execution after Phase 1

## Phase Overview

| # | Phase | Goal | Requirements | Parallel? | Est. |
|---|-------|------|--------------|-----------|------|
| 1 | **Foundation** | Next.js + adapters + types + stub API | INFRA-01..04 | Sequential (foundational) | 2h |
| 2 | **Lead & Signal Discovery** | ICP → leads with signals via Tavily | LEAD-01..07, AGENT-01..04 | Parallel after P1 | 5h |
| 3 | **Email Drafter** | Bedrock-powered opener generation | DRAFT-01..05 | Parallel after P1 | 3h |
| 4 | **UI & Streaming** | ICP input, streaming results, table, CSV | INPUT-01..06, OUT-01..06, TRUST-01..03 | Parallel after P1 | 5h |
| 5 | **Integration & Demo** | Wire real adapters, demo dataset, polish, deploy | (cross-cutting) | Sequential after P2/3/4 | 3h |

**Total:** 18h work hours across 3 parallel tracks → ~10-13 hr wall clock with parallelization.

---

## Phase 1: Foundation

**Goal:** Working Next.js 15 app with adapter scaffolding, types, and stub API. Phase 2/3/4 agents can clone in parallel from here.

**Requirements:** INFRA-01..04

**Deliverables:**
- `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`
- `app/layout.tsx`, `app/page.tsx` (placeholder smoke-test UI), `app/globals.css`
- `app/api/research/route.ts` — POST endpoint stub returning mock data via orchestrator
- `lib/agents/llm.ts` — `LLMAdapter` interface + `MockLLMAdapter`, `BedrockLLMAdapter`, `AnthropicLLMAdapter`
- `lib/agents/search.ts` — `SearchAdapter` interface + `MockSearchAdapter`, `TavilySearchAdapter`
- `lib/agents/orchestrator.ts` — assembles pipeline, has clear `// PHASE 2:` and `// PHASE 3:` TODO markers
- `lib/types.ts` — full type set (see below)
- `lib/csv.ts` — `parseProspectCSV` + `exportResultsCSV`
- `components/SmokeTest.tsx` — replaced by Phase 4
- `.env.local.example`, `.gitignore`, `README.md`

**Type definitions to seed Phase 2/3/4:**
```ts
type ICP = { description: string; industry?; role?; companyStage?; signalHint? };
type Lead = { id; name?; role?; company; companyDomain?; raw? };
type Signal = { type; title; summary; sourceUrl; sourceTitle; publishedAt?; specificity };
type EmailDraft = { body; confidence; rationale? };
type ResearchResult = { lead; signal; email; status; error? };
type ResearchRequest = { mode: 'icp' | 'paste'; icp?; leads?: Lead[]; pitch };
```

**Success Criteria:**
1. `npm run dev` boots locally with no errors
2. `npm run typecheck` passes
3. `POST /api/research` with `{mode:'icp', icp:{description:'test'}, pitch:'test'}` returns mock `ResearchResult[]`
4. `LLM_PROVIDER=mock SEARCH_PROVIDER=mock` works without any keys
5. `LLM_PROVIDER=anthropic` works with just `ANTHROPIC_API_KEY` (lets us dev without AWS setup)

**Blocks:** Phases 2, 3, 4

---

## Phase 2: Lead & Signal Discovery

**Goal:** Given an ICP description, return up to 20 leads with verified, dated, sourced signals.

**Requirements:** LEAD-01..07, AGENT-01..04

**Approach:** **Signal-first.** Don't search for companies then look for signals. Search for *recent events matching the ICP* and back out the company+person from each event.

**Deliverables:**
- `lib/agents/icp-parser.ts` — `parseICP(description) → ICP` (LLM extracts structured fields)
- `lib/agents/lead-finder.ts` — `discoverLeads(icp): Promise<Array<{lead, signal}>>`
  - Builds Tavily queries from ICP (e.g., "fintech Series A 2026 announcement")
  - Filters by recency (60 days)
  - For each result, runs LLM extraction to pull `{company, person, role, signal_summary, signal_url, signal_date}`
  - Deduplicates by company (keep highest-specificity)
  - For results missing person, runs fallback Tavily search for "[Company] [role]"
  - Falls back to "Founder/CEO" if still no person found
- `lib/agents/signal-ranker.ts` — pure function, ranks signals by specificity
- `lib/agents/queries.ts` — query builders (4 query templates: funding, launch, exec_move, hiring)
- Unit tests for ranker, query builder, ICP parser (with `MockLLMAdapter`)
- One integration smoke test that hits real Tavily (skipped without key)

**Success Criteria:**
1. `discoverLeads({description: "B2B fintech Series A CTOs"})` returns 5-20 leads
2. Every lead has a signal with non-null `sourceUrl` from the actual Tavily response
3. Signals dated >60 days are excluded
4. Funding signals rank above blog posts
5. Failure on one search doesn't crash the function
6. Works with `MockLLMAdapter` + `MockSearchAdapter` for tests
7. **Hallucination guard:** every `sourceUrl` returned must match a URL Tavily actually returned (verifiable via test)

**Parallel with:** Phase 3, Phase 4

---

## Phase 3: Email Drafter

**Goal:** Given lead + signal + pitch, generate an <80-word personalized opener via the LLM adapter.

**Requirements:** DRAFT-01..05

**Deliverables:**
- `lib/agents/drafter.ts` — `draftEmail({lead, signal, pitch}): Promise<EmailDraft>`
- `lib/agents/prompts.ts` — system prompt + user prompt template, version-tagged
  - Prompt enforces: hook references signal → bridge to pitch → soft CTA
  - Prompt uses delimiters around signal data to prevent prompt injection
- Word-count post-processor (truncates if model overshoots 80 words)
- Confidence scoring: high if signal type ∈ {funding, exec_move, product_launch}, medium if hiring/expansion, low if news
- Hallucination guard: response must contain at least one keyword from signal title/URL
- Unit tests with `MockLLMAdapter` (deterministic outputs for snapshot tests)
- Eval set: 5 hand-crafted lead+signal pairs with judge criteria

**Success Criteria:**
1. `draftEmail({...})` returns email under 80 words 95% of the time on eval set
2. Email mentions the signal (substring check)
3. No prompt injection (signal text wrapped in `<signal>` tags)
4. With `MockLLMAdapter`, returns deterministic output
5. Confidence assignment matches the spec

**Parallel with:** Phase 2, Phase 4

---

## Phase 4: UI & Streaming

**Goal:** Polished single-page app — ICP textarea → live stream → editable results table → CSV export.

**Requirements:** INPUT-01..06, OUT-01..06, TRUST-01..03

**Deliverables:**
- `app/page.tsx` — full single-page app
- `components/ICPInput.tsx` — large textarea with placeholder examples + "Use sample ICP" button + "Advanced: paste prospect list" toggle
- `components/PitchInput.tsx` — single-paragraph "what you sell" field
- `components/ResultsTable.tsx` — sortable, editable, prominent source links
- `components/StatusCell.tsx` — per-row state machine: pending → searching → drafting → done | error
- `components/SourceLink.tsx` — favicon + title + URL, opens in new tab
- `components/RunButton.tsx` + `components/StreamingProgress.tsx` — live status banner during run
- `lib/streaming.ts` — client-side SSE consumer hook
- `app/api/research/route.ts` — converted to SSE streaming endpoint that yields per-lead updates
- Tailwind styling: clean, professional, light-mode primary, demo-ready
- Mobile responsive at 375px (hackathon viewing on phones)

**Develops against:** `MockAdapter` (returns 5 fake leads with fake signals) so Phase 4 doesn't block on Phase 2/3.

**Success Criteria:**
1. Type ICP + pitch + click "Run" → results stream in within 2s of first lead completing
2. Source links open in new tab, are visually prominent
3. CSV export downloads file with all 9 columns
4. Edit-in-place persists across re-renders
5. Mobile responsive
6. No console errors during full run

**Parallel with:** Phase 2, Phase 3

---

## Phase 5: Integration & Demo Polish

**Goal:** Real services wired end-to-end. Demo dataset prepared. Recorded fallback video. Production deploy.

**Deliverables:**
- Switch env to `LLM_PROVIDER=bedrock` (or `anthropic` if Bedrock not set up) and `SEARCH_PROVIDER=tavily`
- E2E smoke test: 3 different ICPs → all return ≥5 leads with valid source URLs
- **Demo dataset:** 2 hand-curated ICPs guaranteed to return strong results (recent verified news in those spaces)
- Pre-warm: hit Bedrock + Tavily on app boot to avoid cold-start lag during demo
- Error boundary: per-lead failures show friendly message, don't kill the run
- Loading states polished
- **Recorded 90s demo video** as backup if live demo Wi-Fi fails
- Production env vars set in Vercel
- Final deploy + DNS check
- 1-page FOUNDER_READINESS.md printed for the pitch portion

**Success Criteria:**
1. Demo ICPs produce verified, real, dated signals on every run
2. End-to-end run completes in <90s for 10 leads
3. No console errors during demo flow
4. Recorded video exists and plays
5. Vercel URL is shareable and loads <2s

**Sequential after:** Phases 2, 3, 4

---

## Parallelization Plan for Build Agents

After Phase 1 ships, dispatch **3 agents in parallel**:

| Agent | Phase | Independent? | Mock dependencies |
|-------|-------|--------------|-------------------|
| Agent A | Phase 2 | ✓ Pure backend | `MockLLMAdapter` for LLM extraction |
| Agent B | Phase 3 | ✓ Pure backend | Phase 2's types only (already in `lib/types.ts`) |
| Agent C | Phase 4 | ✓ Frontend | `MockAdapter` returns fake leads |

All converge in Phase 5 (integration), human-driven.

## State

- Current phase: **0 (planning complete, pivot done, ready to build)**
- Next action: Dispatch Foundation agent (Phase 1) — sequential
