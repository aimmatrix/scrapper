/**
 * Minimal CSV utilities for Scrapper.
 *
 * - parseProspectCSV: tolerant parser. Expects header row, falls back to
 *   positional fields if no recognized headers. Returns Lead[] for paste mode.
 * - exportResultsCSV: 16-column export, grouped by purpose:
 *
 *     Identity   lead_id, name, role, company, company_domain
 *     Signal     signal_type, signal_title, signal_summary, signal_date
 *     Source     source_url, source_title
 *     Quality    confidence
 *     Drafts     email_direct, email_story, email_question
 *     Receipts   cited_claims (JSON array of {text, source_url, source_title})
 *
 * The legacy `email_body` column was removed — `email_direct` carries the
 * primary opener (variants[0] === email by contract). Cited claims are
 * deduplicated across variants so the receipts column captures every
 * fact the agent backed up with a source.
 *
 * Manual parsing — no library. Handles quoted fields and "" escaping.
 */

import type { Citation, EmailDraft, ResearchResult } from "@/lib/types";
import type { Lead } from "@/lib/types";

// ---------------------------------------------------------------------------
// parseProspectCSV
// ---------------------------------------------------------------------------

/**
 * Parses a pasted CSV (or newline-delimited list) into Lead objects.
 *
 * Recognized headers (case-insensitive, any subset, any order):
 *   name, role, company, linkedin_url, company_domain
 *
 * If no recognized headers are present, treats every line as a "company"-only
 * lead so paste mode is forgiving. Empty lines are skipped.
 */
export function parseProspectCSV(text: string): Lead[] {
  if (!text || typeof text !== "string") return [];
  const rows = splitCSVRows(text)
    .map((cells) => cells.map((c) => c.trim()))
    .filter((cells) => cells.some((c) => c.length > 0));
  if (rows.length === 0) return [];

  const headerRow = rows[0];
  const headers = headerRow.map((h) => h.toLowerCase());
  const known = ["name", "role", "company", "linkedin_url", "company_domain"];
  const hasHeader = headers.some((h) => known.includes(h));

  const dataRows = hasHeader ? rows.slice(1) : rows;

  const idx = (key: string): number =>
    hasHeader ? headers.indexOf(key) : -1;
  const nameIdx = idx("name");
  const roleIdx = idx("role");
  const companyIdx = idx("company");
  const linkedinIdx = idx("linkedin_url");
  const domainIdx = idx("company_domain");

  const out: Lead[] = [];
  let i = 0;
  for (const cells of dataRows) {
    i += 1;
    const get = (col: number): string | undefined =>
      col >= 0 && col < cells.length && cells[col].length > 0
        ? cells[col]
        : undefined;

    let company: string | undefined;
    let name: string | undefined;
    let role: string | undefined;
    let companyDomain: string | undefined;
    let linkedin: string | undefined;

    if (hasHeader) {
      company = get(companyIdx);
      name = get(nameIdx);
      role = get(roleIdx);
      companyDomain = get(domainIdx);
      linkedin = get(linkedinIdx);
    } else {
      // Positional fallback — try (name, company) two-column or single-column.
      if (cells.length >= 2) {
        name = cells[0] || undefined;
        company = cells[1] || undefined;
      } else {
        company = cells[0] || undefined;
      }
    }

    // Lead.company is required — skip rows that have nothing usable.
    if (!company) continue;

    out.push({
      id: `lead-${i}-${slugify(company)}`,
      name,
      role,
      company,
      companyDomain,
      raw: linkedin ? `${cells.join(",")} | linkedin=${linkedin}` : cells.join(","),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// exportResultsCSV
// ---------------------------------------------------------------------------

/**
 * Exports research results as a 16-column CSV string. One row per lead.
 *
 * Columns are grouped so a sales-ops user can read them top-to-bottom:
 *   Identity   lead_id, name, role, company, company_domain
 *   Signal     signal_type, signal_title, signal_summary, signal_date
 *   Source     source_url, source_title
 *   Quality    confidence
 *   Drafts     email_direct, email_story, email_question
 *   Receipts   cited_claims (JSON: [{text, source_url, source_title, published_at}])
 *
 * Variant bodies fall back to the primary draft when a specific angle is
 * missing — keeps every cell useful even on partial generations. Cited
 * claims are deduplicated across all variants by their `text` so the
 * receipts column captures every distinct fact the agent backed up.
 */
export function exportResultsCSV(results: ResearchResult[]): string {
  const header = [
    // Identity
    "lead_id",
    "name",
    "role",
    "company",
    "company_domain",
    // Signal
    "signal_type",
    "signal_title",
    "signal_summary",
    "signal_date",
    // Source
    "source_url",
    "source_title",
    // Quality
    "confidence",
    // Drafts
    "email_direct",
    "email_story",
    "email_question",
    // Receipts
    "cited_claims",
  ];
  const lines: string[] = [header.map(csvEscape).join(",")];

  for (const r of results) {
    const primary = r.email;
    const variants = r.variants;
    const bodyFor = (kind: "direct" | "story" | "question"): string => {
      const match = variants?.find((v) => v.variant === kind);
      if (match) return match.body;
      // No matching variant — fall back to the primary draft so the cell is
      // never empty when at least one draft exists.
      return primary?.body ?? "";
    };

    const row = [
      // Identity
      r.lead.id,
      r.lead.name ?? "",
      r.lead.role ?? "",
      r.lead.company,
      r.lead.companyDomain ?? "",
      // Signal
      r.signal?.type ?? "",
      r.signal?.title ?? "",
      r.signal?.summary ?? "",
      r.signal?.publishedAt ?? "",
      // Source
      r.signal?.sourceUrl ?? "",
      r.signal?.sourceTitle ?? "",
      // Quality
      primary?.confidence ?? "",
      // Drafts
      bodyFor("direct"),
      bodyFor("story"),
      bodyFor("question"),
      // Receipts
      serializeClaims(variants ?? (primary ? [primary] : [])),
    ];
    lines.push(row.map(csvEscape).join(","));
  }
  return lines.join("\n");
}

/**
 * Collects every distinct citation across the given drafts, deduplicating by
 * `text`, and serializes to a compact JSON string suitable for a CSV cell.
 * Returns an empty string when there are no claims at all.
 */
function serializeClaims(drafts: EmailDraft[]): string {
  const seen = new Set<string>();
  const out: Array<Pick<Citation, "text" | "sourceUrl" | "sourceTitle"> & {
    publishedAt?: string;
  }> = [];
  for (const d of drafts) {
    if (!d.claims) continue;
    for (const c of d.claims) {
      const key = c.text.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        text: c.text,
        sourceUrl: c.sourceUrl,
        sourceTitle: c.sourceTitle,
        ...(c.publishedAt ? { publishedAt: c.publishedAt } : {}),
      });
    }
  }
  return out.length === 0 ? "" : JSON.stringify(out);
}

// ---------------------------------------------------------------------------
// CSV helpers
// ---------------------------------------------------------------------------

/**
 * Splits CSV text into rows of cells. Handles:
 *   - quoted fields with embedded commas
 *   - "" escape for literal quotes
 *   - \r\n and \n line endings
 */
function splitCSVRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  let i = 0;
  const n = text.length;

  while (i < n) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < n && text[i + 1] === '"') {
          // Escaped quote
          cell += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        continue;
      }
      cell += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      i += 1;
      continue;
    }
    if (ch === ",") {
      row.push(cell);
      cell = "";
      i += 1;
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
      // Skip \r\n as a unit
      if (ch === "\r" && i + 1 < n && text[i + 1] === "\n") {
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }
    cell += ch;
    i += 1;
  }
  // Flush trailing cell/row
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function csvEscape(v: string): string {
  if (v == null) return "";
  const s = String(v);
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}
