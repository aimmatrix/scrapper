/**
 * Sample ICPs hand-picked for the live Scrapper pitch.
 *
 * Each entry maps to a vertical with a high density of recent (post 2026-03-01),
 * Tavily-findable news: Series A funding rounds, exec moves, and product launches.
 *
 * These are NOT fictional companies — they are plausible search-target shapes
 * (industries + role + signal hint) that downstream agents will resolve to real
 * news via the configured search adapter.
 *
 * Used by the home page to render quick-pick buttons for the demo flow.
 *
 * Note: as of the 3-variant rollout, every lead produced from these sample
 * ICPs ships three opener variants per result (direct / story / question)
 * with cited claims. The data shape here is unchanged — variants are a
 * downstream drafter concern.
 */

export type SampleICP = {
  /** Short button label (≤30 chars). */
  label: string;
  /** 3-4 sentence ICP someone would type into the input box. */
  description: string;
  /** Single-paragraph "what you sell" pitch fed to the drafter. */
  pitch: string;
};

export const SAMPLE_ICPS: SampleICP[] = [
  {
    label: "AI infra / dev-tools CTOs",
    description:
      "CTOs and VPs of Engineering at Series A AI infrastructure and developer-tools startups (15-80 employees) in North America or Europe. Companies building model-serving, vector databases, observability, or agent frameworks. Recently funded — they just took a round in the last 90 days and are hiring platform engineers. The signal I want is fresh funding announcements or senior engineering hires.",
    pitch:
      "We sell a managed inference platform that cuts GPU spend 40% for AI infra teams scaling past their first production workloads. Our wedge is post-Series-A teams who just doubled their engineering org and are about to discover their cloud bill is the second-biggest line item after payroll. Target buyer is the CTO or VP Eng who owns infra cost.",
  },
  {
    label: "Climate-fintech founders",
    description:
      "Founders and Heads of Product at Series A climate-fintech and carbon-accounting startups (10-50 employees), primarily US and EU. Companies building carbon markets, climate risk analytics, ESG data, or green-lending platforms. They've raised in the last six months and are launching a new product line or expanding into a new geography. Signals I care about: funding rounds, product launches, regulatory partnerships.",
    pitch:
      "We provide an embedded compliance layer for climate-fintech products — pre-built CSRD, SFDR, and SEC climate-disclosure workflows so founders don't burn six engineering months building reporting plumbing. Our buyer is the founder or Head of Product at a freshly funded climate-fintech who just told their board they'll ship the EU launch in Q3 and now needs the regulatory rails to actually do it.",
  },
  {
    label: "Cybersecurity Series B CISOs",
    description:
      "CISOs and Heads of Security at Series B cybersecurity startups (50-200 employees) in North America. Companies in detection-and-response, identity, cloud security posture, or AI-security. They closed a Series B in the last six months and are scaling go-to-market into mid-market and enterprise accounts. Signals I want: Series B announcements, CISO hires, partnerships with hyperscalers, SOC2/ISO/FedRAMP milestones.",
    pitch:
      "We sell a customer-trust automation platform that turns SOC2/ISO27001 evidence collection into a live API for security buyers — so post-Series-B cybersec startups can answer security questionnaires in minutes instead of weeks. Buyer is the CISO who just got pulled into 40 vendor reviews because their first big enterprise logo just signed.",
  },
  {
    label: "Healthtech post-FDA founders",
    description:
      "Founders and Chief Medical Officers at digital-health and medical-device startups that just received FDA 510(k) clearance, De Novo authorization, or EUA in the last 60 days. US-based, Series A or B, 20-150 employees. Categories: AI-driven diagnostics, remote patient monitoring, surgical software, mental health platforms. Signals I care about: FDA clearances, hospital pilot announcements, payor partnership launches.",
    pitch:
      "We provide a clinical-evidence-to-payor platform — a single workflow that turns FDA-cleared device data into the actuarial evidence packages payors actually pay against. Our wedge is the post-clearance moment: founder has the green light to commercialize, but every payor still wants 6 months of utilization data before reimbursement. We compress that loop to 30 days.",
  },
  {
    label: "Robotics & automation CTOs",
    description:
      "CTOs and VPs of Engineering at industrial robotics, warehouse automation, and physical-AI startups (Series A through C, 30-200 employees). Primarily US and Germany. Companies shipping robotic arms, autonomous mobile robots, picking systems, or humanoid platforms into manufacturing or logistics. Signals: funding rounds, factory deployments, OEM partnerships, senior controls or perception hires.",
    pitch:
      "We sell a fleet-orchestration layer for heterogeneous robot fleets — so a CTO running 200 mixed-vendor AMRs and arms across three sites can run them as one swarm instead of three siloed islands. Buyer is the CTO who just signed their second OEM deal and is about to find out how badly the vendor SDKs don't talk to each other.",
  },
  {
    label: "Vertical-SaaS post-acquisition",
    description:
      "Founders and CEOs of vertical-SaaS companies (legal-tech, construction-tech, restaurant-tech, real-estate-tech) that just announced an acquisition — either acquired a smaller competitor or were rolled up by a PE platform — in the last 90 days. US-based, $5M-$50M ARR. Signals: M&A announcements, post-acquisition exec hires, product-line consolidations.",
    pitch:
      "We provide a post-merger product-integration platform that gives vertical-SaaS founders 90 days of unified billing, login, and analytics across both companies — instead of the typical 18-month engineering swamp of stitching two stacks together. Buyer is the CEO who just signed the deal and now has to explain to their board why customer churn is spiking on both sides.",
  },
  {
    label: "🧪 Honesty test (no signals)",
    description:
      "Founders of underwater basket-weaving SaaS companies that just raised a Series Q led by Andreessen Horowitz, headquartered on the Antarctic Peninsula, with at least 12 employees who all hold PhDs in competitive ice fishing. Recent announcements only — must be from the last seven days.",
    pitch:
      "We sell artisanal sub-surface kelp braiding ergonomics consulting to teams scaling past their first 10,000 woven baskets. Buyer is the founder who just realized their reed supply chain doesn't scale below -40°C.",
  },
];
