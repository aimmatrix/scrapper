"use client";

/**
 * PasteInput — power-user mode (INPUT-04). User pastes/uploads a CSV; we
 * parse via lib/csv.ts and surface the count + a friendly cap-at-20 warning.
 */

import { useEffect, useId, useState } from "react";
import { parseProspectCSV } from "@/lib/csv";
import { MAX_LEADS } from "@/lib/agents/orchestrator";
import type { Lead } from "@/lib/types";

type Props = {
  onChange: (leads: Lead[]) => void;
  disabled?: boolean;
};

export default function PasteInput({ onChange, disabled = false }: Props) {
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<Lead[]>([]);
  const fileInputId = useId();

  useEffect(() => {
    const leads = parseProspectCSV(text);
    setParsed(leads);
    onChange(leads.slice(0, MAX_LEADS));
  }, [text, onChange]);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const content = await file.text();
    setText(content);
  }

  const overCap = parsed.length > MAX_LEADS;
  const showCount = parsed.length > 0;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <label
          htmlFor="prospects"
          className="text-sm font-semibold text-slate-800"
        >
          Prospects
        </label>
        <label
          htmlFor={fileInputId}
          className={`cursor-pointer text-xs font-medium text-blue-700 transition-colors hover:text-blue-900 ${
            disabled ? "pointer-events-none opacity-50" : ""
          }`}
        >
          Upload CSV
          <input
            id={fileInputId}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFile}
            disabled={disabled}
            className="sr-only"
          />
        </label>
      </div>
      <textarea
        id="prospects"
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={disabled}
        rows={6}
        placeholder={`Paste rows or upload a CSV. Recognized columns: name, role, company, company_domain, linkedin_url

name,role,company
Jane Park,CTO,Vault Finance
Mira Singh,CTO,Blok Pay`}
        className="w-full resize-y rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 shadow-sm transition-colors placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
      />
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-500">
          We&apos;ll find a recent signal for each company.
        </span>
        {showCount && (
          <span className={overCap ? "text-amber-700" : "text-slate-600"}>
            {parsed.length} prospect{parsed.length === 1 ? "" : "s"} loaded
            {overCap && ` — capped at ${MAX_LEADS}`}
          </span>
        )}
      </div>
    </div>
  );
}
