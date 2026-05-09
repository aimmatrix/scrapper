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
];
