/**
 * Search adapter — single seam between the research agent and any web-search provider.
 *
 * Phase 1 ships:
 *   - MockSearchAdapter: deterministic fixtures (5 fake results per query).
 *   - TavilySearchAdapter: Tavily REST API.
 *
 * Pick at runtime via `SEARCH_PROVIDER` env var (tavily | mock).
 *
 * Phase 2 (lead-finder) consumes this via `getSearchAdapter()`.
 */

export type SearchOptions = {
  query: string;
  /** Maximum age in days. Older results are filtered out. */
  maxAge?: number;
  maxResults?: number;
};

export type SearchResult = {
  title: string;
  url: string;
  snippet: string;
  /** ISO date string when known. */
  publishedDate?: string;
  /** Provider's raw relevance score, when available (Tavily returns one). */
  rawScore?: number;
};

export interface SearchAdapter {
  search(opts: SearchOptions): Promise<SearchResult[]>;
}

// ---------------------------------------------------------------------------
// MockSearchAdapter
// ---------------------------------------------------------------------------

/**
 * Deterministic fixtures so the UI / orchestrator can run with no API keys.
 * The seed is the query string — same query always returns the same set.
 *
 * Designed to look like a Series A funding scan so Phase 2/4 demos ring true.
 */
export class MockSearchAdapter implements SearchAdapter {
  async search(opts: SearchOptions): Promise<SearchResult[]> {
    const max = opts.maxResults ?? 5;
    const today = new Date();
    const slug = slugify(opts.query);
    const cap = capitalize(opts.query);
    const results: SearchResult[] = [
      {
        title: `Vault Finance closes $20M Series A to expand into EU — ${cap}`,
        url: `https://example.com/news/${slug}-vault-finance-series-a`,
        snippet: `Vault Finance announced a $20M Series A led by Sequoia, with plans to grow the engineering team and launch in three new EU markets.`,
        publishedDate: daysAgoISO(today, 5),
        rawScore: 0.94,
      },
      {
        title: `Blok Pay raises $15M Series A to scale fintech infra — TechCrunch`,
        url: `https://example.com/news/${slug}-blok-pay-series-a`,
        snippet: `Blok Pay, a B2B payments startup, closed a $15M Series A round. CTO Mira Singh said the team is doubling down on platform reliability.`,
        publishedDate: daysAgoISO(today, 9),
        rawScore: 0.91,
      },
      {
        title: `Ledger Loop announces Series A and new CTO hire — Forbes`,
        url: `https://example.com/news/${slug}-ledger-loop-series-a`,
        snippet: `Ledger Loop, a fintech infra startup, raised an $18M Series A and named Aditya Rao as CTO. Rao will lead a hiring push across platform engineering.`,
        publishedDate: daysAgoISO(today, 14),
        rawScore: 0.88,
      },
      {
        title: `Quanta Cash launches new B2B treasury product, Series A in tow — VentureBeat`,
        url: `https://example.com/news/${slug}-quanta-cash-launch`,
        snippet: `Quanta Cash, fresh off a $12M Series A, launched a new treasury management product targeting fintech and SaaS companies.`,
        publishedDate: daysAgoISO(today, 22),
        rawScore: 0.83,
      },
      {
        title: `Northwind Capital raises $25M Series A — Bloomberg`,
        url: `https://example.com/news/${slug}-northwind-capital-series-a`,
        snippet: `Northwind Capital closed a $25M Series A. Co-founder and CTO Sam Linwood said funds will go toward expanding the data platform.`,
        publishedDate: daysAgoISO(today, 35),
        rawScore: 0.79,
      },
    ];

    return filterByAge(results, opts.maxAge).slice(0, max);
  }
}

// ---------------------------------------------------------------------------
// TavilySearchAdapter
// ---------------------------------------------------------------------------

type TavilyApiResponse = {
  results?: Array<{
    title?: string;
    url?: string;
    content?: string;
    published_date?: string;
    score?: number;
  }>;
};

const TAVILY_ENDPOINT = "https://api.tavily.com/search";

export class TavilySearchAdapter implements SearchAdapter {
  private apiKey: string;

  constructor(opts?: { apiKey?: string }) {
    const apiKey = opts?.apiKey ?? process.env.TAVILY_API_KEY;
    if (!apiKey) {
      throw new Error(
        "TavilySearchAdapter: TAVILY_API_KEY is required (or pass apiKey)",
      );
    }
    this.apiKey = apiKey;
  }

  async search(opts: SearchOptions): Promise<SearchResult[]> {
    const body: Record<string, unknown> = {
      api_key: this.apiKey,
      query: opts.query,
      search_depth: "advanced",
      max_results: opts.maxResults ?? 8,
      include_answer: false,
      include_raw_content: false,
    };
    // Tavily exposes a `days` parameter for recency. We still client-side
    // filter by `maxAge` afterward in case the param is ignored or fuzzy.
    if (opts.maxAge && opts.maxAge > 0) {
      body.days = opts.maxAge;
    }

    const response = await fetch(TAVILY_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(
        `TavilySearchAdapter: HTTP ${response.status}: ${text.slice(0, 200)}`,
      );
    }

    const data = (await response.json()) as TavilyApiResponse;
    const results: SearchResult[] = (data.results ?? []).map((r) => ({
      title: r.title ?? "",
      url: r.url ?? "",
      snippet: r.content ?? "",
      publishedDate: r.published_date,
      rawScore: typeof r.score === "number" ? r.score : undefined,
    }));

    return filterByAge(results, opts.maxAge);
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/**
 * Picks the search adapter based on `process.env.SEARCH_PROVIDER`.
 * Defaults to mock.
 */
export function getSearchAdapter(): SearchAdapter {
  const provider = (process.env.SEARCH_PROVIDER ?? "mock").toLowerCase();
  switch (provider) {
    case "tavily":
      return new TavilySearchAdapter();
    case "mock":
      return new MockSearchAdapter();
    default:
      throw new Error(
        `Unknown SEARCH_PROVIDER=${provider}. Expected: tavily | mock`,
      );
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function filterByAge(
  results: SearchResult[],
  maxAgeDays: number | undefined,
): SearchResult[] {
  if (!maxAgeDays || maxAgeDays <= 0) return results;
  const cutoff = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
  return results.filter((r) => {
    if (!r.publishedDate) return true; // keep when unknown
    const ts = Date.parse(r.publishedDate);
    if (Number.isNaN(ts)) return true;
    return ts >= cutoff;
  });
}

function daysAgoISO(today: Date, days: number): string {
  const d = new Date(today);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}
