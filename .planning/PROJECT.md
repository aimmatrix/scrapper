# Scrapper

> **Hackathon MVP** — Future Founders Hackathon · Vertical 2 (10x Outbound Engine)

## What This Is

You type a one-line ICP. Scrapper discovers 10-20 companies that match it, finds the decision-maker at each, attaches a verified recent signal (funding, launch, hiring, exec move), and drafts a personalized opener for each — every email cites a clickable source so judges know we didn't hallucinate.

**Replaces what an SDR + Apollo + ZoomInfo + Smartlead would do, in 90 seconds.**

## Core Value

**Type your ICP. Get 10 hot leads with research-backed personalized emails — every claim cited.**

If we cut everything else, the one thing that must work: type *"B2B fintech CTOs at Series A companies who raised in the last 90 days"* → 60 seconds → 10 leads, each with a verifiable signal and a custom email.

## Differentiator (The Demo Beat)

**Signal-first lead discovery.** Most outbound tools find leads, then try to personalize. We invert it: search the web for *recent events matching the ICP* (Series A announcements, product launches, exec hires), then back out the company and decision-maker from those events. Every lead arrives with a real, dated, sourced signal pre-attached. Judges click any source link and verify on the spot.

> **Bad:** *"I saw your company does fintech."*
> **Good:** *"Saw your $20M Series A announcement Tuesday and Bob's note about expanding to EU — we help fintechs with that exact transition."*

## Stack

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Frontend | Next.js 15 (App Router) + Tailwind | Streaming SSE, fastest to ship |
| Hosting | Vercel | 1-click deploy, zero infra |
| LLM | AWS Bedrock (Claude Sonnet) — abstracted | AWS prize-track friendly; `AnthropicAdapter` + `MockAdapter` swap-ins |
| Web Search | Tavily API | Dated results, recency filter, generous free tier |
| State | Browser only (no DB) | CSV is the export format |
| Auth | None | Out of scope |
| Email Sending | None — generate only | Deliverability is a separate product |

**Adapter pattern** (`lib/agents/`) lets us swap Bedrock ↔ Anthropic ↔ AWS Kiro without touching app code.

## Constraints

- **Timeline:** <48 hrs hackathon
- **Team:** Solo developer + parallel AI agents
- **Output cap:** 20 leads per ICP run
- **No LinkedIn scraping** (ToS) — Tavily web search instead

## Demo Script (90 seconds)

1. **Hook (10s):** "Outbound takes 2 hours per 10 emails. Watch this."
2. **Type (5s):** Live-type ICP: *"B2B fintech CTOs at Series A companies who raised in the last 90 days"* + pitch
3. **Watch (45s):** Stream live: "Searching… found 12 fundings… extracting leads… drafting…"
4. **Reveal (20s):** Table: 10 companies, 10 CTOs, 10 dated funding signals, 10 emails. **Click a source link → opens the actual TechCrunch article.** Mic drop.
5. **Export (10s):** CSV download. "Now imagine running this 5 times a day."

## Key Decisions

| Decision | Rationale |
|----------|-----------|
| **Pivot to ICP-driven discovery** | Vertical 2 asks for "ICP description → leads"; original "paste prospects" was Smartlead-tier |
| Signal-first search (not company-first) | One Tavily query yields N leads with signals pre-attached; faster + better demo |
| Bedrock + adapters over direct Kiro | Faster setup; adapter pattern keeps Kiro-swap option open |
| Tavily over Exa | Dated results matter more than semantic ranking for "happened in last 60 days" |
| Source link inline (P0) | The demo moment. Cannot cut. |
| Cap 20 leads | Cost + latency control; demo at 10 |

## Out of Scope

- Authentication / accounts
- Sending emails (just drafting)
- CRM integration
- Bulk runs >20 leads per ICP
- LinkedIn scraping (use Tavily web search instead)
- Multi-step email sequences (opener only)
- Analytics / tracking
- A/B testing copy variants

## Risks

| Risk | Mitigation |
|------|-----------|
| Hallucinated signals | Source-URL is required field; no signal = no email |
| Tavily returns junk for vague ICPs | Pre-validate ICP via LLM extraction; ask user to refine if too thin |
| LLM rate limits during demo | Pre-cache 1-2 demo ICPs as deterministic fallback |
| Bedrock cold start | Warm up with dummy call on app boot |
| Decision-maker not findable | Fall back to "Founder/CEO" + company-level email |
| Wi-Fi fails during live demo | Pre-record 90s demo video as backup |

---
*Last updated: 2026-05-09 — pivoted to ICP-driven discovery (Vertical 2 alignment)*
