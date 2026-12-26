import {
  classifyCell,
  coerceToType,
  dateToCell,
  defaultFormat,
  inferColumnType,
  looksLikeIdentifier,
  numberHints,
  parseDate,
  parseLooseNumber,
} from "./format.ts";
import type { Cell, Column, ColumnType, DataRow, Dataset, FileFormat, FileMeta, SampleId } from "./types.ts";
import type { DateOrder } from "./format.ts";

export function columnLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function normalizeRaw(value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean") return value;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return dateToCell(value);
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  // Preserve meaningful leading/trailing whitespace in imported text. Blank-only
  // cells still normalize to null; trimming is an explicit cleaning operation.
  const s = String(value).replace(/^\uFEFF/, "");
  return s.trim() === "" ? null : s;
}

function headerText(cell: Cell): string {
  if (cell === null) return "";
  return String(cell).replace(/\s+/g, " ").trim().slice(0, 80);
}

/** Rejects ragged delimited matrices after the detected header row. */
export function validateMatrixRowWidths(rows: string[][]): void {
  if (rows.length < 2) return;
  const headerIndex = detectHeaderIndex(rows);
  const expectedWidth = rows[headerIndex]?.length ?? 0;
  for (let i = headerIndex; i < rows.length; i += 1) {
    if (!(rows[i] ?? []).some((cell) => cell !== null && String(cell).trim() !== "")) continue;
    const actual = rows[i]?.length ?? 0;
    if (actual !== expectedWidth) {
      throw new Error(`Row ${i + 1} contains ${actual} fields; expected ${expectedWidth}. Check the separators, quoted values, or correct the source file before importing.`);
    }
  }
}

export function detectHeaderIndex(rows: Cell[][]): number {
  const limit = Math.min(rows.length, 25);
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < limit; i += 1) {
    const row = rows[i] ?? [];
    const filled = row.filter((cell) => cell !== null && String(cell).trim() !== "");
    if (filled.length === 0) continue;
    let text = 0;
    let numeric = 0;
    for (const cell of filled) {
      const kind = classifyCell(cell);
      if (kind === "number" || kind === "date" || kind === "boolean") numeric += 1;
      else text += 1;
    }
    let score = text * 2 - numeric * 2;
    if (filled.length === 1) score -= 4;
    const next = rows[i + 1];
    if (next) {
      const nextFilled = next.filter((cell) => cell !== null && String(cell).trim() !== "").length;
      if (nextFilled >= 2) score += 3;
    }
    score -= i * 0.2;
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}

function defaultAlign(_type: ColumnType): Column["align"] {
  // New/imported data columns start left-aligned for consistent scanning.
  return "left";
}

function defaultWidth(type: ColumnType, name: string, values: Cell[]): number {
  if (type === "number") return 120;
  if (type === "date") return 140;
  if (type === "boolean") return 110;
  if (type === "url") return 220;
  const sample = values.slice(0, 24).reduce<number>((max, value) => Math.max(max, String(value ?? "").length), name.length);
  return Math.max(128, Math.min(240, sample * 8 + 36));
}

export function buildDatasetFromMatrix(
  matrix: unknown[][],
  options: {
    fileName: string;
    format: FileFormat;
    size: number;
    sheetName?: string;
    sheetNames?: string[];
    delimiter?: string;
    sampleId?: SampleId | "";
    headerIndex?: number;
    documentTitle?: string;
    dateOrder?: DateOrder;
  },
): Dataset {
  const notes: string[] = [];
  const normalized = matrix.map((row) => (Array.isArray(row) ? row.map((cell) => normalizeRaw(cell)) : []));
  while (normalized.length && normalized[normalized.length - 1].every((cell) => cell === null)) normalized.pop();
  if (normalized.length === 0) throw new Error("This file has no rows to read.");

  const headerIndex =
    options.headerIndex !== undefined ? Math.min(options.headerIndex, normalized.length - 1) : detectHeaderIndex(normalized);
  const documentTitle = options.documentTitle?.trim() || normalized.slice(0, headerIndex)
    .map((row) => row.filter((cell) => cell !== null && String(cell).trim() !== ""))
    .find((filled) => filled.length === 1)?.[0];
  const header = normalized[headerIndex] ?? [];
  // Avoid spreading a large row collection into Math.max: argument limits vary by JS engine.
  let width = Math.max(header.length, 1);
  for (let i = headerIndex + 1; i < normalized.length; i += 1) {
    if (normalized[i].length > width) width = normalized[i].length;
  }
  const rawHeaders = Array.from({ length: width }, (_, i) => headerText(header[i] ?? null));

  const seen = new Map<string, number>();
  let generated = 0;
  let renamed = false;
  const names = rawHeaders.map((raw, i) => {
    const base = raw || `Column ${columnLetter(i)}`;
    if (!raw) generated += 1;
    const key = base.toLowerCase();
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    if (n > 1) renamed = true;
    return n === 1 ? base : `${base} (${n})`;
  });
  if (generated) notes.push(generated === 1 ? "Generated a name for an empty header." : `Generated names for ${generated} empty headers.`);
  if (renamed) notes.push("Duplicate column names were renamed so each one stays distinct.");
  if (headerIndex > 0) notes.push(`Header found on row ${headerIndex + 1}. Rows above it were treated as document information and left out.`);
  if (documentTitle) notes.push(`Document title detected: “${String(documentTitle).slice(0, 120)}”.`);
  if (options.delimiter === ";") notes.push("Read this file with a semicolon separator.");
  if (options.delimiter === "\t" && options.format === "csv") notes.push("Read this file as tab-separated text.");

  const dataRows: { row: Cell[]; sourceRow: number; separator: boolean }[] = [];
  let pendingSeparator: { sourceRow: number } | null = null;
  for (let index = headerIndex + 1; index < normalized.length; index += 1) {
    const row = normalized[index] ?? [];
    const isBlank = !row.some((cell) => cell !== null && String(cell).trim() !== "");
    if (isBlank) {
      if (dataRows.length && !pendingSeparator) pendingSeparator = { sourceRow: index + 1 };
      continue;
    }
    if (pendingSeparator && dataRows.length) dataRows.push({ row: [], sourceRow: pendingSeparator.sourceRow, separator: true });
    pendingSeparator = null;
    dataRows.push({ row, sourceRow: index + 1, separator: false });
  }
  const recordRows = dataRows.filter((entry) => !entry.separator).map((entry) => entry.row);
  const identifierColumns = new Set<number>();
  const columns: Column[] = names.map((name, index) => {
    const values = recordRows.map((row) => row[index] ?? null);
    const inferred = inferColumnType(values, options.dateOrder ?? "dmy");
    // Identifier protection: uniform leading-zero values (00125, 00126, …)
    // stay Text so numeric coercion never destroys the zeros.
    const type = inferred === "number" && looksLikeIdentifier(values) ? "text" : inferred;
    if (type !== inferred) identifierColumns.add(index);
    const hints = type === "number" || type === "mixed" ? numberHints(values) : { currency: "", percent: false, decimals: 0 };
    const format = defaultFormat();
    if (type === "number") {
      format.decimals = hints.decimals;
      format.currency = hints.currency;
      format.percent = hints.percent ? "suffix" : "none";
      format.thousands = true;
    }
    return {
      id: `c${index}`,
      sourceName: rawHeaders[index] || name,
      name,
      type,
      typeLocked: true,
      included: true,
      align: defaultAlign(type),
      width: defaultWidth(type, name, values),
      emptyDisplay: "",
      format,
    };
  });

  const rows: DataRow[] = dataRows.map(({ row, sourceRow, separator }, index) => {
    const cells: Record<string, Cell> = {};
    columns.forEach((column, colIndex) => {
      cells[column.id] = coerceToType(row[colIndex] ?? null, column.type, options.dateOrder ?? "dmy");
    });
    return { id: `r${index}`, cells, structural: separator, sourceRow, ...(separator ? { sourceKind: "separator" as const } : {}) };
  });

  markStructural(rows, columns);
  const structuralCount = rows.filter((row) => row.structural).length;
  if (structuralCount) {
    notes.push(
      `${structuralCount} structural row${structuralCount === 1 ? " was" : "s were"} found. These rows stay separate from data records and are excluded from calculations.`,
    );
  }

  const duplicateInSample = countDuplicates(rows, columns);
  if (duplicateInSample) {
    notes.push(
      `${duplicateInSample} duplicate record${duplicateInSample === 1 ? "" : "s"} in the inspected sample.`,
    );
  }

  if (identifierColumns.size) {
    const shown = [...identifierColumns].slice(0, 3).map((index) => names[index] ?? "").filter(Boolean).join(", ");
    notes.push(
      identifierColumns.size === 1
        ? `“${shown}” keeps its leading zeros as text (identifier-style values).`
        : `${identifierColumns.size} columns keep their leading zeros as text (identifier-style values).`,
    );
  }

  const mixed = columns.filter((column) => column.type === "mixed");
  if (mixed.length) {
    const shown = mixed.slice(0, 3).map((column) => column.name).join(", ");
    notes.push(
      mixed.length > 3 ? `${shown}, and ${mixed.length - 3} more columns mix more than one kind of value.` : `${shown} mix more than one kind of value.`,
    );
  }

  const meta: FileMeta = {
    fileName: options.fileName,
    format: options.format,
    size: options.size,
    importedAt: new Date().toISOString(),
    headerRow: headerIndex + 1,
    ...(documentTitle ? { documentTitle: String(documentTitle) } : {}),
    sheetName: options.sheetName ?? "",
    ...(options.sheetNames ? { sheetNames: options.sheetNames } : {}),
    delimiter: options.delimiter ?? "",
    duplicateInSample,
    structuralCount,
    sampleId: options.sampleId ?? "",
    notes,
  };
  return { columns, rows, meta };
}

function markStructural(rows: DataRow[], columns: Column[]) {
  if (columns.length < 2 || rows.length < 4) return;
  const first = columns[0]?.id;
  if (!first) return;
  const candidates: number[] = [];
  rows.forEach((row, index) => {
    const filled = columns.filter((column) => {
      const value = row.cells[column.id];
      return value !== null && value !== "";
    });
    if (filled.length !== 1 || filled[0]?.id !== first) return;
    const value = row.cells[first];
    if (typeof value === "number" || typeof value === "boolean") return;
    if (typeof value === "string" && (parseLooseNumber(value) !== null || parseDate(value))) return;
    candidates.push(index);
  });
  if (candidates.length === 0 || candidates.length / rows.length > 0.2) return;
  for (const index of candidates) {
    rows[index].structural = true;
    rows[index].sourceKind = "group-heading";
  }
}

function countDuplicates(rows: DataRow[], columns: Column[]): number {
  const seen = new Set<string>();
  let dup = 0;
  const sample = rows.filter((row) => !row.structural).slice(0, 800);
  for (const row of sample) {
    const key = JSON.stringify(columns.map((column) => row.cells[column.id] ?? null));
    if (seen.has(key)) dup += 1;
    else seen.add(key);
  }
  return dup;
}

export function datasetFromRecords(
  records: Record<string, Cell>[],
  options: {
    fileName: string;
    format?: FileFormat;
    sampleId?: SampleId | "";
    size?: number;
  },
): Dataset {
  const keys: string[] = [];
  for (const record of records) {
    for (const key of Object.keys(record)) if (!keys.includes(key)) keys.push(key);
  }
  if (keys.length === 0) throw new Error("This file has no columns.");
  const matrix: unknown[][] = [keys, ...records.map((record) => keys.map((key) => record[key] ?? null))];
  const json = JSON.stringify(records);
  return buildDatasetFromMatrix(matrix, {
    fileName: options.fileName,
    format: options.format ?? "sample",
    size: options.size ?? json.length,
    sampleId: options.sampleId ?? "",
    headerIndex: 0,
  });
}

export function adoptColumns(previous: Dataset, incoming: Dataset): Dataset {
  const occurrence = (columns: Column[]) => {
    const counts = new Map<string, number>();
    return columns.map((column) => {
      const n = (counts.get(column.sourceName) ?? 0) + 1;
      counts.set(column.sourceName, n);
      return `${column.sourceName}#${n}`;
    });
  };
  const prevKeys = occurrence(previous.columns);
  const nextKeys = occurrence(incoming.columns);
  const prevByKey = new Map(prevKeys.map((key, index) => [key, previous.columns[index]]));
  const used = new Set<string>();
  const columns = incoming.columns.map((column, index) => {
    const old = prevByKey.get(nextKeys[index] ?? "");
    if (!old || old.calculated) return column;
    used.add(old.id);
    return {
      ...column,
      id: old.id,
      name: old.name,
      included: old.included,
      align: old.align,
      width: old.width,
      emptyDisplay: old.emptyDisplay,
      format: old.format,
      type: old.type,
      typeLocked: true,
    };
  });
  for (const old of previous.columns) {
    if (old.calculated && !used.has(old.id)) columns.push({ ...old });
  }
  return { ...incoming, columns };
}
