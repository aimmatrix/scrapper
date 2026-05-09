/**
 * LLM adapter — single seam between business logic and any LLM provider.
 *
 * Phase 1 ships three implementations:
 *   - MockLLMAdapter: deterministic templated text, used for tests + dev.
 *   - BedrockLLMAdapter: AWS Bedrock (Claude on Bedrock).
 *   - AnthropicLLMAdapter: Anthropic API direct.
 *
 * Pick at runtime via `LLM_PROVIDER` env var (bedrock | anthropic | mock).
 *
 * Phase 2 (lead-finder, researcher) and Phase 3 (drafter) consume this via
 * `getLLMAdapter()`.
 */

import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import Anthropic from "@anthropic-ai/sdk";

export type LLMCompleteOptions = {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;
  stopSequences?: string[];
};

export interface LLMAdapter {
  complete(opts: LLMCompleteOptions): Promise<string>;
}

// ---------------------------------------------------------------------------
// MockLLMAdapter
// ---------------------------------------------------------------------------

/**
 * Deterministic templated text useful for tests and Phase 4 UI dev.
 *
 * Recognized command tokens in the user prompt:
 *   - "EXTRACT_ICP"    -> JSON with industry/role/companyStage/signalHint guesses.
 *   - "EXTRACT_LEAD"   -> JSON with company/person/role/signal_summary/signal_url.
 *   - "DRAFT_EMAIL"    -> ~60-word fake opener mentioning input keywords.
 *   - "THREE_VARIANTS" -> JSON {direct,story,question} with <cite> spans.
 *
 * Anything else returns a generic 3-line filler that still references the
 * first 32 chars of the user prompt so callers can assert on it.
 */
export class MockLLMAdapter implements LLMAdapter {
  async complete(opts: LLMCompleteOptions): Promise<string> {
    const u = opts.user;

    if (u.includes("EXTRACT_ICP")) {
      return JSON.stringify(
        {
          industry: "fintech",
          role: "CTO",
          companyStage: "Series A",
          signalHint: "raised funding",
        },
        null,
        2,
      );
    }

    if (u.includes("EXTRACT_LEAD")) {
      return JSON.stringify(
        {
          company: "Vault Finance",
          companyDomain: "vaultfinance.example.com",
          person: "Jane Park",
          role: "CTO",
          signal_type: "funding",
          signal_summary:
            "Vault Finance closed a $20M Series A led by Sequoia.",
          signal_url:
            "https://example.com/news/vault-finance-series-a",
          signal_title: "Vault Finance closes $20M Series A",
          signal_date: daysAgoISO(new Date(), 5),
        },
        null,
        2,
      );
    }

    if (u.includes("THREE_VARIANTS")) {
      // Try to surface a real entity from the <signal> block so cite spans
      // overlap signal data (keeps the hallucination guard happy in tests).
      const titleMatch = u.match(/<title>([^<]*)<\/title>/);
      const signalTitle =
        (titleMatch && titleMatch[1].trim()) || "Series A funding";
      const direct = [
        `Saw your <cite>${signalTitle}</cite> land last week.`,
        "",
        "Post-raise weeks are when compliance debt suddenly owns your eng calendar.",
        "We cut SOC2 scope by 60% in two weeks for fintechs at your stage.",
        "Open to a 1-pager?",
      ].join("\n");
      const story = [
        `A peer CTO told me their <cite>${signalTitle}</cite> week was 70% recruiting, 30% compliance fire-drills.`,
        "",
        "That ratio flips fast once new hires hit week 1.",
        "We turn the SOC2 binder into one afternoon.",
        "Worth a look?",
      ].join("\n");
      const question = [
        `What did <cite>${signalTitle}</cite> just add to your eng roadmap that wasn't there 30 days ago?`,
        "",
        "Most teams underestimate the compliance tax on every new hire.",
        "We collapse that to a one-day onboarding step.",
        "Want the 1-pager?",
      ].join("\n");
      return JSON.stringify({
        direct: { body: direct },
        story: { body: story },
        question: { body: question },
      });
    }

    if (u.includes("DRAFT_EMAIL")) {
      const tag = u.slice(0, 60).replace(/\s+/g, " ").trim();
      return [
        "Hi there —",
        "",
        `Saw your recent funding announcement and the expansion plans (${tag}).`,
        "We help fintech CTOs at Series A turn that exact moment into pipeline within 30 days.",
        "Worth a 15-minute look next week?",
      ].join("\n");
    }

    // Generic fallback — still deterministic.
    const tag = u.slice(0, 32).replace(/\s+/g, " ").trim();
    return [
      `[mock-llm] system_chars=${opts.system.length} user_preview="${tag}"`,
      "Hi there — saw the recent update at your company and one detail jumped out.",
      "We help teams in your space turn that exact moment into pipeline. Worth a 15-min look?",
    ].join("\n");
  }
}

function daysAgoISO(today: Date, days: number): string {
  const d = new Date(today);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// BedrockLLMAdapter
// ---------------------------------------------------------------------------

type BedrockClaudeResponse = {
  content?: Array<{ type: string; text?: string }>;
};

export class BedrockLLMAdapter implements LLMAdapter {
  private client: BedrockRuntimeClient;
  private modelId: string;

  constructor(opts?: { region?: string; modelId?: string }) {
    const region = opts?.region ?? process.env.BEDROCK_REGION ?? "us-east-1";
    this.modelId =
      opts?.modelId ??
      process.env.BEDROCK_MODEL_ID ??
      "anthropic.claude-3-5-sonnet-20241022-v2:0";
    this.client = new BedrockRuntimeClient({ region });
  }

  async complete(opts: LLMCompleteOptions): Promise<string> {
    const body: Record<string, unknown> = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: opts.maxTokens ?? 512,
      temperature: opts.temperature ?? 0.4,
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
    };
    if (opts.stopSequences && opts.stopSequences.length > 0) {
      body.stop_sequences = opts.stopSequences;
    }

    const command = new InvokeModelCommand({
      modelId: this.modelId,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify(body),
    });

    const response = await this.client.send(command);
    const decoded = new TextDecoder().decode(response.body);
    const parsed = JSON.parse(decoded) as BedrockClaudeResponse;
    const text = parsed.content
      ?.filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text as string)
      .join("")
      .trim();

    if (!text) {
      throw new Error("BedrockLLMAdapter: empty response");
    }
    return text;
  }
}

// ---------------------------------------------------------------------------
// AnthropicLLMAdapter
// ---------------------------------------------------------------------------

export class AnthropicLLMAdapter implements LLMAdapter {
  private client: Anthropic;
  private model: string;

  constructor(opts?: { apiKey?: string; model?: string }) {
    const apiKey = opts?.apiKey ?? process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error(
        "AnthropicLLMAdapter: ANTHROPIC_API_KEY is required (or pass apiKey)",
      );
    }
    this.client = new Anthropic({ apiKey });
    this.model = opts?.model ?? "claude-sonnet-4-5";
  }

  async complete(opts: LLMCompleteOptions): Promise<string> {
    const message = await this.client.messages.create({
      model: this.model,
      max_tokens: opts.maxTokens ?? 512,
      temperature: opts.temperature ?? 0.4,
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
      ...(opts.stopSequences && opts.stopSequences.length > 0
        ? { stop_sequences: opts.stopSequences }
        : {}),
    });

    const text = message.content
      .filter((block) => block.type === "text")
      .map((block) => (block as { type: "text"; text: string }).text)
      .join("")
      .trim();

    if (!text) {
      throw new Error("AnthropicLLMAdapter: empty response");
    }
    return text;
  }
}

// ---------------------------------------------------------------------------
// OpenAILLMAdapter
// ---------------------------------------------------------------------------

type OpenAIChatResponse = {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
};

export class OpenAILLMAdapter implements LLMAdapter {
  private apiKey: string;
  private model: string;
  private baseUrl: string;

  constructor(opts?: { apiKey?: string; model?: string; baseUrl?: string }) {
    const apiKey = opts?.apiKey ?? process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error(
        "OpenAILLMAdapter: OPENAI_API_KEY is required (or pass apiKey)",
      );
    }
    this.apiKey = apiKey;
    this.model = opts?.model ?? process.env.OPENAI_MODEL ?? "gpt-4o-mini";
    this.baseUrl =
      opts?.baseUrl ?? process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
  }

  async complete(opts: LLMCompleteOptions): Promise<string> {
    const body: Record<string, unknown> = {
      model: this.model,
      max_tokens: opts.maxTokens ?? 512,
      temperature: opts.temperature ?? 0.4,
      messages: [
        { role: "system", content: opts.system },
        { role: "user", content: opts.user },
      ],
    };
    if (opts.stopSequences && opts.stopSequences.length > 0) {
      body.stop = opts.stopSequences;
    }

    const res = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `OpenAILLMAdapter: HTTP ${res.status} ${res.statusText} — ${errText.slice(0, 200)}`,
      );
    }

    const parsed = (await res.json()) as OpenAIChatResponse;
    if (parsed.error?.message) {
      throw new Error(`OpenAILLMAdapter: ${parsed.error.message}`);
    }
    const text = parsed.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error("OpenAILLMAdapter: empty response");
    }
    return text;
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/**
 * Picks the LLM adapter based on `process.env.LLM_PROVIDER`.
 * Defaults to mock so a dev with no keys can still boot the app.
 */
export function getLLMAdapter(): LLMAdapter {
  const provider = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();
  switch (provider) {
    case "bedrock":
      return new BedrockLLMAdapter();
    case "anthropic":
      return new AnthropicLLMAdapter();
    case "openai":
      return new OpenAILLMAdapter();
    case "mock":
      return new MockLLMAdapter();
    default:
      throw new Error(
        `Unknown LLM_PROVIDER=${provider}. Expected: bedrock | anthropic | openai | mock`,
      );
  }
}
