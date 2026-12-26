import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Layers3, Plus, Pencil, Trash2, X, Check, ChevronDown, ChevronUp, ArrowUp, ArrowDown } from "lucide-react";
import type { Column, ReportSummaryCard, ReportSummaryOperation, DataRow } from "@/lib/docbit/types.ts";
import { resolveReportSummaryCards } from "@/lib/docbit/report-summary.ts";
import { Button, SearchableSelect, Select } from "@/components/ui/primitives";

type Props = {
  /** The single summary-card bar: custom details and automatic insights mixed freely, capped at six. */
  cards: ReportSummaryCard[];
  columns: Column[];
  rows: DataRow[];
  onApply: (cards: ReportSummaryCard[]) => void;
};

function newCard(index: number, mode: "custom" | "automatic"): ReportSummaryCard {
  return { id: `summary-${mode}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${index}`}`, label: mode === "custom" ? "New detail" : "New insight", value: "", mode, ...(mode === "automatic" ? { operation: "row_count" as const } : {}) };
}

const operations: { value: ReportSummaryOperation; label: string }[] = [
  { value: "row_count", label: "Record count" },
  { value: "count_values", label: "Count non-empty values" },
  { value: "distinct_count", label: "Count unique values" },
  { value: "sum", label: "Sum" },
  { value: "average", label: "Average" },
  { value: "minimum", label: "Minimum" },
  { value: "maximum", label: "Maximum" },
  { value: "top_group", label: "Top group / category" },
];

export function ReportSummaryCards({ cards, columns, rows, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ReportSummaryCard[]>(cards.slice(0, 6));
  const [confirmExit, setConfirmExit] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded || !listRef.current) return;
    const item = Array.from(listRef.current.children).find((element) => element.getAttribute("data-card-id") === expanded) as HTMLElement | undefined;
    if (item) listRef.current.scrollTop = item.offsetTop;
  }, [expanded]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(cards.slice(0, 6));
  function openEditor() { setDraft(cards.slice(0, 6)); setExpanded(null); setConfirmExit(false); setOpen(true); }
  function requestClose() { if (dirty) setConfirmExit(true); else setOpen(false); }
  function apply() { onApply(draft.slice(0, 6)); setConfirmExit(false); setOpen(false); }

  const updateCard = (id: string, patch: Partial<ReportSummaryCard>) => setDraft((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
  const addCard = (mode: "custom" | "automatic") => {
    if (draft.length >= 6) return;
    const card = newCard(draft.length, mode);
    setDraft((items) => items.length >= 6 ? items : [...items, card]);
    setExpanded(card.id);
  };
  const moveCard = (id: string, direction: -1 | 1) => {
    setDraft((items) => {
      const index = items.findIndex((item) => item.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= items.length) return items;
      const next = [...items];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };
  const resolved = resolveReportSummaryCards(draft, rows, columns);

  return <>
    <div className="flex items-center">
      <button type="button" onClick={openEditor} className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground transition hover:border-blue-300 hover:text-blue-700"><Layers3 size={16}/>{`PDF summary cards · ${cards.length}/6`}<Pencil size={13} className="text-muted-foreground"/></button>
    </div>
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) requestClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40"/>
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-[60] flex max-h-[min(90dvh,52rem)] flex-col overflow-hidden rounded-t-2xl border border-b-0 border-border bg-card shadow-2xl outline-none lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-[min(640px,calc(100vw-3rem))] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-2xl lg:border-b">
          <div className="docbit-sheet-header flex items-center justify-between border-b border-border px-5 py-4"><div><Dialog.Title className="font-semibold text-foreground">PDF summary cards</Dialog.Title><Dialog.Description className="mt-0.5 text-xs text-muted-foreground">Add up to six highlights to this report. They do not change your data totals.</Dialog.Description></div><Dialog.Close asChild><button type="button" aria-label="Close PDF summary cards" className="rounded-lg p-2 text-muted-foreground hover:bg-muted"><X size={18}/></button></Dialog.Close></div>
          <div className="shrink-0 space-y-2 border-b border-border px-4 py-3 lg:px-5">
            <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-foreground">Add a card</h3><span className="rounded-full bg-muted px-2.5 py-1 text-[10px] font-semibold text-muted-foreground">{draft.length}/6</span></div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={draft.length >= 6} onClick={() => addCard("custom")} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 sm:text-sm"><Plus size={15} className="shrink-0"/>Custom detail</button>
              <button type="button" disabled={draft.length >= 6} onClick={() => addCard("automatic")} className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 sm:text-sm"><Plus size={15} className="shrink-0"/>Calculated insight</button>
            </div>
            {draft.length >= 6 && <p className="text-xs text-muted-foreground">Remove a card to add another.</p>}
          </div>
          <div ref={listRef} className="relative min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-4 lg:p-5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Report cards</h3>
            {!draft.length && <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">No cards yet. Choose an option above to add your first card.</p>}
            {draft.map((card, index) => {
              const automatic = card.mode === "automatic";
              const operation = card.operation ?? "row_count";
              const cardResolved = resolved[index];
              const numericMeasure = operation === "sum" || operation === "average" || operation === "minimum" || operation === "maximum" || operation === "top_group";
              const isExpanded = expanded === card.id;
              return <section key={card.id} data-card-id={card.id} className="rounded-xl border border-border bg-background">
                <div className="flex items-center gap-1 p-2">
                  <button type="button" aria-expanded={isExpanded} onClick={() => setExpanded(isExpanded ? null : card.id)} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-muted">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs font-semibold text-muted-foreground">{index + 1}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-foreground">{card.label || "Untitled card"}</span><span className="block truncate text-xs text-muted-foreground">{automatic ? "Calculated" : "Custom"} · {cardResolved?.value || "No value"}</span></span>
                    {isExpanded ? <ChevronUp size={16} className="shrink-0 text-muted-foreground"/> : <ChevronDown size={16} className="shrink-0 text-muted-foreground"/>}
                  </button>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button type="button" aria-label={`Move summary card ${index + 1} up`} title="Move up" disabled={index === 0} onClick={() => moveCard(card.id, -1)} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-25"><ArrowUp size={14}/></button>
                    <button type="button" aria-label={`Move summary card ${index + 1} down`} title="Move down" disabled={index === draft.length - 1} onClick={() => moveCard(card.id, 1)} className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted disabled:opacity-25"><ArrowDown size={14}/></button>
                    <button type="button" aria-label={`Remove summary card ${index + 1}`} onClick={() => { setDraft((items) => items.filter((item) => item.id !== card.id)); if (isExpanded) setExpanded(null); }} className="grid size-8 place-items-center rounded-lg text-rose-600 hover:bg-muted"><Trash2 size={15}/></button>
                  </div>
                </div>
                {isExpanded && <div className="border-t border-border p-3">
                <label className="grid gap-1.5 text-xs font-medium text-muted-foreground"><span>Label</span><input value={card.label} onChange={(event) => updateCard(card.id, { label: event.target.value.slice(0, 48) })} maxLength={48} placeholder={automatic ? "e.g. Total revenue" : "e.g. Reporting period"} className="h-10 rounded-lg border border-border px-3 text-sm text-foreground outline-none focus:border-blue-500"/></label>
                {automatic ? <>
                  <label className="mt-3 grid gap-1.5 text-xs font-medium text-muted-foreground"><span>Calculation</span><Select inline aria-label="Calculation" value={operation} onChange={(event) => updateCard(card.id, { operation: event.target.value as ReportSummaryOperation, columnId: null, groupByColumnId: null, value: "" })}>{operations.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Select></label>
                  {operation !== "row_count" ? <label className="mt-3 grid gap-1.5 text-xs font-medium text-muted-foreground"><span>{operation === "top_group" ? "Measure column (optional; blank = count records)" : "Source column"}</span><SearchableSelect inline ariaLabel={operation === "top_group" ? "Measure column" : "Source column"} value={card.columnId ?? ""} placeholder={operation === "top_group" ? "Count records" : "Choose a column"} options={[{ value: "", label: operation === "top_group" ? "Count records" : "Choose a column" }, ...(numericMeasure ? columns.filter((column) => column.type === "number") : columns).map((column) => ({ value: column.id, label: column.name }))]} onValueChange={(value) => updateCard(card.id, { columnId: value || null })}/></label> : null}
                  {operation === "top_group" ? <><label className="mt-3 grid gap-1.5 text-xs font-medium text-muted-foreground"><span>Group by</span><SearchableSelect inline ariaLabel="Group by column" value={card.groupByColumnId ?? ""} placeholder="Choose a column to group by" options={columns.filter((column) => column.id !== card.columnId).map((column) => ({ value: column.id, label: column.name }))} onValueChange={(value) => updateCard(card.id, { groupByColumnId: value || null })}/></label><label className="mt-3 grid gap-1.5 text-xs font-medium text-muted-foreground"><span>Ranking</span><Select inline aria-label="Ranking" value={card.direction ?? "desc"} onChange={(event) => updateCard(card.id, { direction: event.target.value as "asc" | "desc" })}><option value="desc">Highest first</option><option value="asc">Lowest first</option></Select></label></> : null}
                  <div className="mt-3 rounded-lg bg-muted/60 px-3 py-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Live result</p><p className="mt-1 break-words text-sm font-semibold text-foreground">{cardResolved?.value || "—"}</p></div>
                </> : <label className="mt-3 grid gap-1.5 text-xs font-medium text-muted-foreground"><span>Detail</span><input value={card.value} onChange={(event) => updateCard(card.id, { value: event.target.value.slice(0, 70) })} maxLength={70} placeholder="Enter a value or detail" className="h-10 rounded-lg border border-border px-3 text-sm text-foreground outline-none focus:border-blue-500"/></label>}
                </div>}
              </section>;
            })}
          </div>
          {confirmExit ? <div role="alert" className="shrink-0 space-y-3 border-t border-border p-4 lg:p-5"><p className="text-sm font-semibold">Apply changes before closing?</p><p className="text-xs text-muted-foreground">Your card changes have not been applied.</p><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setConfirmExit(false)} className="h-11 flex-1 rounded-lg border border-border px-2 text-sm font-medium">Keep editing</button><Button type="button" variant="danger" onClick={() => { setConfirmExit(false); setOpen(false); }} className="h-11 flex-1 rounded-lg text-sm font-semibold">Discard</Button><button type="button" onClick={apply} className="h-11 flex-1 rounded-lg bg-primary text-sm font-semibold text-primary-foreground">Apply cards</button></div></div> : <div className="flex shrink-0 gap-2 border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:p-5"><button type="button" onClick={requestClose} className="h-11 flex-1 rounded-lg border border-border text-sm font-medium text-foreground">Cancel</button><button type="button" onClick={apply} className="h-11 flex-1 rounded-lg bg-primary text-sm font-semibold text-primary-foreground shadow-sm hover:opacity-90"><Check size={15} className="mr-1.5 inline"/>Apply cards</button></div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </>;
}
