/**
 * Client-side SSE consumer for /api/research.
 *
 * EventSource doesn't support POST bodies, so we use fetch + ReadableStream
 * and parse SSE-style `data: {json}\n\n` frames manually.
 *
 * Public surface:
 *   - StreamEvent: discriminated union of events the orchestrator yields
 *   - useResearchStream(): React hook returning {results, progress, isRunning,
 *     error, start(req), reset()}
 *
 * The hook merges `lead_found` / `lead_update` events into a single
 * results array keyed by `lead.id`. User edits to email bodies are preserved
 * because we only patch the fields the server sends (we never overwrite
 * fields the user has touched downstream — the table component owns that
 * concern).
 */

"use client";

import { useCallback, useRef, useState } from "react";
import type {
  AgentTimelineEvent,
  ResearchRequest,
  ResearchResult,
} from "@/lib/types";

export type StreamEvent =
  | { type: "progress"; step: string; message: string }
  | { type: "lead_found"; result: ResearchResult }
  | { type: "lead_update"; id: string; patch: Partial<ResearchResult> }
  | { type: "agent_event"; event: AgentTimelineEvent }
  | { type: "done"; total: number }
  | { type: "error"; message: string };

export type UseResearchStream = {
  results: ResearchResult[];
  progress: string | null;
  isRunning: boolean;
  isDone: boolean;
  error: string | null;
  /**
   * "Researcher-cam" timeline: ordered events emitted by the discovery /
   * draft pipeline. Reset to [] on each `start()` call.
   */
  agentEvents: AgentTimelineEvent[];
  start: (req: ResearchRequest) => Promise<void>;
  reset: () => void;
};

export function useResearchStream(): UseResearchStream {
  const [results, setResults] = useState<ResearchResult[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [isDone, setIsDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agentEvents, setAgentEvents] = useState<AgentTimelineEvent[]>([]);

  // Lets callers cancel a stale run (rapid Run clicks) without leaking
  // background fetches.
  const abortRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setResults([]);
    setProgress(null);
    setError(null);
    setIsRunning(false);
    setIsDone(false);
    setAgentEvents([]);
  }, []);

  const start = useCallback(async (req: ResearchRequest) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setResults([]);
    setProgress(null);
    setError(null);
    setIsDone(false);
    setIsRunning(true);
    setAgentEvents([]);

    try {
      const response = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req),
        signal: controller.signal,
      });

      if (!response.ok) {
        // Validation errors come back as JSON, not SSE.
        let bodyText = "";
        try {
          bodyText = await response.text();
        } catch {
          // ignore
        }
        let message = `HTTP ${response.status}`;
        try {
          const parsed = JSON.parse(bodyText) as {
            error?: string;
            issues?: Array<{ path: string; message: string }>;
          };
          if (parsed.error) message = parsed.error;
          if (parsed.issues && parsed.issues.length > 0) {
            message +=
              " — " +
              parsed.issues.map((i) => `${i.path}: ${i.message}`).join("; ");
          }
        } catch {
          if (bodyText) message = bodyText.slice(0, 200);
        }
        setError(message);
        setIsRunning(false);
        return;
      }

      if (!response.body) {
        setError("Empty response stream");
        setIsRunning(false);
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      // Pump the stream. SSE frames are separated by a blank line ("\n\n").
      // Each frame may contain multiple `data:` lines (we concatenate them).
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let separator = buffer.indexOf("\n\n");
        while (separator !== -1) {
          const frame = buffer.slice(0, separator);
          buffer = buffer.slice(separator + 2);
          const data = parseFrame(frame);
          if (data) {
            handleEvent(data);
          }
          separator = buffer.indexOf("\n\n");
        }
      }
      // Flush any trailing frame.
      if (buffer.trim().length > 0) {
        const data = parseFrame(buffer);
        if (data) handleEvent(data);
      }

      setIsRunning(false);
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        // Cancelled — leave any partial state alone.
        return;
      }
      setError(err instanceof Error ? err.message : String(err));
      setIsRunning(false);
    }

    function handleEvent(event: StreamEvent) {
      switch (event.type) {
        case "progress":
          setProgress(event.message);
          break;
        case "lead_found":
          setResults((prev) => {
            // Idempotent: if the lead is already present, ignore.
            if (prev.some((r) => r.lead.id === event.result.lead.id)) {
              return prev;
            }
            return [...prev, event.result];
          });
          break;
        case "lead_update":
          // Shallow object spread — patch may carry any subset of
          // ResearchResult fields, including `email` and `variants`.
          // New fields flow through automatically; do not narrow this.
          setResults((prev) =>
            prev.map((r) =>
              r.lead.id === event.id ? { ...r, ...event.patch } : r,
            ),
          );
          break;
        case "agent_event":
          setAgentEvents((prev) => [...prev, event.event]);
          break;
        case "done":
          setIsDone(true);
          setProgress(
            event.total === 0
              ? "No results — try a different ICP."
              : `Done — ${event.total} lead${event.total === 1 ? "" : "s"}.`,
          );
          break;
        case "error":
          setError(event.message);
          break;
      }
    }
  }, []);

  return {
    results,
    progress,
    isRunning,
    isDone,
    error,
    agentEvents,
    start,
    reset,
  };
}

/**
 * Parses one SSE frame into a `StreamEvent`. Returns null on malformed input
 * so we silently skip noise (heartbeats, comments, etc.).
 */
function parseFrame(frame: string): StreamEvent | null {
  const lines = frame.split("\n");
  const dataLines: string[] = [];
  for (const line of lines) {
    // SSE comment lines start with ":" — ignore.
    if (line.startsWith(":")) continue;
    if (line.startsWith("data:")) {
      dataLines.push(line.slice(5).replace(/^\s/, ""));
    }
  }
  if (dataLines.length === 0) return null;
  const json = dataLines.join("\n");
  try {
    return JSON.parse(json) as StreamEvent;
  } catch {
    return null;
  }
}
