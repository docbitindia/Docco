import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Download, FileText, Building2, Type, Table2, Pencil, X, ChevronDown, Check, Upload, RotateCcw, Image as ImageIcon } from "lucide-react";
import { useStudio } from "@/store/studio";
import { useProcessedFull } from "./use-processed";
import type { RenderedPdf } from "@/lib/docbit/pdf/renderer";
import { pdfDownloadFilename } from "@/lib/docbit/pdf/filename";
import { collapseView } from "@/lib/docbit/process";
import { buildReportModel } from "@/lib/docbit/report-model";
import { resolveReportSummaryCards } from "@/lib/docbit/report-summary";
import { Button, Select, Toggle } from "@/components/ui/primitives";
import { ReportSummaryCards } from "./report-summary-cards";
import { ReportSocialLinks } from "./report-social-links";
import { PdfLivePreview } from "./pdf-live-preview";
import type { ReportConfig } from "@/lib/docbit/types";
import { DOCBIT_LOGO, DOCBIT_SOCIAL_LINKS } from "@/lib/docbit/launch-brand";
import { prepareLogoDataUrl, validateLogoFile } from "@/lib/docbit/logo";


function PdfSetupChoice({ label, value, options, open, onOpenChange, onChange, id }: {
  label: string; value: string; options: readonly (readonly [string, string])[];
  open: boolean; onOpenChange: (open: boolean) => void; onChange: (value: string) => void; id: string;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  const choices = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (open) {
      choices.current?.querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: true });
      choices.current?.scrollIntoView({ block: "nearest" });
    }
  }, [open]);
  return <div className="grid min-w-0 gap-1.5 text-sm">
    <span id={`${id}-label`} className="font-medium text-foreground">{label}</span>
    <button ref={trigger} type="button" aria-labelledby={`${id}-label ${id}-value`} aria-expanded={open} aria-controls={`${id}-options`} onClick={() => onOpenChange(!open)} className="flex min-h-11 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-input bg-background px-3 text-left text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span id={`${id}-value`} className="min-w-0 break-words">{options.find(([key]) => key === value)?.[1] ?? value}</span><ChevronDown size={16} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
    </button>
    {open && <fieldset ref={choices} id={`${id}-options`} aria-labelledby={`${id}-label`} className="grid max-h-[min(18rem,38dvh)] min-w-0 gap-1 overflow-y-auto overscroll-contain rounded-xl border border-border bg-muted/40 p-1.5" onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onOpenChange(false); trigger.current?.focus(); } }}>
      {options.map(([key, text]) => <label key={key} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm text-foreground hover:bg-muted focus-within:ring-2 focus-within:ring-ring">
        <input type="radio" name={id} value={key} checked={value === key} onClick={() => { if (value === key) { onOpenChange(false); trigger.current?.focus(); } }} onChange={() => { onChange(key); onOpenChange(false); trigger.current?.focus(); }} className="sr-only" />
        <span className="flex-1 break-words">{text}</span>{value === key && <Check size={16} className="shrink-0 text-primary" />}
      </label>)}
    </fieldset>}
  </div>;
}

function Field({ label, value, onChange, placeholder, inputType = "text", onBlur, icon: Icon, limit, labelValue, onLabelChange }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string; inputType?: string; onBlur?: () => void; icon?: typeof Building2; limit?: number; labelValue?: string; onLabelChange?: (value: string) => void }) {
  const exceeded = typeof limit === "number" && value.length > limit;
  return <div className="grid min-w-0 gap-1.5 text-sm"><div className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">{Icon && <Icon size={13} className="text-muted-foreground"/>}{onLabelChange ? <><input aria-label={`${label} label`} value={labelValue ?? label} onChange={(event)=>onLabelChange(event.target.value)} className="min-w-0 max-w-[190px] border-0 border-b border-dashed border-border bg-transparent p-0 text-sm font-medium text-foreground outline-none focus:border-ring"/> <Pencil size={10} className="text-muted-foreground"/></> : <span>{label}</span>}</div><input aria-label={label} type={inputType} value={value} onChange={(event) => onChange(event.target.value)} onBlur={onBlur} placeholder={placeholder} aria-invalid={exceeded} className={`h-10 min-w-0 w-full rounded-xl border bg-card px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground hover:border-muted-foreground/40 focus:border-ring focus:ring-1 focus:ring-ring ${exceeded ? "border-amber-300" : "border-border"}`} />{exceeded && <span role="status" className="text-[11px] text-amber-700">Maximum {limit} characters. Shorten this text to continue.</span>}</div>;
}

function Section({ title, description, icon: Icon, children, badge }: { title: string; description: string; icon: typeof FileText; open: boolean; onToggle: () => void; children: ReactNode; badge?: ReactNode }) {
  return <section aria-label={title} className={`min-w-0 ${title === "Content" ? "pt-2.5" : "pt-0"}`}>
    {badge ? <div className="mb-3 flex items-center justify-start">{badge}</div> : null}
    {children}
  </section>;
}


export function PdfQuickPanel() {
  const dataset = useStudio((state) => state.dataset);
  const report = useStudio((state) => state.report);
  const updateReport = useStudio((state) => state.updateReport);
  const template = useStudio((state) => state.selectedTemplate);
  const result = useProcessedFull();
  const pdfCache = useRef<{ result: typeof result; report: typeof report; template: typeof template; key: string; promise: Promise<RenderedPdf> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [openSection, setOpenSection] = useState("brand");
  const [generationOpen, setGenerationOpen] = useState(false);
  const [openChoice, setOpenChoice] = useState<string | null>(null);
  const [outputFilename, setOutputFilename] = useState("");
  const [outputPaper, setOutputPaper] = useState<"a4" | "letter">("a4");
  const [outputOrientation, setOutputOrientation] = useState<"auto" | "portrait" | "landscape">("auto");
  const [outputMargin, setOutputMargin] = useState<"narrow" | "standard" | "wide">("standard");
  const [outputShowDate, setOutputShowDate] = useState(true);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [logoError, setLogoError] = useState("");
  const logoInput = useRef<HTMLInputElement>(null);
  useEffect(() => { setPreviewRevision((value) => value + 1); }, [dataset, report, result]);

  async function makePdf(overrides: Partial<ReportConfig> = {}): Promise<RenderedPdf> {
    if (!result || !dataset) throw new Error("Upload a dataset before generating a PDF.");
    const key = JSON.stringify({ ...report, ...overrides });
    const cached = pdfCache.current;
    if (cached && cached.result === result && cached.report === report && cached.template === template && cached.key === key) return cached.promise;
    const reportForPdf = { ...report, ...overrides, pageNumbers: true, summaryCards: resolveReportSummaryCards(report.summaryCards, result.rows, result.included), includeExecutiveSummary: false, includeFindings: false };
    // The PDF has its own expanded/collapsed choice, independent of the workspace.
    const pdfResult = { ...result, view: collapseView(result.view, report.pdfGroupsCollapsed ? result.groupKeys : []) };
    const model = buildReportModel(pdfResult, reportForPdf, template, { fileName: dataset.meta.fileName, importedAt: dataset.meta.importedAt, generatedAt: new Date().toISOString() });
    const promise = import("@/lib/docbit/pdf/renderer").then(({ renderPdfDocument }) => renderPdfDocument(pdfResult, reportForPdf, model));
    pdfCache.current = { result, report, template, key, promise };
    void promise.catch(() => { if (pdfCache.current?.promise === promise) pdfCache.current = null; });
    return promise;
  }
  function openGenerationDialog() {
    setOutputFilename(report.title.trim() || dataset?.meta.fileName.replace(/\.[^.]+$/, "") || "Report");
    setOutputPaper(report.paper);
    setOutputOrientation(report.orientation);
    setOutputMargin(report.pageMargin ?? "standard");
    setOutputShowDate(report.showDate);
    setGenerationOpen(true);
  }
  async function download(filename = report.title || dataset?.meta.fileName.replace(/\.[^.]+$/, "") || "Report", overrides: Partial<ReportConfig> = {}) {
    setBusy(true); setMessage("");
    try { const { blob } = await makePdf(overrides); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = pdfDownloadFilename(filename); document.body.appendChild(anchor); anchor.click(); anchor.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 30_000); setMessage(""); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not generate the PDF."); }
    finally { setBusy(false); }
  }
  const patch = (values: Partial<typeof report>) => updateReport(values);
  const records = result?.rows.length ?? 0;
  const columns = result?.included.length ?? 0;
  const summaryCards = Array.isArray(report.summaryCards) ? report.summaryCards.slice(0, 6) : [];
  const ready = Boolean(result && records > 0 && columns > 0);

  const previewSignature = `${previewRevision}:${records}:${columns}`;
  const settingSections = [
    { id: "brand", label: "Branding", icon: Building2 },
    { id: "details", label: "Content", icon: Type },
    { id: "table", label: "Table", icon: Table2 },
  ] as const;

  return <main className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain bg-background px-3 py-4 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] [-webkit-overflow-scrolling:touch] sm:px-6 sm:py-6 xl:px-8 xl:pb-8">
    <div className="mx-auto max-w-[1500px]">
      <header className="pdf-generation-header mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border border-l-4 border-l-primary bg-card px-4 py-3 sm:mb-5 sm:px-6 sm:py-4">
        <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-primary">PDF REPORT</p><p className="mt-1 text-xs font-medium text-muted-foreground">{records.toLocaleString("en-US")} records <span className="px-1 text-border">·</span> {columns} included columns</p></div>
        <div className="ml-auto flex min-w-0 max-w-full flex-col items-end gap-1">
          <Button onClick={openGenerationDialog} disabled={busy || !ready} className="h-10 shrink-0 rounded-xl px-4 text-xs shadow-sm sm:h-11 sm:px-5"><Download size={15}/>{busy ? "Generating…" : "Generate PDF"}</Button>
          {message && <p role="status" className="max-w-64 break-words text-right text-[10px] leading-4 text-muted-foreground">{message}</p>}
        </div>
      </header>

      <nav aria-label="PDF settings" className="mb-4 grid grid-cols-3 border-b border-border sm:mb-5">
        {settingSections.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={openSection === id} onClick={() => setOpenSection(id)} className={`flex min-h-10 min-w-0 items-center justify-center gap-1.5 border-b-2 px-2 py-2.5 text-xs font-medium transition-colors sm:min-h-11 sm:text-sm ${openSection === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}><Icon size={15} className="shrink-0"/><span className="truncate">{label}</span></button>)}
      </nav>

      <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(380px,44%)] xl:gap-6">
        <div className="min-w-0 space-y-4">
          <div hidden={openSection !== "brand"}>
            <Section title="Branding" description="Customize the identity shown on every page of your PDF report." icon={Building2} open={true} onToggle={() => {}}>
              <div className="space-y-4">
                <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-muted/40 p-1.5">
                        {report.logoDataUrl ? <img src={report.logoDataUrl} alt={report.logoAlt || "Brand logo preview"} className="max-h-full max-w-full object-contain" /> : <ImageIcon size={22} className="text-muted-foreground" />}
                      </div>
                      <div className="min-w-0"><p className="text-sm font-semibold text-foreground">Brand logo</p><p className="mt-0.5 text-xs text-muted-foreground">PNG or JPG · Up to 3 MB</p></div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <input ref={logoInput} type="file" accept="image/png,image/jpeg" className="sr-only" aria-label="Choose brand logo" onChange={async (event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (!file) return;
                        const validation = validateLogoFile(file);
                        if (validation) { setLogoError(validation); return; }
                        try { const logoDataUrl = await prepareLogoDataUrl(file); patch({ logoDataUrl, logoAlt: report.organizationName.trim() || "Brand logo" }); setLogoError(""); }
                        catch (error) { setLogoError(error instanceof Error ? error.message : "Could not read this logo."); }
                      }} />
                      <Button type="button" variant="secondary" onClick={() => logoInput.current?.click()} className="h-9 rounded-lg px-3 text-xs"><Upload size={14}/> Upload logo</Button>
                      <Button type="button" variant="ghost" onClick={() => { patch({ logoDataUrl: "", logoAlt: "" }); setLogoError(""); }} className="h-9 rounded-lg px-2.5 text-xs"><X size={13}/> Remove</Button>
                      <Button type="button" variant="ghost" onClick={() => { patch({ logoDataUrl: DOCBIT_LOGO, logoAlt: "DocBit", logoScale: "medium" }); setLogoError(""); }} className="h-9 rounded-lg px-2.5 text-xs"><RotateCcw size={13}/> Reset</Button>
                    </div>
                  </div>
                  {logoError ? <p role="alert" className="mt-2 text-xs text-destructive">{logoError}</p> : null}
                  <div className="mt-4 grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                    <label className="grid min-w-0 gap-1.5 text-xs"><span className="font-semibold text-foreground">Logo size</span><Select aria-label="Logo size" value={report.logoScale} onChange={(event) => patch({ logoScale: event.target.value as ReportConfig["logoScale"] })}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></Select></label>
                    <Field label="Logo alt text" value={report.logoAlt || ""} onChange={(logoAlt) => patch({ logoAlt: logoAlt.slice(0, 100) })} placeholder="Your organization logo" limit={100}/>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
                  <div className="mb-3"><h3 className="text-sm font-semibold text-foreground">Organization identity</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">These details appear beside your logo in the report header.</p></div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field icon={Building2} label="Organization name" value={report.organizationName} onChange={(organizationName) => patch({ organizationName: organizationName.slice(0, 80) })} placeholder="Your business name" limit={80}/>
                    <Field label="Brand tagline" value={report.brandingDescription || ""} onChange={(brandingDescription) => patch({ brandingDescription: brandingDescription.slice(0, 60) })} placeholder="A short description" limit={60}/>
                    <Field label="Phone number" value={report.phoneNumber || ""} onChange={(phoneNumber) => patch({ phoneNumber: phoneNumber.slice(0, 30) })} placeholder="+91 98765 43210" inputType="tel"/>
                    <label className="grid min-w-0 gap-1.5 text-xs"><span className="font-semibold text-foreground">Brand accent color</span><span className="flex h-10 items-center gap-3 rounded-xl border border-border bg-card px-2.5"><input aria-label="Brand accent color" type="color" value={/^#[0-9a-f]{6}$/i.test(report.brandColor || "") ? report.brandColor! : "#0062D0"} onChange={(event) => patch({ brandColor: event.target.value.toUpperCase() })} className="size-7 cursor-pointer rounded-md border-0 bg-transparent p-0"/><span className="font-mono text-xs text-muted-foreground">{(report.brandColor || "#0062D0").toUpperCase()}</span><span className="ml-auto text-[10px] text-muted-foreground">PDF accents</span></span></label>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
                  <div className="mb-3"><h3 className="text-sm font-semibold text-foreground">Website & social profiles</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Add public links to display recognizable icons in your PDF.</p></div>
                  <ReportSocialLinks links={report.socialLinks ?? []} onApply={(socialLinks) => patch({ socialLinks })}/>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2.5">
                  <p className="text-xs text-muted-foreground">Want to restore the original DocBit identity?</p>
                  <button type="button" onClick={() => { patch({ organizationName: "DocBit", brandingDescription: "Generate PDFs from Excel, CSV & JSON", brandColor: "#0062D0", logoDataUrl: DOCBIT_LOGO, logoAlt: "DocBit", logoScale: "medium", phoneNumber: "", socialLinks: DOCBIT_SOCIAL_LINKS.map((link) => ({ ...link })) }); setLogoError(""); }} className="text-xs font-semibold text-primary hover:underline">Restore DocBit branding</button>
                </div>
              </div>
            </Section>
          </div>

          <div hidden={openSection !== "details"}><Section title="Content" description="Set the report title, output name and summary information." icon={Type} open={true} onToggle={() => {}}>
            <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-2">
                <Field icon={Type} label="Report title" value={report.title} onChange={(v) => patch({title:v.slice(0, 120)})} placeholder="Prepare your data and generate a professional PDF report" limit={120}/>
                <label className="grid gap-1.5 text-sm font-medium text-foreground"><span>Subtitle <span className="font-normal text-muted-foreground">· {report.subtitle.length}/600</span></span><textarea value={report.subtitle} onChange={(event) => patch({subtitle:event.target.value.slice(0, 600)})} maxLength={600} rows={3} placeholder="Add context or a short explanation below the report title" className="w-full resize-y rounded-xl border border-border bg-card px-3 py-2.5 text-sm font-normal text-foreground outline-none transition-colors placeholder:text-muted-foreground hover:border-muted-foreground/40 focus:border-ring focus:ring-1 focus:ring-ring"/></label>
                <ReportSummaryCards cards={summaryCards} columns={result?.included ?? []} rows={result?.rows ?? []} onApply={(cards) => patch({ summaryCards: cards })}/>
                <div className="border-y border-border py-1"><Toggle checked={!!report.showRecordCount} onCheckedChange={(showRecordCount) => patch({ showRecordCount })} label="Show record count" /></div>
              </div>
            </div>
          </Section></div>

          <div hidden={openSection !== "table"}><Section title="PDF table" description="Tune how the data table reads and prints." icon={Table2} open={true} onToggle={() => {}}>
            <div className="divide-y divide-border border-b border-border">
              {([{key:"repeatHeader",label:"Repeat header"},{key:"band",label:"Row shading"},{key:"border",label:"Cell borders"},{key:"wrap",label:"Wrap text"}] as const).map(({key,label})=><button key={key} type="button" role="switch" aria-label={label} aria-checked={!!report[key]} onClick={()=>patch({[key]:!report[key]})} className="flex min-h-11 w-full items-center justify-between py-2 text-sm font-medium text-foreground"><span>{label}</span><span className={`h-5 w-9 rounded-full p-0.5 transition-colors ${report[key]?"bg-emerald-600":"bg-input"}`}><span className={`block size-4 rounded-full bg-white shadow-sm transition-transform ${report[key]?"translate-x-4":""}`}/></span></button>)}
            </div>
            <label className="mt-3 grid min-w-0 gap-1 text-xs"><span className="font-semibold text-foreground">Table density</span><Select aria-label="Table density" value={report.density} onChange={(event) => patch({ density: event.target.value as "compact" | "comfortable" })}><option value="comfortable">Comfortable</option><option value="compact">Compact</option></Select></label>
            <label className="mt-3 grid gap-1.5 border-t border-border pt-3 text-xs"><span className="flex items-center justify-between font-semibold text-foreground"><span>Table font size</span><strong className="tabular-nums">{report.fontSize} pt</strong></span><input aria-label="Table font size" type="range" min="6" max="16" step="0.5" value={Math.max(6,Math.min(16,report.fontSize))} onChange={(event)=>patch({fontSize:Number(event.target.value)})} className="w-full accent-primary"/><span className="flex justify-between text-[10px] font-medium text-muted-foreground"><span>Compact</span><span>Large</span></span></label>
            <p className="mt-4 rounded-xl border border-border bg-muted/40 p-3 text-[11px] leading-relaxed text-muted-foreground">Row numbers and included columns are managed in Editor Settings.</p>
          </Section></div>

        </div>

        <aside className="hidden min-w-0 space-y-3 xl:sticky xl:top-4 xl:block">
          <PdfLivePreview generate={() => makePdf()} disabled={!ready || busy} signature={previewSignature} orientation={report.orientation} onOrientation={(orientation) => patch({ orientation })}/>
          <div className="rounded-xl border border-border bg-card px-3.5 py-3 shadow-sm"><div className="flex items-center gap-2"><span className={`size-2 rounded-full ${ready?"bg-emerald-500":"bg-amber-400"}`}/><h2 className="text-xs font-semibold text-foreground">{ready?"Ready to generate":"Dataset required"}</h2><span className="ml-auto text-[10px] text-muted-foreground">{records.toLocaleString()} rows · {columns} columns</span></div></div>
        </aside>
      </div>


    </div>

    <Dialog.Root open={generationOpen} onOpenChange={setGenerationOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-slate-950/40 backdrop-blur-[2px]" />
        <Dialog.Content aria-describedby="pdf-generation-dialog-description" className="docbit-sheet-above-nav docbit-sheet-centered fixed inset-x-0 bottom-0 z-[80] flex max-h-[min(92dvh,42rem)] flex-col overflow-hidden rounded-t-2xl border border-b-0 border-border bg-card shadow-2xl outline-none md:inset-x-1/2 md:top-1/2 md:bottom-auto md:w-[min(440px,calc(100vw-2rem))] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl md:border-b">
          <div className="docbit-sheet-header flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-4">
            <div><Dialog.Title className="text-base font-semibold text-foreground">Prepare your PDF</Dialog.Title><Dialog.Description id="pdf-generation-dialog-description" className="mt-1 text-xs text-muted-foreground">Choose a filename and page setup before downloading.</Dialog.Description></div>
            <Dialog.Close asChild><button type="button" aria-label="Close PDF setup" className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><X size={17}/></button></Dialog.Close>
          </div>
          <div className="grid min-h-0 grid-cols-1 gap-3 overflow-y-auto overscroll-contain p-4">
            <label className="grid min-w-0 gap-1.5 text-sm sm:col-span-2"><span className="font-medium text-foreground">Filename</span><span className="flex h-10 min-w-0 items-center overflow-hidden rounded-xl border border-border bg-background focus-within:border-ring focus-within:ring-1 focus-within:ring-ring"><input autoFocus value={outputFilename} onChange={(event) => setOutputFilename(event.target.value.replace(/\.pdf$/i, "").slice(0, 120))} aria-label="PDF filename" className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm text-foreground outline-none"/><span className="px-3 text-xs text-muted-foreground">.pdf</span></span></label>
            <PdfSetupChoice id="pdf-page-size" label="Page size" value={[outputPaper, outputOrientation].join("-")} options={[["a4-auto", "A4 · Auto fit"], ["a4-portrait", "A4 · Portrait"], ["a4-landscape", "A4 · Landscape"], ["letter-auto", "Letter · Auto fit"], ["letter-portrait", "Letter · Portrait"], ["letter-landscape", "Letter · Landscape"]]} open={openChoice === "size"} onOpenChange={(open) => setOpenChoice(open ? "size" : null)} onChange={(value) => { const [paper, orientation] = value.split("-") as ["a4" | "letter", "auto" | "portrait" | "landscape"]; setOutputPaper(paper); setOutputOrientation(orientation); }} />
            <PdfSetupChoice id="pdf-page-margins" label="Page margins" value={outputMargin} options={[["narrow", "Compact"], ["standard", "Standard"], ["wide", "Wide"]]} open={openChoice === "margins"} onOpenChange={(open) => setOpenChoice(open ? "margins" : null)} onChange={(value) => setOutputMargin(value as "narrow" | "standard" | "wide")} />
            <label className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2 text-sm sm:col-span-2"><span><span className="block font-medium text-foreground">Generated date</span><span className="block text-[11px] text-muted-foreground">Show the PDF creation date in the report.</span></span><input type="checkbox" checked={outputShowDate} onChange={(event) => setOutputShowDate(event.target.checked)} aria-label="Include generated date" className="size-4 shrink-0 accent-primary"/></label>
          </div>
          <div className="flex shrink-0 gap-2 border-t border-border p-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:p-5">
            <Dialog.Close asChild><button type="button" className="h-11 flex-1 rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:bg-muted">Cancel</button></Dialog.Close>
            <Button onClick={() => { const settings: Partial<ReportConfig> = { paper: outputPaper, orientation: outputOrientation, pageMargin: outputMargin, showDate: outputShowDate }; updateReport(settings); setGenerationOpen(false); void download(outputFilename, settings); }} disabled={busy || !ready} className="h-11 flex-1"><Download size={16}/>{busy ? "Generating…" : "Generate PDF"}</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>

  </main>;
}
