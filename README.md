# Scrapper

> ICP -> research-backed leads -> personalized cold emails. Every claim cited.

## What it does

Type a one-line ICP and Scrapper returns 10-20 companies with verified recent signals (funding, exec move, launch, hiring) plus a personalized opener per lead, every claim linked to its source. The output is a downloadable CSV ready to paste into your sequencer.

## Live Demo

https://scrapper.vercel.app  *(placeholder — replace after deploy)*

## Quick start

```bash
pnpm i && cp .env.local.example .env.local && pnpm dev
```

Open http://localhost:3000. The default config (`LLM_PROVIDER=mock`, `SEARCH_PROVIDER=mock`) boots the full pipeline with **zero API keys** — useful for UI iteration, CI, and the offline demo.

> npm/yarn work too: `npm i && npm run dev`.

## Env var reference

| Variable | When required | Notes |
|----------|---------------|-------|
| `LLM_PROVIDER` | always | `bedrock` \| `anthropic` \| `mock` (default `mock`) |
| `SEARCH_PROVIDER` | always | `tavily` \| `mock` (default `mock`) |
| `ANTHROPIC_API_KEY` | `LLM_PROVIDER=anthropic` | from console.anthropic.com |
| `BEDROCK_REGION` | `LLM_PROVIDER=bedrock` | default `us-east-1` |
| `BEDROCK_MODEL_ID` | `LLM_PROVIDER=bedrock` | default `anthropic.claude-3-5-sonnet-20241022-v2:0` |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | `LLM_PROVIDER=bedrock` | or any standard AWS credential chain |
| `TAVILY_API_KEY` | `SEARCH_PROVIDER=tavily` | from app.tavily.com |
| `RUN_EVAL` | dev only | enables the drafter eval harness |

See `.env.local.example` for the canonical, commented version.

## How it works

1. **Signal-first discovery** — instead of generic firmographic lookups, the search adapter queries for *recent triggering events* (funding rounds, exec moves, product launches, hiring spikes) inside your ICP.
2. **Personalize** — the LLM adapter writes a one-line opener referencing the strongest signal per lead.
3. **3-variant openers** — every lead ships three opener angles (direct / story / question) so reps can pick the voice that fits the channel.
4. **Cite** — every claim in the output carries the source URL it came from (returned as structured `claims[]` spans). No hallucinated "I saw you just raised…".

The orchestrator (`lib/agents/orchestrator.ts`) is the single seam between the API route and the adapters. Both LLM and Search are pluggable via the adapter pattern — swapping providers is a one-env-var change.

## Provider matrix

| Mode | LLM_PROVIDER | SEARCH_PROVIDER | Cost | Use case |
|------|--------------|-----------------|------|----------|
| Offline demo | `mock` | `mock` | $0 | UI dev, CI, judges with no internet |
| Anthropic-only | `anthropic` | `mock` | LLM only | drafting iteration |
| Full live | `anthropic` or `bedrock` | `tavily` | both | real prospecting |
| Enterprise | `bedrock` | `tavily` | both | AWS-billed orgs |

## Deploy (Vercel)

1. Push this repo to GitHub.
2. Click [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new) and import the repo.
3. Add env vars in Project Settings -> Environment Variables. At minimum set `LLM_PROVIDER` and `SEARCH_PROVIDER`; add the matching keys from the table above.
4. Deploy. Default Node runtime + Next 15 handle SSE for the `/api/research` stream out of the box.

> **Note for the route owner:** `/api/research` runs an LLM + search pipeline that can exceed Vercel's default 10s function timeout. Add `export const maxDuration = 60;` at the top of `app/api/research/route.ts` before deploying to production.

## Scripts

| Command | What it does |
|---------|--------------|
| `pnpm dev` | Start Next.js dev server |
| `pnpm build` | Production build |
| `pnpm start` | Run production build |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Adapter unit tests |
| `pnpm eval:drafter` | Run the email-drafter eval harness |

## License

MIT
