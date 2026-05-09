# Scrapper Requirements (post-pivot)

## v1 (Ship for Demo)

### Input (INPUT)
- [ ] **INPUT-01**: User can type an ICP description in a textarea (e.g., "B2B fintech CTOs at Series A companies who raised in last 90 days")
- [ ] **INPUT-02**: User enters a single "Pitch" field describing what they sell + ICP fit (one paragraph)
- [ ] **INPUT-03**: Sample ICP button populates a real working ICP so judges can run the demo instantly
- [ ] **INPUT-04**: Power-user mode: paste a prospect list (CSV/textarea) instead of ICP — same downstream pipeline
- [ ] **INPUT-05**: System caps at 20 leads per run with clear messaging
- [ ] **INPUT-06**: ICP textarea has placeholder examples so users aren't staring at a blank box

### Lead Discovery (LEAD)
- [ ] **LEAD-01**: Given an ICP, agent extracts structured fields (industry, role, company stage, signal type, recency) via LLM
- [ ] **LEAD-02**: Agent searches Tavily for recent news matching the ICP (signal-first approach: search the events, not the companies)
- [ ] **LEAD-03**: Agent parses each result into `{company, person, role, signal_summary, signal_url, signal_date}` via LLM extraction
- [ ] **LEAD-04**: Agent deduplicates by company (keep highest-specificity signal per company)
- [ ] **LEAD-05**: Agent returns up to 20 leads, signals pre-attached
- [ ] **LEAD-06**: If decision-maker isn't named in the article, agent does ONE follow-up Tavily search for "[Company] [role]" and falls back to "Founder/CEO" if still unfound
- [ ] **LEAD-07**: Agent never invents a person/company without a source URL

### Signal Verification (AGENT)
- [ ] **AGENT-01**: Each signal must have: type ∈ {funding, product_launch, hiring, exec_move, expansion, news}, summary, source URL, source title, date
- [ ] **AGENT-02**: Signals dated >60 days are dropped
- [ ] **AGENT-03**: Signals are ranked by specificity: funding > exec_move > product_launch > expansion > hiring > news
- [ ] **AGENT-04**: Confidence score per lead: high if signal is dated and from a reputable source; medium if dated but from a blog; low otherwise

### Email Drafter (DRAFT)
- [ ] **DRAFT-01**: For each lead, generate an opener under 80 words
- [ ] **DRAFT-02**: Email structure: hook referencing the specific signal → bridge to user's pitch → soft CTA
- [ ] **DRAFT-03**: Email never claims something not in the signal data (no fabricated quotes)
- [ ] **DRAFT-04**: Email mentions the signal type at minimum (verifiable via substring check on signal keywords)
- [ ] **DRAFT-05**: Each draft includes a `confidence` score (high / medium / low) inherited from the signal

### Output (OUT)
- [ ] **OUT-01**: Results display as a sortable table: lead | role | signal | source link | email draft | confidence
- [ ] **OUT-02**: Source link is clickable, prominent, and opens in new tab with `noopener`
- [ ] **OUT-03**: User can copy any individual email to clipboard with one click
- [ ] **OUT-04**: User can edit an email inline; changes persist in the table
- [ ] **OUT-05**: User can export full table as CSV with all 9 columns including source URLs
- [ ] **OUT-06**: Results stream in row-by-row as each lead completes (don't batch)

### Demo / Trust (TRUST)
- [ ] **TRUST-01**: Live progress per lead: "Searching ICP…", "Found 12 signals…", "Drafting email 3 of 10…"
- [ ] **TRUST-02**: Source title + URL is the most prominent data on each row (it's the moat)
- [ ] **TRUST-03**: Per-lead failures show a clear error in that row, don't block the rest

### Infrastructure (INFRA)
- [ ] **INFRA-01**: App deployed to Vercel with public URL for demo
- [ ] **INFRA-02**: Bedrock + Tavily API keys via env vars, never client-exposed
- [ ] **INFRA-03**: Server-side API route handles all LLM/search calls (no CORS, no key leaks)
- [ ] **INFRA-04**: LLM and search wrapped in adapter interfaces with `MockAdapter` fallbacks for keyless dev

## Out of Scope (v1)

- ❌ User accounts / authentication
- ❌ Sending emails (deliverability is a separate product)
- ❌ CRM integrations
- ❌ Database persistence (browser state + CSV is enough)
- ❌ LinkedIn scraping (ToS)
- ❌ Multi-step sequences
- ❌ Bulk runs >20 leads per ICP
- ❌ Saved ICP templates (post-MVP)
- ❌ A/B testing email copy

## Traceability

Filled by ROADMAP.md — each REQ-ID maps to exactly one phase.

| Phase | Requirements |
|-------|--------------|
| 1. Foundation | INFRA-01..04 |
| 2. Lead & Signal Discovery | LEAD-01..07, AGENT-01..04 |
| 3. Email Drafter | DRAFT-01..05 |
| 4. UI & Streaming | INPUT-01..06, OUT-01..06, TRUST-01..03 |
| 5. Integration & Demo | (cross-cutting) |
