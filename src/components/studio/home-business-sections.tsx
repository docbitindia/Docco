import { AdUnit } from "./ad-unit";
import { ArrowRight, ChevronDown, FileCheck2, ListFilter, Table2, Wand2 } from "lucide-react";
import { navigateToPage } from "./static-pages";

const stages = [
  { icon: Table2, title: "Structure your data", text: "Rename and reorder columns, edit records, and select the fields your audience needs.", output: "A consistent dataset" },
  { icon: Wand2, title: "Improve data quality", text: "Review missing values, duplicates, and inconsistent formats. Preview changes and undo edits.", output: "Reviewed records" },
  { icon: ListFilter, title: "Organize the analysis", text: "Filter and sort records, group related entries, and calculate subtotals for key measures.", output: "A focused view" },
  { icon: FileCheck2, title: "Generate PDF", text: "Set the title, branding, and page layout to generate a professional PDF report.", output: "A shareable deliverable" },
];

const faqs = [
  {
    question: "What is DocBit?",
    answer: "DocBit is a browser-based workspace for preparing spreadsheet and structured data, then turning it into professional PDF reports.",
  },
  {
    question: "Which file formats can I use?",
    answer: "You can import Excel workbooks (XLSX, XLS and XLSM), CSV, TSV and JSON files.",
  },
  {
    question: "Can I edit my data before creating a PDF?",
    answer: "Yes. You can edit cells, rename and reorder columns, filter and sort records, group data, and calculate values before generating your report.",
  },
  {
    question: "Can I customize the PDF report?",
    answer: "Yes. You can configure report titles, subtitles, summary cards, organization branding and page layout, then review the live PDF preview before downloading.",
  },
  {
    question: "Are my files uploaded to a server?",
    answer: "DocBit processes your imported files in your browser. Your source file is not uploaded to a DocBit server for conversion.",
  },
  {
    question: "Do I need an account?",
    answer: "No account is required to start using the current beta version.",
  },
  {
    question: "Is DocBit free to try?",
    answer: "Yes. The beta version is currently available to try for free. Availability and limits may change as the product develops.",
  },
];

export function HomeBusinessSections() {

  return <div className="mx-auto w-full max-w-6xl">
    <section aria-labelledby="workflow-title" className="mt-12 py-8 sm:mt-16 sm:py-12">
      <div className="grid gap-3 md:grid-cols-[1fr_0.8fr] md:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.15em] text-primary">From source to report</p>
          <h2 id="workflow-title" className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">A complete data preparation workflow</h2>
        </div>
        <p className="max-w-lg text-sm leading-6 text-muted-foreground">Move from an imported spreadsheet to a presentation-ready report while keeping your preparation settings together.</p>
      </div>
      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stages.map(({ icon: Icon, title, text, output }, index) => <article key={title} className="flex min-w-0 flex-col rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="grid size-10 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-5" /></span>
            <span className="text-xs font-semibold tabular-nums text-muted-foreground">0{index + 1}</span>
          </div>
          <h3 className="mt-4 text-base font-semibold text-foreground">{title}</h3>
          <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">{text}</p>
          <p className="mt-4 border-t border-border pt-3 text-xs font-semibold text-primary">{output}</p>
        </article>)}
      </div>
    </section>
    <AdUnit />
    <section aria-labelledby="teams-title" className="relative left-1/2 my-8 w-screen -translate-x-1/2 overflow-hidden bg-[linear-gradient(125deg,#082f59_0%,#075985_52%,#0b4f86_100%)] py-14 sm:my-12 sm:py-20">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="absolute -left-28 -top-40 size-[28rem] rounded-full border border-white/10" />
        <div className="absolute -left-12 -top-24 size-[20rem] rounded-full border border-white/10" />
        <div className="absolute -bottom-56 -right-24 size-[34rem] rounded-full border border-white/10" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_15%_15%,rgba(56,189,248,0.25),transparent_42%),radial-gradient(ellipse_at_90%_85%,rgba(96,165,250,0.22),transparent_38%)]" />
      </div>
      <div className="relative mx-auto grid w-full max-w-6xl gap-8 px-5 sm:px-8 md:grid-cols-[0.9fr_1.1fr] md:items-center lg:px-0">
        <div className="max-w-xl">
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-sky-200">Business applications</p>
          <h2 id="teams-title" className="mt-3 text-3xl font-semibold tracking-tight text-white sm:text-4xl">Built for recurring business reports</h2>
          <p className="mt-4 max-w-md text-base leading-7 text-blue-100/85">Prepare operational, administrative, and analytical data for the people who need to review it.</p>
          <button type="button" onClick={() => navigateToPage("features")} className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white shadow-sm backdrop-blur transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-sky-900">Explore features <ArrowRight className="size-4" /></button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-1">
          {[
            ["01", "Operations", "Group service requests by team and status for periodic reviews."],
            ["02", "Finance & administration", "Organize transaction lists and prepare categorized summaries."],
            ["03", "Reporting teams", "Turn cleaned datasets into branded documents for stakeholders."],
          ].map(([number, title, text]) => <article key={title} className="rounded-xl border border-white/15 bg-white/[0.08] p-4 shadow-sm backdrop-blur-sm sm:p-5">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 text-xs font-semibold tracking-wider text-sky-200">{number}</span>
              <div>
                <h3 className="font-semibold text-white">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-blue-100/80">{text}</p>
              </div>
            </div>
          </article>)}
        </div>
      </div>
    </section>

    <section aria-labelledby="faq-title" className="py-10 sm:py-14">
      <div className="mx-auto max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[.15em] text-primary">Frequently asked questions</p>
        <h2 id="faq-title" className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">A few things you might want to know</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">Learn how DocBit works before you start preparing your first report.</p>
        <div className="mt-7 divide-y divide-border border-y border-border">
          {faqs.map(({ question, answer }, index) => <details key={question} className="group py-0" open={index === 0}>
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-sm font-semibold text-foreground marker:content-none [&::-webkit-details-marker]:hidden">
              <span>{question}</span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <p className="max-w-2xl pb-4 pr-8 text-sm leading-6 text-muted-foreground">{answer}</p>
          </details>)}
        </div>
      </div>
    </section>


  </div>;
}
