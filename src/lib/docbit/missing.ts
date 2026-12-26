import type { Cell, Column, DataRow, MissingDetection } from "./types.ts";

/**
 * Shared missing-value detection. One definition powers cleaning fills,
 * filter blank checks, statistics and the quality engine, so "missing" means
 * the same thing everywhere in the app.
 *
 * Built-in standard markers cover the common spreadsheet placeholders. Zero,
 * false and ordinary hyphens are deliberately NOT treated as missing — they
 * are legitimate values (spec rule); users can add their own markers instead.
 */
const STANDARD_MARKERS = ["NULL", "null", "Null", "N/A", "n/a", "NA", "na", "None", "none", "NONE", "#N/A", "#NULL!"];

export const STANDARD_MISSING_MARKERS = STANDARD_MARKERS;

export function defaultMissingDetection(): MissingDetection {
  return { useStandardMarkers: true, customMarkers: [] };
}

function markerSet(detection: MissingDetection | undefined): Set<string> {
  const set = new Set<string>();
  if (!detection || detection.useStandardMarkers) for (const marker of STANDARD_MARKERS) set.add(marker);
  for (const marker of detection?.customMarkers ?? []) {
    const trimmed = marker.trim();
    if (trimmed) set.add(trimmed);
  }
  return set;
}

/**
 * True when a raw cell is missing: an empty/whitespace-only cell, or an exact
 * (case-sensitive) match of a configured marker after trimming. Comparison is
 * case-sensitive so that a marker like "NA" cannot swallow the word "na..." in
 * real text; the standard list already contains common case variants.
 */
export function isMissingCell(cell: Cell, detection?: MissingDetection): boolean {
  if (cell === null || cell === undefined) return true;
  if (typeof cell !== "string") return false;
  const trimmed = cell.trim();
  if (trimmed === "") return true;
  return markerSet(detection).has(trimmed);
}

/** Text form of a cell for marker comparison and previews. */
export function missingReason(cell: Cell, detection?: MissingDetection): "blank" | "whitespace" | "marker" | null {
  if (cell === null || cell === undefined) return "blank";
  if (typeof cell !== "string") return null;
  if (cell.trim() === "") return cell === "" ? "blank" : "whitespace";
  if (markerSet(detection).has(cell.trim())) return "marker";
  return null;
}

export function countMissing(values: readonly Cell[], detection?: MissingDetection): number {
  let count = 0;
  for (const value of values) if (isMissingCell(value, detection)) count += 1;
  return count;
}

/** Per-column missing counts for the given rows (calculated columns excluded by the caller). */
export function missingValueCounts(rows: readonly DataRow[], columns: readonly Column[], detection?: MissingDetection): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const column of columns) {
    let count = 0;
    for (const row of rows) if (isMissingCell(row.cells[column.id] ?? null, detection)) count += 1;
    counts[column.id] = count;
  }
  return counts;
}

/** Number of rows that have at least one missing value among the given columns. */
export function rowsWithMissingCount(rows: readonly DataRow[], columns: readonly Column[], detection?: MissingDetection): number {
  let count = 0;
  for (const row of rows) {
    for (const column of columns) {
      if (isMissingCell(row.cells[column.id] ?? null, detection)) {
        count += 1;
        break;
      }
    }
  }
  return count;
}
