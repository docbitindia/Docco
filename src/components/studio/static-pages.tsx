import { AdUnit } from "./ad-unit";
import { CONTACT_EMAIL, PublicFooter } from "./public-footer";
import { ArrowLeft, ArrowRight, FileText, Layers, Lock, Sparkles, ShieldCheck, Zap, Table2, FileChartColumn, Heart, Check, Upload, Wand2, LayoutTemplate, Download, Building2, Database, Gauge, MousePointerClick } from "lucide-react";

import { Button } from "@/components/ui/primitives";
import { navigate, parseRoute } from "@/lib/app-router";
import { cn } from "@/lib/utils";

/**
 * Static marketing/legal pages rendered inside the home shell. Routing is
 * hash-based so the single-page bundle stays one file: `#/about`, `#/features`
 * and `#/terms` open the corresponding page; anything else falls back to the
 * home desk. Each page shares one branded shell: a sticky in-page nav, a hero
 * with the brand mark, anchored sections, and a consistent footer.
 */
export type StaticPage = "about" | "features" | "terms" | "privacy" | "plans" | "feedback";

export function parsePageHash(): StaticPage | null {
  const route = parseRoute();
  return route.kind === "static" ? route.page ?? null : null;
}

export function navigateToPage(page: StaticPage | null) {
  navigate(page ? `/${page}` : "/");
}

/* --------------------------------- shell -------------------------------- */

function PageShell({ page, onBack, hero, children, sections }: {
  page: StaticPage;
  onBack: () => void;
  hero: React.ReactNode;
  children: React.ReactNode;
  sections: { id: string; label: string }[];
}) {
  return (
    <main className="marketing-page mx-auto w-full max-w-6xl pt-4 pb-[max(3rem,env(safe-area-inset-bottom))] sm:pt-6">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted">
          <ArrowLeft className="size-4" /> Back to home
        </button>

      </div>

      {hero}

      <div className="mt-10">
        <div className="min-w-0 space-y-10">{children}</div>

      </div>

      {page === "about" || page === "features" ? <AdUnit key={page} /> : null}
      <PageFooter onBack={onBack} />
    </main>
  );
}

function PageFooter({ onBack }: { onBack: () => void }) {
  return <PublicFooter onBack={onBack} />;
}

function BrandMark({ eyebrow, title, lead, leadAsHeading = false }: { eyebrow: string; title?: string; lead: string; leadAsHeading?: boolean }) {
  return (
    <header className="marketing-page-header mt-6">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-ring">{eyebrow}</p>
      {title && <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">{title}</h1>}
      {leadAsHeading ? <h1 className="mt-3 text-base leading-7 text-muted-foreground">{lead}</h1> : <p className="mt-3 text-base leading-7 text-muted-foreground">{lead}</p>}
    </header>
  );
}

function Section({ id, eyebrow, title, children }: { id: string; eyebrow?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4">
      {eyebrow ? <p className="text-[11px] font-semibold uppercase tracking-wider text-ring">{eyebrow}</p> : null}
      <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{title}</h2>
      <div className="mt-4 space-y-4 text-sm leading-6 text-muted-foreground">{children}</div>
    </section>
  );
}

function P({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("leading-7", className)}>{children}</p>;
}

function ProseCard({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">{children}</div>;
}

function StatTile({ icon: Icon, value, label }: { icon: typeof Layers; value: string; label: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <span className="grid size-9 place-items-center rounded-xl bg-blue-500/10 text-blue-700 dark:text-blue-300"><Icon className="size-[18px]" /></span>
      <p className="mt-3 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function FeatureCard({ icon: Icon, title, children }: { icon: typeof Layers; title: string; children: React.ReactNode }) {
  return (
    <div className="marketing-feature-card rounded-2xl border border-border bg-card p-5 shadow-sm transition-colors hover:border-ring/40">
      <div className="feature-illustration" aria-hidden="true">
        <span className="feature-mini-grid"><i/><i/><i/><i/><i/><i/></span>
        <span className="feature-icon"><Icon className="size-6" /></span>
      </div>
      <h3 className="mt-3 text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{children}</p>
    </div>
  );
}

function StepCard({ index, icon: Icon, title, children }: { index: number; icon: typeof Layers; title: string; children: React.ReactNode }) {
  return (
    <div className="relative rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-blue-500/10 text-blue-700 dark:text-blue-300"><Icon className="size-5" /></span>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Step {index}</span>
      </div>
      <h3 className="mt-3 text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{children}</p>
    </div>
  );
}

function ValuePill({ children }: { children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground"><Check className="size-3.5 text-emerald-600" />{children}</span>;
}

function LegalSection({ id, index, title, children }: { id: string; index: number; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex items-baseline gap-3">
        <span className="text-sm font-semibold tabular-nums text-ring">{String(index).padStart(2, "0")}</span>
        <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      </div>
      <div className="mt-3 space-y-3 text-sm leading-7 text-muted-foreground">{children}</div>
    </section>
  );
}

/* --------------------------------- About -------------------------------- */

export function AboutPage({ onBack }: { onBack: () => void }) {
  const sections = [
    { id: "what", label: "What it does" },
    { id: "why", label: "Why we built it" },
    { id: "values", label: "Our values" },
    { id: "team", label: "Team & mission" },
  ];
  return (
    <PageShell page="about" onBack={onBack} sections={sections} hero={
      <BrandMark leadAsHeading eyebrow="About DocBit" lead="Clean and organize your data, then turn it into polished, professional PDF reports — all in one place." />
    }>
      <Section id="what" title="What DocBit does">
        <ProseCard>
          <P>DocBit turns a spreadsheet, CSV, TSV or JSON file into a clean, organized dataset and a polished PDF report in a few steps. Import your file, review what DocBit found, fix missing values and duplicates, filter and sort, group and subtotal, then design and download a branded PDF — all without formulas, code or an account.</P>
          <P>Review changes in the workspace and use undo or redo as needed. Export the prepared data or generate a PDF when the report is ready.</P>
        </ProseCard>
      </Section>

      <Section id="why" eyebrow="Motivation" title="Why we built it">
        <ProseCard>
          <P>Most data tools assume you already know how to write formulas or code, and most online PDF generators upload your file to a server you do not control. DocBit closes that gap: a calm, visual workspace that anyone can use, with the privacy guarantee of in-browser processing.</P>
        </ProseCard>
      </Section>

      <Section id="values" eyebrow="Principles" title="Our values">
        <div className="grid gap-3 sm:grid-cols-3">
          <FeatureCard icon={Lock} title="Private by design"><span>Files are processed in your browser. Advertising services may collect browsing and device information.</span></FeatureCard>
          <FeatureCard icon={Zap} title="Responsive tools"><span>Review data changes and report settings as you work.</span></FeatureCard>
          <FeatureCard icon={FileChartColumn} title="Real PDF output"><span>The PDF is the exact document you previewed — same tables, totals and page breaks.</span></FeatureCard>
        </div>
      </Section>

      <Section id="team" eyebrow="People" title="The team & mission">
        <ProseCard>
          <P>Our focus is making everyday data preparation and reporting easier to understand. We continue to improve this tool around that goal.</P>
        </ProseCard>
      </Section>
    </PageShell>
  );
}

/* ------------------------------- Features ------------------------------- */

export function FeaturesPage({ onBack }: { onBack: () => void }) {
  const sections = [
    { id: "prepare", label: "Prepare" },
    { id: "arrange", label: "Arrange" },
    { id: "report", label: "Report" },
    { id: "history", label: "Review" },
  ];
  return (
    <PageShell page="features" onBack={onBack} sections={sections} hero={
      <BrandMark leadAsHeading eyebrow="Features" lead="Explore tools for importing, cleaning, organizing and reporting on structured data." />
    }>
      <Section id="prepare" title="Prepare your data">
        <div className="grid gap-3 sm:grid-cols-2">
          <FeatureCard icon={Table2} title="Import anything"><span>Open Excel workbooks (including multi-sheet files), CSV, TSV and JSON. Column types are detected automatically and can be changed with a preview.</span></FeatureCard>
          <FeatureCard icon={Sparkles} title="Clean without risk"><span>Trim, standardize case, normalize dates and phones, fill missing values and remove duplicates — every step is previewed and reversible.</span></FeatureCard>
          <FeatureCard icon={Database} title="Column management"><span>Rename, reorder, hide and retype columns. The file itself is never modified — only the workspace view of it.</span></FeatureCard>
          <FeatureCard icon={Wand2} title="Calculate fields"><span>Add a new column from values you already have using the easy builder or an advanced formula, with a live first-row preview.</span></FeatureCard>
          <FeatureCard icon={Gauge} title="Quality insights"><span>Automatic data-quality scan flags errors, inconsistencies and anomalies, with one-click jumps to the tool that fixes them.</span></FeatureCard>
        </div>
      </Section>

      <Section id="arrange" title="Arrange your records">
        <div className="grid gap-3 sm:grid-cols-2">
          <FeatureCard icon={Layers} title="Filter visually"><span>Combine conditions with match-all or match-any logic, include or exclude missing values per condition, and save filter presets.</span></FeatureCard>
          <FeatureCard icon={MousePointerClick} title="Sort on any column"><span>Natural text order, explicit blank placement, case sensitivity and a custom value order — multi-column priorities supported.</span></FeatureCard>
          <FeatureCard icon={Building2} title="Group & subtotal"><span>Organize records into nested sections by shared values, then add subtotal and grand-total rows with the aggregation you choose.</span></FeatureCard>
        </div>
      </Section>

      <Section id="report" title="Report & export">
        <div className="grid gap-3 sm:grid-cols-2">
          <FeatureCard icon={LayoutTemplate} title="Branded PDF reports"><span>Set the title, subtitle and summary cards. Customize your organization name, logo, tagline and contact links. The PDF is the exact file you previewed.</span></FeatureCard>
          <FeatureCard icon={FileText} title="Live PDF preview"><span>Preview the real generated PDF — same tables, group headings, separators, subtotals and page breaks as the download.</span></FeatureCard>
          <FeatureCard icon={Table2} title="Wide-table handling"><span>Automatically fit wide tables to a custom-width PDF page to keep all included columns together.</span></FeatureCard>
          <FeatureCard icon={Download} title="Export your data"><span>Export the prepared dataset as CSV, Excel workbook or JSON at any time, alongside the generated PDF.</span></FeatureCard>
        </div>
      </Section>

      <Section id="history" title="Review and recover changes">
        <div className="grid gap-3 sm:grid-cols-2">
          <FeatureCard icon={ShieldCheck} title="Undo and redo"><span>Review changes and use undo or redo while working with your dataset.</span></FeatureCard>
        </div>
      </Section>
    </PageShell>
  );
}

/* -------------------------------- Terms -------------------------------- */

export function TermsPage({ onBack }: { onBack: () => void }) {
  const updated = "23 December 2026";
  const sections = [
    { id: "service", label: "1 · The service" },
    { id: "data", label: "2 · Your data" },
    { id: "use", label: "3 · Acceptable use" },
    { id: "advice", label: "4 · No advice" },
    { id: "liability", label: "5 · Liability" },
    { id: "changes", label: "6 · Changes" },
    { id: "contact", label: "7 · Contact" },
  ];
  return (
    <PageShell page="terms" onBack={onBack} sections={sections} hero={
      <BrandMark eyebrow="Legal" title="Terms & Conditions" lead={`Last updated: ${updated}. By using DocBit you agree to these terms. They are short on purpose — These terms apply to the application and its services.`} />
    }>
      <div className="grid gap-3">
        <LegalSection id="service" index={1} title="The service">
          <P>DocBit is a free, browser-based application that helps you prepare structured data and generate PDF reports. It does not require an account. The application is provided “as is”, without warranty of any kind, express or implied.</P>
        </LegalSection>
        <LegalSection id="data" index={2} title="Your data stays on your device">
          <P>DocBit processes your files locally in your browser. Your imported data, datasets and generated PDFs are not uploaded to DocBit's servers. Advertising partners, when enabled, may use cookies or similar technologies for ad delivery and measurement under their own policies. DocBit can save your prepared workspace in IndexedDB in this browser so you can restore it on a later visit. This local copy remains on your device until you clear it or clear this site’s browser storage. Export important data and PDFs as backups.</P>
        </LegalSection>
        <LegalSection id="use" index={3} title="Acceptable use">
          <P>You agree to use DocBit only for lawful purposes and to respect the rights of others. You are responsible for the data you process and for ensuring you have the right to handle and share it. You must not use DocBit to process data you do not have permission to use, or in a way that would harm someone else.</P>
        </LegalSection>
        <LegalSection id="advice" index={4} title="No professional advice">
          <P>Reports generated with DocBit are produced from the data you provide and the settings you choose. They are not financial, legal, medical or professional advice. You are responsible for reviewing the output before relying on it or sharing it with others.</P>
        </LegalSection>
        <LegalSection id="liability" index={5} title="Limitation of liability">
          <P>To the maximum extent permitted by law, DocBit and its authors are not liable for any direct, indirect, incidental or consequential damages arising from the use of, or inability to use, the application, including any loss of data. You use the tool at your own risk and are encouraged to keep your own copies of important files.</P>
        </LegalSection>
        <LegalSection id="changes" index={6} title="Changes to these terms">
          <P>We may update these terms from time to time. The date above reflects the most recent revision. Continued use of DocBit after a change means you accept the updated terms. The application itself is improved continuously; features may be added, changed or removed.</P>
        </LegalSection>
        <LegalSection id="contact" index={7} title="Contact">
          <P>For questions about DocBit or these terms, email <a className="text-primary underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</P>
        </LegalSection>
      </div>
    </PageShell>
  );
}


/* ------------------------------- Privacy ------------------------------- */

export function PrivacyPage({ onBack }: { onBack: () => void }) {
  const updated = "23 December 2026";
  const sections = [
    { id: "scope", label: "About this policy" },
    { id: "files", label: "Files and local storage" },
    { id: "hosting", label: "Website operations" },
    { id: "advertising", label: "Advertising and cookies" },
    { id: "choices", label: "Your choices" },
    { id: "changes", label: "Policy updates" },
    { id: "contact", label: "Contact" },
  ];
  return (
    <PageShell page="privacy" onBack={onBack} sections={sections} hero={
      <BrandMark eyebrow="Legal" title="Privacy Policy" lead={`Last updated: ${updated}. This policy explains how DocBit handles information when you visit docbit.in and use its browser-based tools.`} />
    }>
      <div className="grid gap-3">
        <LegalSection id="scope" index={1} title="About this policy">
          <P>DocBit is a browser-based tool for preparing spreadsheet and structured data and generating PDF reports. This policy applies to the DocBit website and application at docbit.in. For privacy questions, contact us at <a className="text-primary underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</P>
          <P>DocBit does not require an account for the current file-preparation workflow.</P>
        </LegalSection>
        <LegalSection id="files" index={2} title="Your files and information stored in your browser">
          <P>When you select a spreadsheet or data file, DocBit reads and processes it in your browser. In the normal file-preparation workflow, the file contents and generated reports are not uploaded to DocBit application servers.</P>
          <P>To support restoring your work, DocBit can save the prepared workspace and report settings in IndexedDB in your browser. Your theme preference may be stored in local storage. These are browser-local stores on the device and browser you use; they are not a DocBit cloud account or cross-device sync service. The saved workspace remains until you clear it in the application where available, or clear the site's browser storage. Export important work as a separate backup.</P>
          <P>Your browser and device settings determine whether local storage is available and how long it is retained. Private browsing modes, storage limits, browser cleanup, or device failure can remove or prevent access to locally saved work.</P>
        </LegalSection>
        <LegalSection id="hosting" index={3} title="Website hosting and security">
          <P>DocBit is delivered through website hosting and content-delivery infrastructure. When you request a page, those providers and network services may process technical request information such as your IP address, requested URL, date and time, browser or device information, and security or diagnostic logs to deliver the website, protect the service, and investigate abuse or errors. These operational records are handled by the relevant infrastructure providers under their own terms and privacy practices.</P>
        </LegalSection>
        <LegalSection id="advertising" index={4} title="Google AdSense, advertising cookies and third parties">
          <P>DocBit may display advertisements provided by Google AdSense. Google and other advertising technology providers or third-party vendors involved in ad delivery and measurement may use cookies, web beacons, IP addresses, browser or device identifiers, and similar technologies when ads are requested or displayed.</P>
          <P>These technologies may be used to deliver and measure advertisements, limit how often an advertisement is shown, detect invalid activity, and, where permitted by your settings and applicable requirements, personalize ads based on visits to this or other websites. Third parties may place and read cookies in your browser or use web beacons and IP addresses as a result of ad serving on DocBit.</P>
          <P>Learn <a className="text-primary underline" href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer">how Google uses information from sites or apps that use its services</a>. You can manage Google's personalized advertising preferences through <a className="text-primary underline" href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer">Google Ads Settings</a>. You can also visit <a className="text-primary underline" href="https://www.aboutads.info/choices/" target="_blank" rel="noopener noreferrer">YourAdChoices</a> for information about interest-based advertising choices.</P>
          <P>The advertising technology providers that may participate can depend on the ad products, account settings, location, and consent choices in effect. Google publishes information about <a className="text-primary underline" href="https://support.google.com/adsense/answer/9012903" target="_blank" rel="noopener noreferrer">AdSense ad technology partners</a>. Their list can change over time.</P>
        </LegalSection>
        <LegalSection id="choices" index={5} title="Cookies, consent and your choices">
          <P>You can manage or clear cookies and site storage through your browser settings. Blocking cookies or advertising scripts may affect whether advertisements appear, but should not prevent the core local file-processing features from working.</P>
          <P>Ad personalization and measurement are subject to your choices and applicable requirements. Where Google requires a consent management platform for ads served to visitors in a particular region, DocBit's publisher configuration must use a Google-certified CMP integrated with the IAB Transparency and Consent Framework as required by Google. Consent messages and available choices may vary by region and advertising configuration.</P>
        </LegalSection>
        <LegalSection id="changes" index={6} title="Changes to this policy">
          <P>We may update this policy when DocBit's features, advertising setup, service providers, or legal requirements change. The date at the top indicates when this page was last revised. Please review this page periodically.</P>
        </LegalSection>
        <LegalSection id="contact" index={7} title="Contact">
          <P>For questions about this policy or DocBit's privacy practices, email <a className="text-primary underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</P>
        </LegalSection>
      </div>
    </PageShell>
  );
}


/* ------------------------------ Feedback ------------------------------ */

const FEEDBACK_FORM_EMBED_URL = "https://docs.google.com/forms/d/e/1FAIpQLSdwzNBhThdsV-VKPV2tZG4YRXCn8U35S1hZ4HxoalAD20oz_g/viewform?embedded=true";

export function FeedbackPage({ onBack }: { onBack: () => void }) {
  return (
    <PageShell page="feedback" onBack={onBack} sections={[]} hero={
      <BrandMark eyebrow="Help us improve" title="Share your feedback" lead="Found something we can improve? Tell us what worked, what didn't, or what you'd like to see next in DocBit." />
    }>
      <iframe
        title="DocBit feedback form"
        src={FEEDBACK_FORM_EMBED_URL}
        className="block min-h-[1050px] w-full bg-background sm:min-h-[1000px]"
        frameBorder="0"
        marginHeight={0}
        marginWidth={0}
        loading="lazy"
        referrerPolicy="strict-origin-when-cross-origin"
      >Loading feedback form…</iframe>
      <p className="text-center text-xs text-muted-foreground">Your feedback helps us make DocBit more useful. Thank you for taking the time to share it.</p>
    </PageShell>
  );
}
