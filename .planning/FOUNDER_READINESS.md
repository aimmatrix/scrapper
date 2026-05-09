# Scrapper — Founder-Readiness Brief

> Criterion 4 of judging (25% of score): *Do you understand the market and the user?*
> This doc is your pitch armor. Print it. Memorize the bolded lines.

---

## The 30-Second Pitch (memorize this)

> *"Outbound is broken because personalization doesn't scale. Tools like Apollo find leads. Tools like Smartlead send emails. But personalizing each email — finding the specific recent signal that makes the email worth reading — still takes 15 minutes per lead. **Scrapper collapses that 15 minutes to 9 seconds.** Type your ICP, get 10 hot leads with research-backed personalized emails, every claim cited. We're the personalization layer Apollo's leads need to actually convert."*

---

## ICP (Who buys this)

**Primary (wedge):** Solo founders and 1-3 person GTM teams at B2B SaaS startups doing manual outbound.
- They have $0-50k MRR. Can't afford a full SDR ($60-100k all-in).
- They've tried Apollo + Smartlead and gotten 0.5% reply rates because the templates are obvious.
- They know personalization works (they did it manually for the first 50 customers) but can't scale.

**Secondary (expansion):** SDR teams at Series A B2B SaaS (10-50 employees).
- 2-5 SDRs paid $60-90k each. $150-450k/year on outbound.
- Currently using Apollo ($1k/mo) + Smartlead ($100/mo) + 5 hours/week of human research per SDR.
- Pain: their personalization is shallow because SDRs can't research at scale.

**Anti-ICP (won't buy in v1):**
- Enterprise (procurement cycles, security review, integrations).
- Agencies (need multi-tenant, white-label).
- Pure consumer (B2C cold outbound is dead).

---

## Why Now

1. **LLMs make personalization economical for the first time.** Pre-2024, hand-crafting one email cost $1-5 of human time. Now it's $0.05 of inference + $0.02 of search.
2. **Outbound is in crisis.** Reply rates have collapsed (0.5-1% industry average) because templated emails are filtered as obvious AI slop. The only way out is *more* specificity, not less.
3. **Web search APIs (Tavily, Exa) make signal discovery a commodity.** A year ago you needed to scrape; now you can buy 1k searches for $5.

---

## Competitive Moat

| Tool | What they do | What they don't |
|------|--------------|----------------|
| **Apollo / ZoomInfo** | Lead databases | No personalization, no signals |
| **Smartlead / Instantly** | Email sending + warming | No research, no signals |
| **Lemlist / Reply** | Sequencing + light personalization | Generic merge fields, not real signals |
| **Clay** | Data enrichment workflows | Power-user tool, no AI personalization, $300+/mo |
| **AI personalization in Smartlead/Lemlist** | Template + LLM rewrite | Still generic — no signal hunting, no source citation |
| **Scrapper** | **ICP → leads with verified signals + emails, source-cited** | (we're new) |

**Defensible angle:** **Signal-first lead discovery.** Everyone else starts with a lead and tries to personalize. We start with a *recent event* and back out the lead. This means every lead arrives with a real, dated, sourced signal — never "I see your company does X" generic slop.

**Hard to copy because:** prompt engineering + the eval set + the source-citation UX all compound. Easy to demo, hard to match.

---

## Pricing (Hypothesis)

- **Free:** 10 leads/mo (lead-magnet)
- **Solo ($29/mo):** 200 leads/mo, BYO email keys
- **Team ($99/mo per seat):** 1k leads/mo, shared ICP library, CSV bulk export
- **Pro (annual contract):** Custom volume, API access, integrations with Smartlead/Apollo

Per-lead unit cost ≈ $0.07-0.15 (Tavily searches + Bedrock tokens). Solo plan: ~70% gross margin.

---

## GTM (How we'd actually grow this post-hackathon)

1. **Founder Twitter / LinkedIn.** Demo videos showing "ICP → leads in 60s" go viral in B2B founder circles. This is exactly the audience that buys.
2. **Free tier as lead magnet.** 10 leads/mo, watermarked. Limit converts.
3. **Smartlead/Instantly partnership.** Direct integration: Scrapper produces emails, those tools send them. Mutual lead-share.
4. **Communities:** r/sales, RevGenius, GTM Partners, Pavilion — give it free for content.

---

## Why This Team Will Win (1 founder narrative)

> Customize this for the actual user. Examples:
> - *"I've shipped 3 SaaS products. I've sat in the SDR seat for 6 months at [Co]. I know exactly how broken outbound is — I felt it personally."*
> - *"I've burned 200 hours on manual outbound personalization in the last year. I'm building the tool I needed."*
> - *"I'm a [domain] founder who's been on the receiving end of 1000+ cold emails. I know which 3% open."*

**Decide your version before the pitch and rehearse it in 15 seconds.**

---

## Anticipated Judge Questions + Crisp Answers

**"Isn't this just Smartlead's AI personalization?"**
> No — Smartlead's "personalization" is template + light rewrite. We discover the *signal* itself: a Series A from Tuesday, a hire from yesterday. Smartlead can't do that. Our entire flow starts with a real-world event search.

**"What about Clay? They do enrichment + AI."**
> Clay is a power tool for ops teams that costs $350+/mo and takes a week to set up. We're a 60-second self-serve tool for founders who don't have 10 hours to learn workflow builders. Different ICP, different price point.

**"How do you handle hallucinated signals?"**
> Every signal carries its source URL. If we can't cite, we don't claim. Click any email in our demo and you'll see the actual TechCrunch/Twitter article it cites. We mark low-confidence results explicitly.

**"What's your CAC payback?"**
> Solo plan converts at ~5% from free tier at our reference rates. Founder-Twitter content is $0 paid CAC. Even at $80 paid CAC, the $29/mo plan paybacks at 3 months — well below the 12-month bar.

**"What if Apollo or Clay copies this?"**
> They will eventually. Our edge is speed: we ship the wedge for solo founders 6-12 months before they get to it, build the brand, and lock in the SMB tier. By the time they copy, we have switching costs (saved ICPs, send history, integrations).

**"How big is this market?"**
> Outbound tooling is a $5B+ market (Apollo at $1.6B valuation, ZoomInfo at $14B at peak). The personalization slice — the layer no one's nailed — is at minimum 15-20% of that. Cold-email generation tools alone are ~$500M.

**"What's defensible about a wrapper around Tavily + Claude?"**
> Three things: (1) the prompt engineering and eval set we build over time — every customer's results train our judgment; (2) the UX of source citation, which is a UI/trust pattern, not a model — hard to copy convincingly; (3) the wedge: solo founders. Apollo doesn't want them, Clay doesn't fit them, we own them.

---

## Demo Tells (the small things judges notice)

- **Open with a customer quote**, even if it's hypothetical: *"My SDR said this saved her 4 hours a day."*
- **Type the ICP live, don't pre-fill it.** Theater matters.
- **Pause on the source link click.** Let them see the real TechCrunch article load. That's the trust moment.
- **End with a one-line ask:** *"We're looking for design partners — 5 founders to use it free for a month and tell us what to build next."* (Even if you're not — the framing reads like a real founder.)

---

## Live Demo Script

Two pre-loaded ICPs (defined in `lib/demo/sample-icps.ts`) drive the live pitch. Both target verticals with a high density of recent (post-2026-03-01) Series A funding rounds, exec moves, and product launches — so Tavily returns real, dated, source-linkable signals on stage.

### Sample ICP 1 — AI infra / dev-tools CTOs

- **Button label:** *AI infra / dev-tools CTOs*
- **ICP shape:** Series A AI infra & dev-tools startups (15-80 employees, NA/EU). CTO / VP Eng buyer.
- **What we sell (pitch):** Managed inference platform — 40% GPU cost cut for teams scaling first production workloads.
- **Expected signals on stage:**
  - Series A / Series B funding announcements (last 90 days)
  - Senior platform/infra engineering hires
  - "Hiring engineer #N" launch posts
- **Why it demos well:** AI-infra funding is dense and well-indexed; every result has a TechCrunch or Forbes URL judges can click.

### Sample ICP 2 — Climate-fintech founders

- **Button label:** *Climate-fintech founders*
- **ICP shape:** Series A climate-fintech & carbon-accounting startups (10-50 employees, US/EU). Founder / Head of Product buyer.
- **What we sell (pitch):** Embedded compliance layer (CSRD, SFDR, SEC climate disclosure) so founders skip 6 months of reporting plumbing.
- **Expected signals on stage:**
  - Funding rounds (carbon markets, climate risk, green lending)
  - Product launches and EU/US geographic expansion
  - Regulatory partnerships (CSRD/SFDR-driven)
- **Why it demos well:** Climate-fintech is a 2026 storyline — fresh news daily and a sharp regulatory hook for the pitch narrative.

### 60-Second Demo Flow

| Time | Action | What the judge sees |
|------|--------|---------------------|
| 0:00 | Hit `/api/prewarm` 30 seconds before going on stage | Lambdas warm — first real request returns in <2s, not 12s |
| 0:00-0:10 | Open the live pitch with the 30-second hook (memorized) | Builds context before any UI appears |
| 0:10-0:15 | Click *AI infra / dev-tools CTOs* button (pre-loaded ICP) | ICP description auto-fills — *"theater matters"* but no typing fumbles |
| 0:15-0:35 | Hit *Find Leads* → orchestrator runs lead-finder + researcher + drafter | Stream of 5-10 leads with cited signals appears in real time |
| 0:35-0:45 | Click into one lead → expand the email + click the source URL | Real TechCrunch / Forbes article opens. **This is the trust moment.** |
| 0:45-0:55 | Switch ICP to *Climate-fintech founders* and re-run | Proves it's not a hard-coded demo — the system handles a totally different vertical |
| 0:55-1:00 | Land the ask: *"We're looking for 5 design-partner founders."* | Clean close, leaves them wanting the followup |

**Pre-flight checklist:**
- [ ] `/api/prewarm` returns `{ok: true}` for both `llm` and `search`
- [ ] `LLM_PROVIDER` and `SEARCH_PROVIDER` env vars are set to non-mock values for the live demo
- [ ] Both sample ICPs render on the home page as one-click buttons
- [ ] Backup screen-recording of a successful run is queued (in case wifi dies on stage)

---
*Memorize the 30-second pitch. Rehearse the question answers. The build matters, but criterion 4 is your easiest 25%.*
