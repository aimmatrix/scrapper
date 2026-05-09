"use client";

/**
 * RowSkeleton — animated placeholder row matching the ResultsTable column
 * layout. Renders as a <tr> so it drops directly into a <tbody>.
 */

type Props = {
  columns?: number;
};

/** Relative widths per column to look natural (Status, Company, Person, Signal, Source, Email, Confidence, extra). */
const WIDTHS = ["w-16", "w-24", "w-20", "w-32", "w-28", "w-28", "w-14", "w-16"];

export default function RowSkeleton({ columns = 8 }: Props) {
  return (
    <tr className="animate-pulse">
      {Array.from({ length: columns }, (_, i) => (
        <td key={i} className="px-3 py-3">
          <div
            className={`h-4 rounded bg-neutral-200 ${WIDTHS[i] ?? "w-16"}`}
          />
        </td>
      ))}
    </tr>
  );
}
