import * as Dialog from "@radix-ui/react-dialog";
import {
  Check,
  ArrowRight,
  Building2,
  FileCheck2,
  FileSpreadsheet,
  MessageSquareText,
  Lock,
  Upload,
  Sparkles,
  Table2,
  Menu as MenuIcon,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type DragEvent } from "react";

import { Button } from "@/components/ui/primitives";
import { InstallBanner } from "@/components/studio/install-banner";
import { collectIssues, processDataset } from "@/lib/docbit";
import type { Dataset } from "@/lib/docbit/types.ts";
import { MAX_UPLOAD_LABEL } from "@/lib/docbit/limits.ts";
import { cn } from "@/lib/utils";
import { useStudio } from "@/store/studio";

const DataGrid = lazy(() => import("./grid").then(m => ({ default: m.DataGrid })));
const ArrangePanel = lazy(() => import("./inspector").then(m => ({ default: m.ArrangePanel })));
const CalculatePanel = lazy(() => import("./inspector").then(m => ({ default: m.CalculatePanel })));
import { useIssues, useProcessed, useProcessingBridge } from "./use-processed";
import { setSavedCells } from "./autosave";
import { ProcessingBanner } from "./processing-banner";
import { ThemeToggle } from "./theme-toggle";
import { WorkspaceHeader } from "./workspace-header";
import { WorkspaceNavigation } from "./workspace-navigation";
import { HomeBusinessSections } from "./home-business-sections";
import { HeroBackdrop, HeroHeadline, HeroVisual } from "./hero-visual";
import { PublicFooter } from "./public-footer";
import { BetaNotice } from "./beta-notice";
const CleanPanel = lazy(() => import("./clean-panel").then(m => ({ default: m.CleanPanel })));
import { ToastViewport, showToast } from "./toast";
const PdfQuickPanel = lazy(() => import("./pdf-quick-panel").then((module) => ({ default: module.PdfQuickPanel })));
import { AboutPage, FeaturesPage, TermsPage, PrivacyPage, FeedbackPage, parsePageHash, navigateToPage, type StaticPage } from "./static-pages";
import { commitActiveCellBeforeNavigation } from "./cell-edit-navigation";
import { currentPath, navigate, parseRoute, subscribeRoute, workspacePath, workspaceSlug, type WorkspacePage } from "@/lib/app-router";
import { usePageSeo } from "@/lib/page-seo";

const ACCEPT = ".csv,.tsv,.xlsx,.xls,.xlsm,.json,text/csv,application/json";

const DESKTOP = "(min-width: 1024px)";

function useDesktop() {
  return useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(DESKTOP);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => window.matchMedia(DESKTOP).matches,
    () => false,
  );
}

export function DocBitApp({ initialPath = "/" }: { initialPath?: string }) {
  const pathname = useSyncExternalStore(subscribeRoute, currentPath, () => initialPath);
  usePageSeo(pathname);
  const route = parseRoute(pathname);
  const phase = useStudio((s) => s.phase);
  const dataset = useStudio((s) => s.dataset);
  const wasStudio = useRef(phase === "studio");
  // Keep the original rows in memory for edit highlighting during this session.
  useEffect(() => useStudio.subscribe((state, previous) => {
    if (state.workspaceId !== previous.workspaceId || Boolean(state.dataset) !== Boolean(previous.dataset)) {
      setSavedCells(state.dataset ? state : null);
    }
  }), []);

  useEffect(() => {
    const state = useStudio.getState();
    const enteredStudio = !wasStudio.current && phase === "studio";
    wasStudio.current = phase === "studio";
    if (state.phase !== "studio" || !state.dataset) return;
    if (route.kind === "workspace") {
      const canonical = workspacePath(state.dataset.meta.fileName, route.slug === workspaceSlug(state.dataset.meta.fileName) ? route.page : "edit");
      if (pathname !== canonical) navigate(canonical, { replace: true });
    } else if (route.kind === "home" && enteredStudio) {
      navigate(workspacePath(state.dataset.meta.fileName, "edit"));
    }
  }, [pathname, phase, dataset]);


  // A file dropped outside the drop zone must never navigate the tab away.
  useEffect(() => {
    const stop = (event: globalThis.DragEvent) => event.preventDefault();
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  if (route.kind === "home" || route.kind === "static" || phase === "desk" || !dataset) return <Desk initialPath={initialPath} />;
  return <Studio />;
}

function Desk({ initialPath = "/" }: { initialPath?: string }) {
  const busy = useStudio((s) => s.busy);
  const importError = useStudio((s) => s.importError);
  const importFile = useStudio((s) => s.importFile);
  const createBlankDataset = useStudio((s) => s.createBlankDataset);
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);

  const pathname = useSyncExternalStore(subscribeRoute, currentPath, () => initialPath);
  const route = parseRoute(pathname);
  const page: StaticPage | null = route.kind === "static" && route.page !== "plans" ? route.page ?? null : null;
  useEffect(() => {
    if (route.kind === "static" && route.page === "plans") navigateToPage(null);
    window.scrollTo({ top: 0 });
  }, [pathname]);
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const close = (event: globalThis.PointerEvent) => {
      const target = event.target as Node;
      if (!mobileMenuRef.current?.contains(target) && !mobileMenuButtonRef.current?.contains(target)) setMobileMenuOpen(false);
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") { setMobileMenuOpen(false); mobileMenuButtonRef.current?.focus(); } };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", key); };
  }, [mobileMenuOpen]);

  async function take(file: File | undefined) {
    if (!file || busy) return;
    const previousId = useStudio.getState().workspaceId;
    await importFile(file);
    const state = useStudio.getState();
    if (state.workspaceId !== previousId && state.dataset && state.phase === "studio") navigate(workspacePath(state.dataset.meta.fileName, "edit"));
  }

  function startBlankTable() {
    createBlankDataset();
    const state = useStudio.getState();
    if (state.dataset && state.phase === "studio") navigate(workspacePath(state.dataset.meta.fileName, "edit"));
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files?.[0]);
  }

  const onBackHome = () => { navigateToPage(null); setMobileMenuOpen(false); };
  const goPage = (next: StaticPage) => { navigateToPage(next); setMobileMenuOpen(false); };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="workspace-header marketing-nav relative pt-safe px-safe z-20 shrink-0 border-b border-border bg-background">
        <div className="flex min-h-14 min-w-0 items-center gap-2 px-3 py-2 sm:gap-3 sm:px-4">
          <button type="button" onClick={onBackHome} className="home-header-brand" aria-label="DocBit home">
            <img
              src="/docbit-brand/docbit-logo-transparent.png"
              alt="DocBit"
              className="desk-wordmark h-7 w-auto max-w-28 object-contain object-left"
              draggable={false}
            />
          </button>
          <div className="ml-auto flex items-center gap-2">
            <nav className="hidden items-center gap-5 text-sm text-muted-foreground md:flex" aria-label="Main navigation">
              <a href="/about" onClick={(event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); goPage("about"); } }} className={cn("hover:text-foreground", page === "about" && "text-foreground font-medium")}>About</a>
              <a href="/features" onClick={(event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); goPage("features"); } }} className={cn("hover:text-foreground", page === "features" && "text-foreground font-medium")}>Features</a>
            </nav>
            <ThemeToggle className="workspace-header-theme" />
            <button ref={mobileMenuButtonRef} type="button" className="workspace-header-icon home-mobile-menu md:hidden" aria-controls="docbit-mobile-navigation" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen((open) => !open)}>
              {mobileMenuOpen ? <X className="size-4"/> : <MenuIcon className="size-4"/>}
            </button>
          </div>
        </div>
        </header>
      <main className={cn("public-page-container mx-auto flex min-h-0 w-full flex-1 flex-col", page ? "max-w-none px-4 pt-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-7 sm:pt-6 lg:px-10" : "max-w-none px-4 pt-0 pb-0 sm:px-7 lg:px-10")}>
        {mobileMenuOpen ? (
          <nav ref={mobileMenuRef} id="docbit-mobile-navigation" className="fixed right-3 top-[calc(3.5rem+env(safe-area-inset-top))] z-50 flex w-48 flex-col gap-1 rounded-xl border border-border bg-popover p-2 text-sm text-popover-foreground shadow-xl ring-1 ring-black/5 md:hidden" aria-label="Mobile navigation">
            <a href="/about" onClick={(event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); goPage("about"); } }} className={cn("rounded-lg px-3 py-2.5 text-left hover:bg-muted", page === "about" && "bg-muted font-medium text-foreground")}>About</a>
            <a href="/features" onClick={(event) => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) { event.preventDefault(); goPage("features"); } }} className={cn("rounded-lg px-3 py-2.5 text-left hover:bg-muted", page === "features" && "bg-muted font-medium text-foreground")}>Features</a>
          </nav>
        ) : null}
        <div className={cn("flex flex-1 flex-col", !page && "home-main-content -mx-4 w-[calc(100%+2rem)] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] sm:-mx-7 sm:w-[calc(100%+3.5rem)] sm:px-7 lg:-mx-10 lg:w-[calc(100%+5rem)] lg:px-10")}>
        {page === "about" ? <AboutPage onBack={onBackHome} />
          : page === "features" ? <FeaturesPage onBack={onBackHome} />
          : page === "terms" ? <TermsPage onBack={onBackHome} />
          : page === "privacy" ? <PrivacyPage onBack={onBackHome} />
          : page === "feedback" ? <FeedbackPage onBack={onBackHome} />
          : (
            <>
              {route.kind === "home" ? <InstallBanner /> : null}
              <div className="marketing-hero">
                <HeroBackdrop />
                <div className="home-hero-panel marketing-hero-grid mx-auto grid w-full max-w-6xl items-center">
                  <section className="hero-copy w-full text-center lg:text-left">
                    <p className="hero-badge inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[.13em] text-ring"><span className="hero-badge-dot size-1.5 rounded-full bg-emerald-500"/>Beta version</p>
                    <h1 className="mt-5 text-[2.4rem] font-semibold leading-[1.02] tracking-[-.045em] text-foreground sm:text-5xl lg:max-w-[15ch] lg:text-6xl">
                      <HeroHeadline />
                    </h1>
                    <p className="hero-sub mx-auto mt-4 max-w-lg text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7 lg:mx-0">
                      Edit your data, organize your records, and generate a polished PDF report.
                    </p>
                    <section
                      id="start"
                      aria-label="Upload data file"
                      className={cn("hero-upload-actions hero-rise-4", over && "is-drag-over")}
                      onDragEnter={(event) => { event.preventDefault(); setOver(true); }}
                      onDragOver={(event) => { event.preventDefault(); setOver(true); }}
                      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false); }}
                      onDrop={onDrop}
                    >
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button className="min-h-11 w-full max-w-xs sm:w-auto" onClick={() => inputRef.current?.click()} disabled={busy === "read"}>
                          <Upload className="size-4" />
                          {busy === "read" ? "Importing file…" : "Choose file"}
                        </Button>
                        <Button variant="outline" className="min-h-11 w-full max-w-xs sm:w-auto" onClick={startBlankTable} disabled={busy === "read"}>
                          <FileSpreadsheet className="size-4" />
                          Start with a blank table
                        </Button>
                      </div>
                      <input
                        ref={inputRef}
                        type="file"
                        accept={ACCEPT}
                        className="sr-only"
                        aria-label="Choose a data file"
                        onChange={(event) => { take(event.target.files?.[0]); event.target.value = ""; }}
                      />
                      <p className="mt-3 text-xs text-muted-foreground">Or drop a file here · Excel, CSV, TSV or JSON · Up to {MAX_UPLOAD_LABEL}</p>
                      {importError ? (
                        <p role="alert" className="mx-auto mt-3 max-w-xl rounded-lg bg-destructive/10 px-3 py-2.5 text-left text-sm text-destructive lg:mx-0">
                          {importError}
                        </p>
                      ) : null}
                    </section>
                  </section>
                  <section className="hero-visual-section" aria-label="How DocBit transforms data into a PDF report">
                    <HeroVisual />
                  </section>
                </div>
              </div>

              <HomeBusinessSections />
              <section aria-label="Share feedback" className="mx-auto mt-8 mb-[42px] w-full max-w-6xl overflow-hidden rounded-2xl border border-sky-200/70 bg-[linear-gradient(105deg,rgba(239,248,255,0.96),rgba(232,244,255,0.88)_58%,rgba(219,239,255,0.96))] px-4 py-4 shadow-sm dark:border-sky-900/60 dark:bg-[linear-gradient(105deg,rgba(12,35,57,0.96),rgba(13,48,76,0.92)_58%,rgba(12,58,91,0.96))] sm:mt-10 sm:mb-[50px] sm:px-5 sm:py-5">
                <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 sm:gap-4">
                  <span className="inline-flex size-11 items-center justify-center rounded-xl border border-sky-200/70 bg-white/75 text-sky-700 dark:border-sky-800 dark:bg-sky-950/70 dark:text-sky-300 sm:size-12">
                    <MessageSquareText className="size-5 sm:size-[1.35rem]" />
                  </span>
                  <div className="min-w-0 border-l border-sky-300/70 pl-3 dark:border-sky-800 sm:pl-4">
                    <h2 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 sm:text-base">Have feedback for DocBit?</h2>
                    <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-300 sm:text-sm">Share a suggestion, report an issue, or tell us what to improve.</p>
                  </div>
                  <Button className="min-h-10 shrink-0 gap-2 rounded-xl px-3 text-xs sm:min-h-11 sm:px-5 sm:text-sm" onClick={() => goPage("feedback")}>
                    Share feedback <ArrowRight className="size-4" />
                  </Button>
                </div>
              </section>
              <PublicFooter />
              <BetaNotice />
            </>
          )}
        </div>
      </main>
    </div>
  );
}

function Studio() {
  const dataset = useStudio((s) => s.dataset);
  const pathname = useSyncExternalStore(subscribeRoute, currentPath, () => "/");
  const route = parseRoute(pathname);
  const page: WorkspacePage = route.kind === "workspace" ? route.page : "edit";
  const importError = useStudio((s) => s.importError);
  const setTool = useStudio((s) => s.setTool);
  const startOver = useStudio((s) => s.startOver);
  const importFile = useStudio((s) => s.importFile);
  const setBusy = useStudio((s) => s.setBusy);
  const undoEdit = useStudio((s) => s.undoEdit);
  const redoEdit = useStudio((s) => s.redoEdit);
  const desktop = useDesktop();
  const [navigationVisible, setNavigationVisible] = useState(true);
  useProcessingBridge();
  const processed = useProcessed();
  const issues = useIssues();
  const inputRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (route.kind !== "workspace") return;
    switch (route.page) {
      case "edit": setTool("columns"); break;
      case "arrange": if (useStudio.getState().primarySection !== "organize" || useStudio.getState().organizeCategory !== "arrange") setTool("filter"); break;
      case "clean": setTool("clean"); break;
      case "calculate": setTool("formula"); break;
      case "pdf-generation": setTool("report"); break;
    }
  }, [pathname, setTool]);

  useEffect(() => {
    function onHistoryShortcut(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      event.preventDefault();
      if (event.shiftKey) redoEdit();
      else undoEdit();
    }
    function onRedoShortcut(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "y") return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      event.preventDefault();
      redoEdit();
    }
    window.addEventListener("keydown", onHistoryShortcut);
    window.addEventListener("keydown", onRedoShortcut);
    return () => {
      window.removeEventListener("keydown", onHistoryShortcut);
      window.removeEventListener("keydown", onRedoShortcut);
    };
  }, [undoEdit, redoEdit]);

  const errors = issues.filter((issue) => issue.level === "error");
  const message = notice || importError || errors[0]?.message;
  useEffect(() => {
    if (message) showToast({ message: message.length > 90 ? `${message.slice(0, 87)}…` : message, kind: "error" });
  }, [message]);

  if (!dataset || !processed) return null;

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    if (!commitActiveCellBeforeNavigation()) { event.target.value = ""; return; }
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setNotice(null);
    void importFile(file);
  }



  async function download(kind: "csv" | "xlsx" | "json") {
    const state = useStudio.getState();
    if (!state.dataset) return;
    const config = {
      filters: state.filters,
      sorts: state.sorts,
      replacements: state.replacements,
      groups: state.groups,
      totals: state.totals,
      search: state.search,
      includeStructural: state.includeStructural,
      preparation: state.preparation,
    };
    const result = processDataset(state.dataset, config);
    setNotice(null);
    setBusy("export");
    try {
      const transfer = await import("@/lib/docbit/transfer.ts");
      if (kind === "csv") {
        transfer.saveBlob(transfer.buildCsv(result), transfer.safeFilename(state.report.title || state.dataset.meta.fileName, "csv"));
      } else if (kind === "xlsx") {
        const blob = await transfer.buildXlsx(result);
        transfer.saveBlob(blob, transfer.safeFilename(state.report.title || state.dataset.meta.fileName, "xlsx"));
      } else {
        transfer.saveBlob(transfer.buildJson(result, state.dataset.meta), transfer.safeFilename(state.report.title || state.dataset.meta.fileName, "json"));
      }
      showToast("Exported successfully");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not prepare that download.");
    } finally {
      setBusy(null);
    }
  }


  const pageTitle: Record<WorkspacePage, [string, string]> = {
    edit: ["Edit", "Edit records and manage the columns in your dataset."],
    arrange: ["Arrange records", "Manage how records are filtered, ordered, grouped and summarized."],
    clean: ["Clean data", "Choose a cleaning category and review its effect before applying changes."],
    calculate: ["Calculate fields", "Create calculated columns from values already in your dataset."],
    "pdf-generation": ["PDF Generation", "Configure and generate a report from this workspace."],
  };
  const isPdf = page === "pdf-generation";
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-background">
      <ToastViewport />
      <WorkspaceHeader navigationVisible={navigationVisible} onToggleNavigation={() => setNavigationVisible((visible) => !visible)} onDownload={(kind) => { if (commitActiveCellBeforeNavigation()) void download(kind); }} />
      <ProcessingBanner />

      <div className="px-safe flex min-h-0 flex-1">
        {desktop && navigationVisible ? <WorkspaceNavigation desktop /> : null}

        <div className="workspace-content-column flex min-h-0 min-w-0 flex-1 flex-col">
          <Suspense fallback={<p role="status" className="p-6 text-sm text-muted-foreground">Loading workspace tools…</p>}>
          {page === "edit" ? <DataGrid /> : null}
          {page === "arrange" ? <RoutePage title={pageTitle.arrange[0]} subtitle={pageTitle.arrange[1]} hideHeading><ArrangePanel /></RoutePage> : null}
          {page === "clean" ? <RoutePage title={pageTitle.clean[0]} subtitle={pageTitle.clean[1]} hideHeading><CleanPanel /></RoutePage> : null}
          {page === "calculate" ? <RoutePage title={pageTitle.calculate[0]} subtitle={pageTitle.calculate[1]} hideHeading><CalculatePanel /></RoutePage> : null}
          {isPdf ? <PdfQuickPanel /> : null}
          </Suspense>
          {!desktop && navigationVisible ? <WorkspaceNavigation desktop={false} /> : null}
          {desktop ? (
            <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Lock className="size-3" aria-hidden="true" />
                Processed on this device. Your file is never uploaded or changed.
              </span>
            </footer>
          ) : null}
        </div>

      </div>

      <input ref={inputRef} type="file" accept={ACCEPT} className="sr-only" aria-label="Open another file" onChange={onFile} />
    </div>
  );
}

function RoutePage({ title, subtitle, children, hideHeading = false }: { title: string; subtitle: string; children: React.ReactNode; hideHeading?: boolean }) {
  const dataset = useStudio((state) => state.dataset);
  return <main className="min-h-0 flex-1 touch-pan-y overflow-y-auto bg-background px-4 py-5 pb-[calc(5.75rem+30px+env(safe-area-inset-bottom,0px))] sm:px-6 sm:pt-7 lg:px-8 lg:pb-8">
    <div className="mx-auto max-w-5xl">
      {!hideHeading ? <header className="workspace-page-heading mb-5 overflow-hidden rounded-2xl border border-border bg-card p-4 shadow-sm sm:mb-6 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0"><p className="text-[10px] font-bold uppercase tracking-[.17em] text-blue-700 dark:text-blue-300">Data workspace <span className="px-1 text-border">/</span> Prepare</p><h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{title}</h1><p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground sm:text-sm sm:leading-6">{subtitle}</p></div>
          {dataset ? <div className="flex shrink-0 gap-2"><span className="rounded-xl border border-border bg-background px-2.5 py-2 text-[10px] font-medium text-muted-foreground"><strong className="mr-1 text-foreground">{dataset.rows.length.toLocaleString()}</strong>rows</span><span className="rounded-xl border border-border bg-background px-2.5 py-2 text-[10px] font-medium text-muted-foreground"><strong className="mr-1 text-foreground">{dataset.columns.length.toLocaleString()}</strong>columns</span></div> : null}
        </div>
      </header> : null}
      {children}
    </div>
  </main>;
}

