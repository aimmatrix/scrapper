"use client";

// PHASE 4: replace this entire component with the real ICP/Pitch/Results UI
// (components/ICPInput, PitchInput, ResultsTable, etc.). Until then it exists
// so the deployed app has something runnable that POSTs to /api/research.

import { useState } from "react";
import type { ResearchResult } from "@/lib/types";

const SAMPLE_ICP =
  "B2B fintech CTOs at Series A companies who raised in the last 90 days";
const SAMPLE_PITCH =
  "We help fintech engineering teams ship reliability + compliance work in half the time — used by 40+ Series A teams shipping to regulated US/EU markets.";

type ApiError = { error: string; issues?: Array<{ path: string; message: string }> };

export default function SmokeTest() {
  const [icp, setIcp] = useState(SAMPLE_ICP);
  const [pitch, setPitch] = useState(SAMPLE_PITCH);
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState<string>("");
  const [error, setError] = useState<string>("");

  async function run() {
    setLoading(true);
    setError("");
    setOutput("");
    try {
      const resp = await fetch("/api/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "icp",
          icp: { description: icp },
          pitch,
        }),
      });
      const text = await resp.text();
      if (!resp.ok) {
        let parsed: ApiError | null = null;
        try {
          parsed = JSON.parse(text) as ApiError;
        } catch {
          // fall through
        }
        setError(parsed?.error ?? `HTTP ${resp.status}`);
        setOutput(text);
        return;
      }
      const data = JSON.parse(text) as ResearchResult[];
      setOutput(JSON.stringify(data, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-4">
      <div className="space-y-2">
        <label
          htmlFor="icp"
          className="block text-sm font-medium text-neutral-700"
        >
          ICP
        </label>
        <textarea
          id="icp"
          value={icp}
          onChange={(e) => setIcp(e.target.value)}
          rows={2}
          className="w-full rounded border border-neutral-300 bg-white p-2 text-sm text-neutral-900 focus:border-neutral-500 focus:outline-none"
        />
      </div>

      <div className="space-y-2">
        <label
          htmlFor="pitch"
          className="block text-sm font-medium text-neutral-700"
        >
          Pitch
        </label>
        <textarea
          id="pitch"
          value={pitch}
          onChange={(e) => setPitch(e.target.value)}
          rows={3}
          className="w-full rounded border border-neutral-300 bg-white p-2 text-sm text-neutral-900 focus:border-neutral-500 focus:outline-none"
        />
      </div>

      <button
        type="button"
        onClick={run}
        disabled={loading}
        className="rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Running…" : "Run sample"}
      </button>

      {error && (
        <p className="text-sm text-red-600">Error: {error}</p>
      )}

      {output && (
        <pre className="max-h-[60vh] overflow-auto rounded border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-800">
          {output}
        </pre>
      )}
    </section>
  );
}
