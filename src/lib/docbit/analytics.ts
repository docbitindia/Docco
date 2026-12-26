import type { Cell, DataRow } from "./types.ts";
import { parseDate, parseLooseNumber } from "./format.ts";

/** Shared, deterministic analytical primitives. Business definitions must choose the correct operation and denominator. */
export type AnalyticsAggregation =
  | "row_count"
  | "count_values"
  | "distinct_count"
  | "sum"
  | "average"
  | "minimum"
  | "maximum"
  | "median"
  | "range"
  | "population_variance"
  | "sample_variance"
  | "population_stddev"
  | "sample_stddev";

export type PeriodGranularity = "day" | "week" | "month" | "quarter" | "year";
export type NumericDirection = "asc" | "desc";

export type NumericMetricResult = {
  value: number | null;
  inputCount: number;
  validCount: number;
  excludedCount: number;
  warning?: string;
};

export type RankedRecord<T> = { record: T; value: number; rank: number; position: number };

function numeric(value: Cell): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = parseLooseNumber(value);
    return parsed !== null && Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function median(sorted: number[]): number {
  const middle = Math.floor(sorted.length / 2);
  // Halving before addition avoids overflowing when both middle values are large.
  return sorted.length % 2 ? sorted[middle]! : sorted[middle - 1]! / 2 + sorted[middle]! / 2;
}

function finiteResult(value: number, base: Omit<NumericMetricResult, "value">): NumericMetricResult {
  return Number.isFinite(value)
    ? { ...base, value }
    : { ...base, value: null, warning: "The result exceeds the supported numeric range." };
}

/** Null, booleans, blank strings and non-numeric strings are excluded from numeric metrics. */
export function aggregateValues(values: readonly Cell[], operation: AnalyticsAggregation): NumericMetricResult {
  if (operation === "row_count") {
    return { value: values.length, inputCount: values.length, validCount: values.length, excludedCount: 0 };
  }
  if (operation === "count_values") {
    const count = values.filter((value) => value !== null && value !== "").length;
    return { value: count, inputCount: values.length, validCount: count, excludedCount: values.length - count };
  }
  if (operation === "distinct_count") {
    const distinct = new Set(values.filter((value) => value !== null && value !== "").map((value) => `${typeof value}:${String(value)}`));
    return { value: distinct.size, inputCount: values.length, validCount: values.length - values.filter((value) => value === null || value === "").length, excludedCount: values.filter((value) => value === null || value === "").length };
  }

  const numbers = values.map(numeric).filter((value): value is number => value !== null);
  const excludedCount = values.length - numbers.length;
  const base = { inputCount: values.length, validCount: numbers.length, excludedCount };
  if (numbers.length === 0) return { ...base, value: null, warning: "No valid numeric values were available." };

  const sum = numbers.reduce((total, value) => total + value, 0);
  const sorted = [...numbers].sort((a, b) => a - b);
  // Incremental mean avoids overflowing an otherwise representable average
  // merely because the intermediate sum exceeds Number.MAX_VALUE.
  const mean = numbers.reduce((current, value, index) =>
    current * (index / (index + 1)) + value / (index + 1), 0);
  const scale = numbers.reduce((largest, value) => Math.max(largest, Math.abs(value)), 0);
  const normalizedMean = scale === 0 ? 0 : mean / scale;
  const normalizedSquaredDeviation = scale === 0 ? 0 : numbers.reduce(
    (total, value) => total + (value / scale - normalizedMean) ** 2, 0,
  );
  const sample = operation === "sample_variance" || operation === "sample_stddev";
  const denominator = sample ? numbers.length - 1 : numbers.length;

  let value: number;
  switch (operation) {
    case "sum":
      value = sum;
      if (!Number.isFinite(value)) return { ...base, value: null, warning: "The sum exceeds the supported numeric range." };
      break;
    case "average": value = mean; break;
    case "minimum": value = sorted[0]!; break;
    case "maximum": value = sorted[sorted.length - 1]!; break;
    case "median": value = median(sorted); break;
    case "range": value = sorted[sorted.length - 1]! - sorted[0]!; break;
    case "population_variance": {
      const normalizedVariance = normalizedSquaredDeviation / numbers.length;
      value = normalizedVariance * scale * scale;
      break;
    }
    case "sample_variance":
    case "sample_stddev": {
      if (numbers.length < 2) return { ...base, value: null, warning: "At least two valid numeric values are required for a sample statistic." };
      const normalizedVariance = normalizedSquaredDeviation / denominator;
      value = operation === "sample_stddev"
        ? Math.sqrt(normalizedVariance) * scale
        : normalizedVariance * scale * scale;
      break;
    }
    case "population_stddev":
      value = Math.sqrt(normalizedSquaredDeviation / numbers.length) * scale;
      break;
    default:
      return { ...base, value: null, warning: "The requested aggregation is not supported." };
  }
  return finiteResult(value, base);
}

/** Converts a date value into a stable ISO period key. Week uses ISO-8601 Monday-based weeks. */
export function derivePeriod(value: Cell, granularity: PeriodGranularity, dateOrder: "dmy" | "mdy" = "dmy"): string | null {
  if (value === null || value === "" || typeof value === "boolean") return null;
  const iso = parseDate(String(value), dateOrder);
  if (!iso) return null;
  const [yearText, monthText, dayText] = iso.slice(0, 10).split("-");
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  if (granularity === "year") return String(year);
  if (granularity === "quarter") return `${year}-Q${Math.floor((month - 1) / 3) + 1}`;
  if (granularity === "month") return `${year}-${String(month).padStart(2, "0")}`;
  if (granularity === "day") return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const date = new Date(Date.UTC(year, month - 1, day));
  const weekday = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - weekday);
  const weekYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(weekYear, 0, 1));
  const week = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${weekYear}-W${String(week).padStart(2, "0")}`;
}

export type PeriodGroup<T> = { period: string; records: T[] };
export function groupByPeriod<T>(records: readonly T[], getDate: (record: T) => Cell, granularity: PeriodGranularity, dateOrder: "dmy" | "mdy" = "dmy"): { groups: PeriodGroup<T>[]; excluded: number } {
  const buckets = new Map<string, T[]>();
  let excluded = 0;
  for (const record of records) {
    const period = derivePeriod(getDate(record), granularity, dateOrder);
    if (!period) { excluded += 1; continue; }
    const bucket = buckets.get(period);
    if (bucket) bucket.push(record); else buckets.set(period, [record]);
  }
  return { groups: [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([period, items]) => ({ period, records: items })), excluded };
}

export function calculateRatio(numerator: number | null, denominator: number | null, scale = 1): number | null {
  if (numerator === null || denominator === null || !Number.isFinite(numerator) || !Number.isFinite(denominator) || !Number.isFinite(scale) || denominator === 0) return null;
  const result = (numerator / denominator) * scale;
  return Number.isFinite(result) ? result : null;
}

export function calculateVariance(actual: number | null, target: number | null): number | null {
  if (actual === null || target === null || !Number.isFinite(actual) || !Number.isFinite(target)) return null;
  return actual - target;
}

/** Percentage change is null when the baseline is zero; callers must explain that undefined case. */
export function calculatePercentageChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || !Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

export function rankRecords<T>(records: readonly T[], getValue: (record: T) => number | null, direction: NumericDirection = "desc", limit = Number.POSITIVE_INFINITY): RankedRecord<T>[] {
  if (!(limit > 0)) return [];
  const valid = records.map((record, index) => ({ record, index, value: getValue(record) })).filter((item): item is { record: T; index: number; value: number } => item.value !== null && Number.isFinite(item.value));
  valid.sort((a, b) => (direction === "desc" ? b.value - a.value : a.value - b.value) || a.index - b.index);
  const ranked: RankedRecord<T>[] = [];
  let rank = 0;
  let previous: number | undefined;
  for (let position = 0; position < valid.length && position < limit; position += 1) {
    const item = valid[position]!;
    if (previous === undefined || item.value !== previous) rank = position + 1;
    ranked.push({ record: item.record, value: item.value, rank, position: position + 1 });
    previous = item.value;
  }
  return ranked;
}

export type NumericComparison = { actual: number | null; target: number | null; variance: number | null; variancePercent: number | null };
export function compareActualToTarget(actual: number | null, target: number | null): NumericComparison {
  const variance = calculateVariance(actual, target);
  return { actual, target, variance, variancePercent: target === null || target === 0 || variance === null ? null : (variance / Math.abs(target)) * 100 };
}

/** Small adapter for dataset rows; keeps the engine independent of UI and report rendering. */
export function aggregateColumn(rows: readonly DataRow[], columnId: string | null, operation: AnalyticsAggregation): NumericMetricResult {
  if (operation === "row_count") return aggregateValues(rows.map(() => 1), operation);
  if (!columnId) return { value: null, inputCount: rows.length, validCount: 0, excludedCount: rows.length, warning: "A source column is required for this aggregation." };
  return aggregateValues(rows.map((row) => row.cells[columnId] ?? null), operation);
}
