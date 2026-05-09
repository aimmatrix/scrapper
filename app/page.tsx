"use client";

import { useEffect, useMemo, useState } from "react";
import ICPInput from "@/components/ICPInput";
import PitchInput from "@/components/PitchInput";
import RunButton from "@/components/RunButton";
import StreamingProgress from "@/components/StreamingProgress";
import Hero from "@/components/Hero";
import ErrorBoundary from "@/components/ErrorBoundary";
// @ts-ignore - built in parallel; keep the agreed import path stable.
import ResultsTable from "@/components/ResultsTable";
// @ts-ignore - built in parallel by another agent; TODO remove once ResearcherCam lands.
import ResearcherCam from "@/components/ResearcherCam";
import { exportResultsCSV } from "@/lib/csv";
import { SAMPLE_ICPS } from "@/lib/demo/sample-icps";
import { useResearchStream } from "@/lib/streaming";
import type { ResearchResult } from "@/lib/types";

type SampleICP = {
  label: string;
  description: string;
  pitch: string;
};

const FALLBACK_SAMPLE_ICPS: SampleICP[] = [
  {
    label: "Fintech CTOs",
    description:
      "B2B fintech CTOs at Series A companies who raised in the last 90 days and are hiring infrastructure engineers.",
    pitch:
      "We help fintech CTOs ship compliant infrastructure 10x faster with an SDK that reduces SOC2 and PCI scope.",
  },
  {
    label: "Climate SaaS founders",
    description:
      "Founders at climate SaaS startups that recently launched in Europe or announced new regulatory partnerships.",
    pitch:
      "We provide embedded compliance workflows for climate SaaS teams entering regulated markets without adding months of engineering work.",
  },
];

export default function HomePage() {
  const [icpText, setIcpText] = useState("");
  const [pitch, setPitch] = useState("");
  const [selectedSample, setSelectedSample] = useState("");
  const [results, setResults] = useState<ResearchResult[]>([]);

  const stream = useResearchStream();
  const {
    results: streamedResults,
    progress,
    isRunning,
    isDone,
    error,
    start,
  } = stream;

  // TODO: remove `as any` fallback once the backend agent adds agentEvents to the hook type.
  const agentEvents: unknown[] = (stream as any).agentEvents ?? [];

  const leadIdToCompany = useMemo<Record<string, string>>(
    () => Object.fromEntries(results.map((r) => [r.lead.id, r.lead.company])),
    [results],
  );

  const sampleIcps = useMemo<SampleICP[]>(
    () => (SAMPLE_ICPS.length > 0 ? SAMPLE_ICPS : FALLBACK_SAMPLE_ICPS),
    [],
  );

  const state = error
    ? "error"
    : isRunning
      ? "running"
      : isDone
        ? "done"
        : "idle";

  const canRun =
    state !== "running" && icpText.trim().length > 0 && pitch.trim().length > 0;

  useEffect(() => {
    setResults((prev) => mergeStreamResults(prev, streamedResults));
  }, [streamedResults]);

  function handleSampleChange(value: string) {
    setSelectedSample(value);
    const sample = sampleIcps.find((item) => item.label === value);
    if (!sample) return;
    setIcpText(sample.description);
    setPitch(sample.pitch);
  }

  async function handleRun() {
    if (!canRun) return;
    setResults([]);
    await start({
      mode: "icp",
      icp: { description: icpText.trim() },
      pitch: pitch.trim(),
    });
  }

  function handleUpdate(id: string, patch: Partial<ResearchResult>) {
    setResults((prev) =>
      prev.map((result) =>
        result.lead.id === id ? { ...result, ...patch } : result,
      ),
    );
  }

  function handleExportCSV() {
    if (results.length === 0) return;

    const csv = exportResultsCSV(results);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    // ISO timestamp -> "20260509-1630" so multiple exports same day don't collide
    const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 13);
    link.download = `scrapper-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="min-h-screen bg-paper bg-brand-mesh text-ink">
      <div className="mx-auto flex w-full max-w-[88rem] flex-col gap-10 px-6 py-10 sm:px-8 lg:px-12 lg:py-14">
        <Hero />

        <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-10">
          <section className="rounded-2xl border border-rule bg-surface p-6 sm:p-7">
            <div className="mb-6 border-b border-rule pb-5">
              <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
                Brief
              </h2>
              <p className="mt-1.5 text-sm leading-6 text-ink-mute">
                Describe who you want to reach. We&apos;ll cite the signal and
                draft the opener.
              </p>
            </div>

            <div className="space-y-6">
              <ICPInput
                value={icpText}
                onChange={setIcpText}
                disabled={isRunning}
              />

              <div className="space-y-2">
                <label
                  htmlFor="sample-icp"
                  className="block text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft"
                >
                  Or pick a sample
                </label>
                <select
                  id="sample-icp"
                  value={selectedSample}
                  onChange={(event) => handleSampleChange(event.target.value)}
                  disabled={isRunning}
                  className="w-full rounded-lg border border-rule bg-surface px-3.5 py-2.5 text-sm text-ink transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-200/60 disabled:cursor-not-allowed disabled:bg-paper disabled:text-ink-mute"
                >
                  <option value="">Choose a demo ICP…</option>
                  {sampleIcps.map((sample) => (
                    <option key={sample.label} value={sample.label}>
                      {sample.label}
                    </option>
                  ))}
                </select>
              </div>

              <PitchInput
                value={pitch}
                onChange={setPitch}
                disabled={isRunning}
              />

              <div className="flex flex-col gap-3 border-t border-rule pt-5 sm:flex-row sm:items-center">
                <RunButton
                  onClick={handleRun}
                  disabled={!canRun}
                  isRunning={isRunning}
                  isDone={isDone}
                />
                <button
                  type="button"
                  onClick={handleExportCSV}
                  disabled={results.length === 0}
                  className="inline-flex w-full items-center justify-center rounded-lg border border-rule bg-surface px-5 py-2.5 text-sm font-semibold text-ink-soft transition-colors hover:bg-paper focus:outline-none focus:ring-2 focus:ring-brand-200/60 disabled:cursor-not-allowed disabled:border-rule disabled:bg-paper disabled:text-ink-mute sm:w-auto"
                >
                  Export CSV
                </button>
              </div>
            </div>
          </section>

          <section className="space-y-5 rounded-2xl border border-rule bg-surface p-6 sm:p-7">
            <div className="flex flex-col gap-3 border-b border-rule pb-5 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
                  Leads &amp; openers
                </h2>
                <p className="mt-1.5 text-sm text-ink-mute">
                  {state === "idle"
                    ? "Run a search to stream leads as they are found."
                    : state === "running"
                      ? "Leads stream in row by row — edit the opener inline."
                      : state === "error"
                        ? "Fix the issue and run again."
                        : `${results.length} lead${results.length === 1 ? "" : "s"} ready.`}
                </p>
              </div>
              {results.length > 0 ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-rule bg-paper px-2.5 py-1 text-xs font-medium text-ink-soft">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                  {results.length} {results.length === 1 ? "lead" : "leads"}
                </span>
              ) : null}
            </div>

            {/* Agent live-timeline panel — shows reasoning steps as they happen */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">
                Watch the agent work
              </h3>
              <ResearcherCam
                events={agentEvents}
                isRunning={isRunning}
                leadIdToCompany={leadIdToCompany}
              />
            </div>

            <StreamingProgress
              message={progress}
              isRunning={isRunning}
              isDone={isDone}
              error={error}
            />

            <ErrorBoundary
              fallbackTitle="Couldn't render the results table"
              onReset={() => setResults([])}
            >
              <ResultsTable results={results} onUpdate={handleUpdate} />
            </ErrorBoundary>
          </section>
        </div>
      </div>
    </main>
  );
}

function mergeStreamResults(
  current: ResearchResult[],
  incoming: ResearchResult[],
): ResearchResult[] {
  if (incoming.length === 0) return current;

  const byId = new Map(current.map((result) => [result.lead.id, result]));
  for (const result of incoming) {
    byId.set(result.lead.id, {
      ...byId.get(result.lead.id),
      ...result,
    });
  }
  return Array.from(byId.values());
}
