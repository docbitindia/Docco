import { formatCell, parseLooseNumber } from "./format.ts";
import { aggregateValues } from "./analytics.ts";
import { groupPathKey, groupValue } from "./group-keys.ts";
import { applyPreparation, defaultPreparation, normalizePreparation, type PreparationResult } from "./cleaning.ts";
import { applyReplacements, isCalculatedRule, validateRule } from "./replacements.ts";
import { activeConditions, evaluateCondition } from "./filters.ts";
import { compareRows, resolveSortRules } from "./sorting.ts";
import { readViewCellFactory } from "./view-cells.ts";
import { evalFormula, lintFormula, resolveFormulaColumn } from "./formula.ts";
import type {
  Agg,
  Cell,
  Column,
  DataRow,
  Dataset,
  FilterCondition,
  FilterState,
  GroupConfig,
  GroupSummary,
  Metric,
  PreparationConfig,
  ProcessResult,
  ReplaceRule,
  SortRule,
  TotalsConfig,
  ViewItem,
} from "./types.ts";

export type ProcessConfig = {
  filters: FilterState;
  sorts: SortRule[];
  replacements: ReplaceRule[];
  groups: GroupConfig;
  totals?: TotalsConfig;
  search: string;
  includeStructural: boolean;
  /** Preparation (cleaning) configuration; normalized on use. */
  preparation?: PreparationConfig;
};

const FORMULA_STAGE_RULES = (rule: ReplaceRule, columns: Column[]) => isCalculatedRule(rule, columns);

export function processDataset(dataset: Dataset, config: ProcessConfig): ProcessResult {
  const preparation = normalizePreparation(config.preparation ?? defaultPreparation());
  const source = config.includeStructural
    ? dataset.rows.filter((row) => row.sourceKind !== "separator")
    : dataset.rows.filter((row) => !row.structural);

  // Stage 1 — preparation (cleaning): text, dates, phones, missing values, duplicates.
  const preparationResult: PreparationResult = applyPreparation(source, dataset.columns, preparation);
  const cleanedSource = preparationResult.rows;

  // Stage 2 — find & replace on source columns (rules for calculated columns run later).
  const preRules = config.replacements.filter((rule) => !FORMULA_STAGE_RULES(rule, dataset.columns));
  const postRules = config.replacements.filter((rule) => FORMULA_STAGE_RULES(rule, dataset.columns));

  let replacementHits = 0;
  let working = cleanedSource;
  if (preRules.length) {
    working = working.map((row) => {
      const outcome = applyReplacements(row, preRules, dataset.columns);
      replacementHits += outcome.hits;
      return outcome.row;
    });
  }

  // Stage 3 — calculated columns.
  const formulaErrors: Record<string, string> = {};
  const calcColumns = dataset.columns.filter((column) => column.calculated);
  for (const column of calcColumns) {
    const formula = column.calculated?.formula ?? "";
    const problem = lintFormula(formula, dataset.columns, column.id);
    if (problem) {
      formulaErrors[column.id] = problem;
      working = working.map((row) => ({ ...row, cells: { ...row.cells, [column.id]: null } }));
      continue;
    }
    working = working.map((row) => {
      let value: Cell = null;
      try {
        value = evalFormula(formula, (name) => {
          const ref = resolveFormulaColumn(name, dataset.columns);
          return ref ? (row.cells[ref.id] ?? null) : null;
        });
      } catch (error) {
        formulaErrors[column.id] = error instanceof Error ? error.message : "This formula failed.";
        value = null;
      }
      return { ...row, cells: { ...row.cells, [column.id]: value } };
    });
  }

  // Stage 4 — find & replace for calculated columns (explicitly after formulas).
  if (postRules.length) {
    working = working.map((row) => {
      const outcome = applyReplacements(row, postRules, dataset.columns);
      replacementHits += outcome.hits;
      return outcome.row;
    });
  }

  const columns = effectiveColumns(dataset.columns, working);
  const readViewCell = readViewCellFactory(working);
  const filterRow = (row: DataRow): DataRow => row.viewAnchorId
    ? { ...row, cells: Object.fromEntries(columns.map((column) => [column.id, readViewCell(row, column.id)])) }
    : row;

  // Stage 5 — filter + search with explicit missing-value semantics.
  const conditions = activeConditions(config.filters, columns);
  const logic = config.filters.logic;
  const detection = preparation.missing.detection;
  const columnOf = (condition: FilterCondition) => columns.find((item) => item.id === condition.columnId);
  let rows = working.filter((row) => {
    if (conditions.length === 0) return true;
    const cells = filterRow(row).cells;
    const outcomes = conditions.map((condition) => evaluateCondition(cells, condition, columnOf(condition), detection).matched);
    return logic === "and" ? outcomes.every(Boolean) : outcomes.some(Boolean);
  });
  const query = config.search.trim().toLowerCase();
  if (query) {
    rows = rows.filter((row) =>
      columns.some((column) => {
        const raw = readViewCell(row, column.id);
        if (raw === null) return false;
        return String(raw).toLowerCase().includes(query) || formatCell(raw, column).toLowerCase().includes(query);
      }),
    );
  }

  // Stage 6 — apply explicit sorts, then collect rows into groups in encounter order.
  const groupIds = [...new Set(config.groups.columnIds.filter((id) => id && columns.some((column) => column.id === id)))];
  const sortRules = resolveSortRules(config.sorts, columns);
  rows = [...rows].sort((a, b) => compareRows(a, b, sortRules, readViewCell));
  const included = columns.filter((column) => column.included);
  const totals = config.totals ?? { showSubtotals: false, showGrandTotal: false, includeRecordCount: false, aggs: [], subtotalLabel: "Subtotal", grandLabel: "Grand total" };
  const { view: builtView, summaries, grand, groupKeys } = buildView(rows, columns, included, config.groups, totals, groupIds, readViewCell);
  const view = preserveSourceSeparators(builtView, dataset.rows, rows, groupIds, config.sorts);
  return {
    columns,
    included,
    rows,
    view,
    sourceRecords: source.length,
    formulaErrors,
    replacementHits,
    preparationStats: preparationResult.stats,
    matchCount: rows.length,
    excludedCount: Math.max(source.length - rows.length, 0),
    summaries,
    grand,
    groupKeys,
  };
}

/** Source blank lines are layout nodes. Keep them in the view while keeping
 * them out of record counts, cleaning, calculations and duplicate checks. */
function preserveSourceSeparators(view: ViewItem[], source: DataRow[], includedRows: DataRow[], groupIds: string[], sorts: SortRule[]): ViewItem[] {
  if (groupIds.length || sorts.length || !source.some((row) => row.sourceKind === "separator")) return view;
  const included = new Set(includedRows.map((row) => row.id));
  const separatorAfter = new Map<string, ViewItem[]>();
  for (let index = 0; index < source.length; index += 1) {
    const separator = source[index];
    if (separator?.sourceKind !== "separator") continue;
    let before: DataRow | undefined;
    let after: DataRow | undefined;
    for (let i = index - 1; i >= 0; i -= 1) {
      if (!source[i]?.structural) { before = source[i]; break; }
    }
    for (let i = index + 1; i < source.length; i += 1) {
      if (!source[i]?.structural) { after = source[i]; break; }
    }
    if (!before || !after || !included.has(before.id) || !included.has(after.id)) continue;
    const list = separatorAfter.get(before.id) ?? [];
    list.push({ kind: "separator", key: `${separator.id}:source-separator`, depth: 0 });
    separatorAfter.set(before.id, list);
  }
  if (!separatorAfter.size) return view;
  const next: ViewItem[] = [];
  for (const item of view) {
    next.push(item);
    if (item.kind !== "row") continue;
    for (const separator of separatorAfter.get(item.key) ?? []) next.push(separator);
  }
  return next;
}

function effectiveColumns(columns: Column[], rows: DataRow[]): Column[] {
  return columns.map((column) => {
    if (!column.calculated || column.typeLocked) return column;
    const kindCounts = new Map<string, number>();
    let total = 0;
    for (const row of rows) {
      const value = row.cells[column.id] ?? null;
      if (value === null || value === "") continue;
      total += 1;
      const kind = typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : "text";
      kindCounts.set(kind, (kindCounts.get(kind) ?? 0) + 1);
    }
    if (total === 0) return column;
    const ranked = [...kindCounts.entries()].sort((a, b) => b[1] - a[1]);
    const [top, n] = ranked[0]!;
    if (ranked.length === 1 || n / total >= 0.9) {
      const type = top === "number" ? "number" : top === "boolean" ? "boolean" : "text";
      if (type === column.type) return column;
      return { ...column, type: type as Column["type"] };
    }
    return column.type === "mixed" ? column : { ...column, type: "mixed" as const };
  });
}


function buildView(
  rows: DataRow[],
  columns: Column[],
  included: Column[],
  groups: GroupConfig,
  totals: TotalsConfig,
  groupIds: string[],
  readCell: (row: DataRow, columnId: string) => Cell,
): { view: ViewItem[]; summaries: GroupSummary[]; grand: Metric[]; groupKeys: string[] } {
  const groupKeys: string[] = [];
  const aggs = totals.aggs.filter((agg) => {
    if (!agg.columnId || agg.op === "count") return false;
    const column = columns.find((item) => item.id === agg.columnId);
    return Boolean(column && isStrictNumericColumn(column, rows));
  });
  const hasMetrics = aggs.length > 0 || totals.includeRecordCount;
  const grandMetrics: Metric[] = [
    ...(totals.includeRecordCount ? [{ columnId: null, op: "count" as const, value: rows.length }] : []),
    ...aggs.map((agg) => ({ columnId: agg.columnId, op: agg.op, value: aggregate(rows, agg) })),
  ];
  const grand = totals.showGrandTotal && hasMetrics ? grandMetrics : [];
  const showGrandRow = totals.showGrandTotal;
  if (groupIds.length === 0) {
    const view: ViewItem[] = rows.map((row, index) => ({ kind: "row", key: row.id, row, n: index + 1 }));
    if (showGrandRow) {
      view.push({
        kind: "total",
        key: "grand",
        depth: 0,
        variant: "grand",
        label: totalLabel(totals.grandLabel, "Grand total", totals.includeRecordCount ? rows.length : null),
        metrics: grand,
      });
    }
    return { view, summaries: [], grand, groupKeys };
  }

  const counter = { n: 0 };
  const summaries: GroupSummary[] = [];
  const view = walk(rows, 0, []);
  if (showGrandRow) {
    view.push({
      kind: "total",
      key: "grand",
      depth: 0,
      variant: "grand",
      label: totalLabel(totals.grandLabel, "Grand total", totals.includeRecordCount ? rows.length : null),
      metrics: grand,
    });
  }
  return { view, summaries, grand, groupKeys };

  function walk(bucket: DataRow[], depth: number, path: string[]): ViewItem[] {
    const columnId = groupIds[depth];
    const column = columns.find((item) => item.id === columnId);
    const order: string[] = [];
    const buckets = new Map<string, { rows: DataRow[]; label: string }>();
    for (const row of bucket) {
      const value = readCell(row, columnId);
      const { identity, label } = groupValue(value, column, groups.dateModes?.[columnId] ?? "day");
      let entry = buckets.get(identity);
      if (!entry) {
        entry = { rows: [], label };
        buckets.set(identity, entry);
        order.push(identity);
      }
      entry.rows.push(row);
    }
    const items: ViewItem[] = [];
    order.forEach((identity, position) => {
      const { rows: children, label } = buckets.get(identity)!;
      const key = groupPathKey([...path, identity]);
      groupKeys.push(key);
      items.push({
        kind: "group",
        key,
        depth,
        label: column ? `${column.name}: ${label}` : label,
        count: children.length,
      });
      if (depth < groupIds.length - 1) items.push(...walk(children, depth + 1, [...path, identity]));
      else {
        for (const row of children) {
          counter.n += 1;
          items.push({ kind: "row", key: row.id, row, n: counter.n });
        }
      }
      const metrics: Metric[] = [
        ...(totals.includeRecordCount ? [{ columnId: null, op: "count" as const, value: children.length }] : []),
        ...aggs.map((agg) => ({ columnId: agg.columnId, op: agg.op, value: aggregate(children, agg) })),
      ];
      summaries.push({
        label,
        depth,
        count: children.length,
        metrics: metrics.map((metric) => ({
          ...metric,
          columnName: metric.columnId ? columns.find((item) => item.id === metric.columnId)?.name ?? "Records" : "Records",
        })),
      });
      if (totals.showSubtotals && groupIds.length > 0 && hasMetrics) {
        items.push({
          kind: "total",
          key: `${key}:sub`,
          depth,
          variant: "sub",
          label: totalLabel(totals.subtotalLabel, "Subtotal", totals.includeRecordCount ? children.length : null, label),
          metrics,
        });
      }
      // A structural spacer separates sibling groups at every level. The last
      // sibling gets none: the enclosing group's own end (or the table's end,
      // or the grand total) already provides the break.
      if (position < order.length - 1) items.push({ kind: "separator", key: `${key}:sep`, depth });
    });
    return items;
  }
}

/**
 * Hides the contents of collapsed groups without touching the data. A
 * collapsed group keeps its heading, its own subtotal and its trailing
 * separator; everything nested inside is skipped. Pure and cheap, so
 * expanding or collapsing never re-runs filtering, sorting or grouping.
 */
export function collapseView(view: ViewItem[], collapsedKeys: Iterable<string>): ViewItem[] {
  const collapsed = collapsedKeys instanceof Set ? collapsedKeys : new Set(collapsedKeys);
  if (collapsed.size === 0) return view;
  const out: ViewItem[] = [];
  let skipDepth: number | null = null;
  for (const item of view) {
    if (skipDepth !== null) {
      if (item.kind === "group" && item.depth <= skipDepth) skipDepth = null;
      else if (item.kind === "total" && (item.variant === "grand" || item.depth <= skipDepth)) skipDepth = null;
      else if (item.kind === "separator" && item.depth <= skipDepth) skipDepth = null;
      else continue;
    }
    out.push(item);
    if (item.kind === "group" && collapsed.has(item.key)) skipDepth = item.depth;
  }
  return out;
}

function totalLabel(base: string, fallback: string, count: number | null, groupLabel?: string): string {
  const parts = [base.trim() || fallback, groupLabel, count === null ? "" : `${count.toLocaleString("en-US")} records`].filter(Boolean);
  return parts.join(" · ");
}

function isStrictNumericColumn(column: Column, rows: DataRow[]): boolean {
  if (column.type !== "number") return false;
  let hasNumericValue = false;
  for (const row of rows) {
    const value = row.cells[column.id] ?? null;
    if (value === null || value === "") continue;
    if (typeof value !== "number" || !Number.isFinite(value)) return false;
    hasNumericValue = true;
  }
  return hasNumericValue;
}

function aggregate(rows: DataRow[], agg: Agg): number | null {
  if (agg.op === "count") return rows.length;
  if (!agg.columnId) return null;
  const values = rows.map((row) => row.cells[agg.columnId!] ?? null);
  const operation = agg.op === "count_values" ? "count_values"
    : agg.op === "distinct_count" ? "distinct_count"
    : agg.op === "sum" ? "sum"
    : agg.op === "avg" ? "average"
    : agg.op === "min" ? "minimum"
    : agg.op === "max" ? "maximum"
    : agg.op === "median" ? "median"
    : agg.op === "range" ? "range"
    : "population_stddev";
  return aggregateValues(values, operation).value;
}

export function collectIssues(dataset: Dataset, config: ProcessConfig, result: ProcessResult): { level: "error" | "warning"; message: string }[] {
  const issues: { level: "error" | "warning"; message: string }[] = [];
  if (dataset.meta.size > 20_000_000) {
    issues.push({ level: "warning", message: "This file is large. The browser may slow down while it is open." });
  }
  for (const note of dataset.meta.notes) issues.push({ level: "warning", message: note });
  if (result.included.length === 0) {
    issues.push({ level: "error", message: "Choose at least one column before making a report." });
  }
  for (const column of dataset.columns) {
    if (!column.calculated) continue;
    const message = result.formulaErrors[column.id];
    if (message) issues.push({ level: "error", message: `${column.name}: ${message}` });
  }
  const columnsById = new Map(dataset.columns.map((column) => [column.id, column] as const));
  for (const condition of config.filters.conditions) {
    if (!condition.columnId) continue;
    if (!columnsById.has(condition.columnId)) {
      issues.push({ level: "error", message: "A filter points at a column that is no longer in the file." });
      continue;
    }
    if ((condition.op === "between" || condition.op === "date_between") && condition.value && condition.value2) {
      if (condition.op === "between") {
        const a = parseLooseNumber(condition.value);
        const b = parseLooseNumber(condition.value2);
        if (a !== null && b !== null && a > b) {
          issues.push({ level: "warning", message: "A between filter had its bounds reversed. DocBit reads it as the smaller to the larger value." });
        }
      }
    }
  }
  for (const rule of config.replacements) {
    const validation = validateRule(rule, dataset.columns);
    if (!validation.ok && validation.error) issues.push({ level: "error", message: `Find & replace: ${validation.error}` });
  }
  if (config.sorts.some((rule) => rule.columnId && !columnsById.has(rule.columnId))) {
    issues.push({ level: "warning", message: "A sort rule points at a missing column and was skipped." });
  }
  if (result.sourceRecords > 0 && result.rows.length === 0) {
    issues.push({ level: "warning", message: "No records match the current filter and search." });
  }
  return issues;
}

export function formatMetric(metric: Metric, columns: Column[]): string {
  if (metric.op === "count") return metric.value === null ? "" : String(metric.value);
  const column = columns.find((item) => item.id === metric.columnId);
  if (!column || metric.value === null) return "";
  return formatCell(metric.value, column);
}

// Re-exports keep the established import surface stable for tests and UI.
export { opsFor } from "./filters.ts";
export type { FilterCondition, FilterOp, FilterState, ReplaceRule, SortRule } from "./types.ts";

// Internal helper re-used by previews elsewhere (kept tiny to avoid drift).
export function conditionActive(condition: FilterCondition, columns: Column[]): boolean {
  return activeConditions({ logic: "and", conditions: [condition] }, columns).length > 0;
}
