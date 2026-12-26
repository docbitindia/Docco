import type { ProcessResult, ReportConfig } from "../types.ts";
import type { ReportModel } from "../report-model.ts";
import type { RowInput } from "jspdf-autotable";
import { formatCell } from "../format.ts";
import { formatRowNumber, pdfRowNumberColumnWidth } from "../row-number.ts";
import { formatMetric } from "../process.ts";
import { drawFooter } from "./footer.ts";
import { drawHeader, drawRunningHeader } from "./header.ts";
import { BRAND, brandAccent } from "./brand.ts";
import { hexToRgb } from "./colors.ts";
import { assertValidPdfArtifact } from "./artifact.ts";
import { registerPdfFonts } from "./fonts.ts";
import { buildTypeScale } from "./typography.ts";
import { createPdfLayout, planColumnBands, proportionalColumnWidths, resolvePdfMargin, resolvePdfOrientation, resolvePdfPageWidth, type PdfLayout } from "./layout.ts";

type PdfDoc = import("jspdf").jsPDF;
type PdfFont = "Lato" | "helvetica";

/** Breathing room reserved above the footer rule so the last data row never
 *  sits hard against the bottom hairline. */
const FOOTER_GAP = 12;

type Flow = {
  doc: PdfDoc;
  report: ReportConfig;
  font: PdfFont;
  pageWidth: number;
  pageHeight: number;
  layout: PdfLayout;
  headerOn: boolean;
  repeatFullHeader: boolean;
  recordCount: number;
  y: number;
  pageTop: number;
};

/**
 * Plain continuation pages (no header block) start content at the page's
 * uniform padding, identical to the left/right/bottom insets.
 */
function plainPageTop(layout: PdfLayout): number {
  return layout.marginX;
}

function flowLimit(flow: Flow): number {
  return flow.pageHeight - flow.layout.bottom - FOOTER_GAP;
}

function continuationTop(flow: Flow): number {
  if (flow.repeatFullHeader) {
    return drawHeader(flow.doc, flow.report, flow.pageWidth, true, flow.font, flow.layout.marginX, flow.recordCount);
  }
  if (flow.headerOn) return drawRunningHeader(flow.doc, flow.report, flow.pageWidth, flow.font, flow.layout.marginX);
  return plainPageTop(flow.layout);
}

function flowNewPage(flow: Flow) {
  flow.doc.addPage();
  flow.y = continuationTop(flow);
  flow.pageTop = flow.y;
}

function flowEnsure(flow: Flow, height: number) {
  if (flow.y + height > flowLimit(flow) && flow.y > flow.pageTop) flowNewPage(flow);
}

function flowGap(flow: Flow, gap: number) {
  if (flow.y > flow.pageTop) flow.y += gap;
}

function sectionEnabled(model: ReportModel | undefined, kind: ReportModel["sections"][number]["kind"], fallback: boolean): boolean {
  return model ? model.sections.some((section) => section.kind === kind && section.enabled) : fallback;
}

function estimateColumnWeight(result: ProcessResult, column: (typeof result.included)[number]): number {
  const samples = result.rows.slice(0, 120).map((row) => formatCell(row.cells[column.id] ?? null, column));
  const lengths = samples.filter(Boolean).map((value) => value.length).sort((a, b) => a - b);
  const p85 = lengths.length ? lengths[Math.floor((lengths.length - 1) * 0.85)] ?? 0 : 0;
  return Math.max(9, Math.min(36, Math.max(column.name.length, p85)));
}

type RowMeta =
  | { kind: "group" }
  | { kind: "separator" }
  | { kind: "row"; n: number }
  | { kind: "total"; variant: "sub" | "grand"; label: string };

/** Height reserved at the top of a total block for its label band (points). */
const TOTAL_LABEL_BAND = 17;

function mixWithWhite(rgb: [number, number, number], amount: number): [number, number, number] {
  return [0, 1, 2].map((i) => Math.round(rgb[i]! + (255 - rgb[i]!) * amount)) as [number, number, number];
}

function buildTableBody(
  result: ProcessResult,
  report: ReportConfig,
  model: ReportModel | undefined,
  columns: (typeof result.included),
  showIndex: boolean,
  baseFontSize: number,
): { body: RowInput[]; meta: RowMeta[] } {
  const modelRows = new Map((model?.rows ?? []).map((row) => [row.id, row]));
  const headLength = columns.length + (showIndex ? 1 : 0);
  const body: RowInput[] = [];
  const meta: RowMeta[] = [];

  for (const item of (model?.view ?? result.view)) {
    if (item.kind === "group") {
      meta.push({ kind: "group" });
      body.push([{
        content: `${"  ".repeat(item.depth)}${item.label}  (${item.count.toLocaleString("en-US")})`,
        colSpan: headLength,
        styles: {
          fillColor: hexToRgb(report.groupBg),
          textColor: hexToRgb(report.groupFg),
          fontStyle: "bold",
          halign: "left",
        },
      }]);
      continue;
    }

    if (item.kind === "separator") {
      // Structural breathing space between sibling groups: no fill, no borders.
      meta.push({ kind: "separator" });
      body.push([{
        content: "",
        colSpan: headLength,
        styles: { fillColor: [255, 255, 255], lineWidth: 0, cellPadding: 0, minCellHeight: 9 },
      }]);
      continue;
    }

    if (item.kind === "total") {
      // ONE indivisible table row. The label band is painted into the top of
      // the row after all cells are drawn (see didDrawCell), so a label can
      // never be stranded on a different page from its values.
      meta.push({ kind: "total", variant: item.variant, label: item.label });
      const bandColor = hexToRgb(item.variant === "grand" ? report.grandBg : report.totalBg);
      const valueFill = mixWithWhite(bandColor as [number, number, number], item.variant === "grand" ? 0.88 : 0.9);
      const valueRow: RowInput = [];
      const cellStyles = (halign: "left" | "center" | "right") => ({
        fillColor: valueFill,
        textColor: hexToRgb(report.totalFg),
        fontStyle: "bold" as const,
        halign,
        valign: "bottom" as const,
        cellPadding: { top: TOTAL_LABEL_BAND + 2, right: 5, bottom: 4, left: 5 },
        minCellHeight: TOTAL_LABEL_BAND + Math.round(baseFontSize * 1.2) + 8,
        lineWidth: { top: 0, right: 0.25, bottom: 0.4, left: 0.25 },
        lineColor: hexToRgb(report.borderColor),
      });
      if (showIndex) valueRow.push({ content: "", styles: cellStyles("right") });
      for (const column of columns) {
        const metric = item.metrics.find((entry) => entry.columnId === column.id);
        valueRow.push({ content: metric ? formatMetric(metric, result.columns) : "", styles: cellStyles(column.align) });
      }
      body.push(valueRow);
      continue;
    }

    meta.push({ kind: "row", n: item.n });
    const source = modelRows.get(item.row.id)?.cells ?? item.row.cells;
    const cells: RowInput = columns.map((column) => source[column.id] ?? formatCell(item.row.cells[column.id] ?? null, column));
    if (showIndex) cells.unshift(formatRowNumber(item.n));
    body.push(cells);
  }

  return { body, meta };
}

type PdfLinkTarget = { kind: "url" | "email" | "phone"; href: string };

/** Conservative whole-cell link detection; numeric identifiers are never treated as phone numbers. */
export function detectSafePdfLink(value: string): PdfLinkTarget | null {
  const text = value.trim();
  if (!text || text.length > 2048 || /\n/.test(text)) return null;
  if (/^(?:https?:\/\/|www\.)/i.test(text)) {
    try { const parsed = new URL(/^www\./i.test(text) ? `https://${text}` : text);
      if ((parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.hostname.includes(".") && !parsed.username && !parsed.password) return { kind: "url", href: parsed.toString() };
    } catch { return null; }
  }
  if (/^[A-Z0-9.!#$%&'*+\/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+$/i.test(text)) return { kind: "email", href: `mailto:${text}` };
  const digits = text.replace(/\D/g, "");
  if (digits.length >= 7 && digits.length <= 15 && /^[+()\d .-]+$/.test(text) && /[+() .]/.test(text) && !/^0+$/.test(digits)) return { kind: "phone", href: `tel:${text.replace(/[^+\d]/g, "")}` };
  return null;
}

export type RenderedPdf = {
  blob: Blob;
  pages: number;
  pageWidth: number;
  pageHeight: number;
  orientation: "portrait" | "landscape";
  /** Number of horizontal column sections when the "sections" wide layout was used. */
  columnSections: number;
};

export async function renderPdf(result: ProcessResult, report: ReportConfig, model?: ReportModel): Promise<Blob> {
  return (await renderPdfDocument(result, report, model)).blob;
}

export async function renderPdfDocument(result: ProcessResult, report: ReportConfig, model?: ReportModel): Promise<RenderedPdf> {
  if (!result.included.length) throw new Error("Cannot generate a PDF because no columns are included.");
  if (!result.rows.length) throw new Error("Cannot generate a PDF because the current dataset contains no records.");
  const columns = (model?.columns?.length
    ? model.columns.map((item) => result.included.find((column) => column.id === item.id)).filter((column): column is (typeof result.included)[number] => Boolean(column))
    : result.included);
  const sampleColumns = columns.map((column) => ({
    name: column.name,
    values: result.rows.slice(0, 100).map((row) => formatCell(row.cells[column.id] ?? null, column)),
  }));
  // One shared margin calculation (also used by the in-app preview and layout).
  const margin = resolvePdfMargin(report.pageMargin);
  const orientation = resolvePdfOrientation(report.orientation, sampleColumns, report.paper, report.fontSize, margin);
  // Wide datasets automatically use a custom-width page; no user-facing layout switch.
  const sectioned = false;
  const standardWidth = report.paper === "letter" ? (orientation === "landscape" ? 792 : 612) : (orientation === "landscape" ? 841.89 : 595.28);
  const pageWidth = sectioned || report.orientation === "portrait"
    ? (report.orientation === "portrait" ? (report.paper === "letter" ? 612 : 595.28) : standardWidth)
    : resolvePdfPageWidth(sampleColumns, report.paper, orientation, report.fontSize, margin);
  const standardHeight = report.paper === "letter" ? 612 : 595.28;
  const pageHeight = orientation === "portrait" ? (report.paper === "letter" ? 792 : 841.89) : standardHeight;
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation, unit: "pt", format: [pageWidth, pageHeight], compress: true });
  const embeddedFonts = await registerPdfFonts(doc);
  const font: PdfFont = embeddedFonts ? "Lato" : "helvetica";
  const actualPageWidth = doc.internal.pageSize.getWidth();
  const actualPageHeight = doc.internal.pageSize.getHeight();

  doc.setProperties({
    title: model?.metadata.title || report.title.trim() || "Data report",
    subject: (report.brandingDescription || "").slice(0, 60),
    author: report.organizationName.trim() || "DocBit",
    creator: "DocBit",
    keywords: `data report, analytics, DocBit, ${model?.templateId ?? "custom"}`,
  });

  const headerOn = sectionEnabled(model, "header", report.includeHeader);
  const repeatFullHeader = headerOn && (report.headerPages ?? "first") === "all";
  const layout = createPdfLayout(pageWidth, pageHeight, report, 0);
  const flow: Flow = {
    doc, report, font, pageWidth, pageHeight, layout, headerOn, repeatFullHeader,
    recordCount: result.rows.length, y: 0, pageTop: 0,
  };

  flow.y = headerOn
    ? drawHeader(doc, report, actualPageWidth, true, font, layout.marginX, result.rows.length)
    : plainPageTop(layout);
  flow.pageTop = flow.y;

  // Report metadata cards are the only KPI-like summary; no separate KPI band.
  const scale = buildTypeScale(report.fontSize);
  const showIndex = report.rowNumbers;
  if (report.showRecordCount) {
    flowGap(flow, 2);
    flowEnsure(flow, 18);
    doc.setFont(font, "normal");
    doc.setFontSize(scale.base);
    doc.setTextColor(...BRAND.slate);
    doc.text(`${result.rows.length.toLocaleString("en-US")} records`, layout.marginX, flow.y + scale.base * 0.85);
    flow.y += Math.round(scale.base * 1.9);
  }
  const tableFontSize = scale.base;
  const view = model?.view ?? result.view;
  const maxRowNumber = view.reduce((max, item) => (item.kind === "row" ? Math.max(max, item.n) : max), 0);
  const cellPadding = report.density === "compact" ? 3.1 : 4.8;
  const indexWidth = showIndex ? pdfRowNumberColumnWidth(maxRowNumber, tableFontSize, cellPadding) : 0;

  // Very wide tables can be split into column sections on standard paper. The
  // first (identifier) column repeats in each section; record order is shared.
  const bands: (typeof columns)[] = sectioned
    ? planColumnBands(columns, layout.contentWidth - indexWidth)
    : [columns];

  const drawTable = (bandColumns: typeof columns, startY: number) => {
    const tableColumns = [...(showIndex ? [null] : []), ...bandColumns];
    // The index column gets an exact compact width that grows with the largest
    // printed row number; the remaining columns share the rest of the width.
    const weights = bandColumns.map((column) => estimateColumnWeight(result, column));
    const dataWidths = proportionalColumnWidths(weights, layout.contentWidth - indexWidth);
    const cellWidths = showIndex ? [indexWidth, ...dataWidths] : dataWidths;
    const head = [[...(showIndex ? ["#"] : []), ...bandColumns.map((column) => column.name)]];
    const { body, meta } = buildTableBody(result, report, model, bandColumns, showIndex, tableFontSize);
    const lastColumnIndex = tableColumns.length - 1;
    const bandBg = hexToRgb(report.bandBg);
    // Page on which each body row was drawn; lets a separator that wrapped onto
    // the top of a new page collapse instead of leaving a stray gap.
    const rowPage = new Map<number, number>();
    autoTable(doc, {
      head,
      body,
      startY,
      margin: { top: startY, right: layout.marginX, bottom: layout.bottom + FOOTER_GAP, left: layout.marginX },
      showHead: report.repeatHeader ? "everyPage" : "firstPage",
      rowPageBreak: "avoid",
      styles: {
        font,
        fontSize: tableFontSize,
        cellPadding,
        overflow: report.wrap ? "linebreak" : "ellipsize",
        textColor: [40, 48, 58],
        lineColor: [225, 231, 239],
        lineWidth: report.border ? 0.35 : 0,
        valign: "middle",
        minCellHeight: report.density === "compact" ? 15 : 18,
      },
      headStyles: {
        font,
        fillColor: [28, 55, 91],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        lineColor: [28, 55, 91],
        lineWidth: 0.35,
        cellPadding: report.density === "compact" ? 4.5 : 6.5,
      },
      columnStyles: Object.fromEntries(cellWidths.map((cellWidth, index) => {
        const column = tableColumns[index];
        return [index, {
          cellWidth,
          halign: showIndex && index === 0 ? "right" : column?.align ?? "left",
          overflow: showIndex && index === 0 ? "ellipsize" : report.wrap ? "linebreak" : "ellipsize",
        }];
      })),
      didParseCell: (data) => {
        const info = data.section === "body" ? meta[data.row.index] : undefined;
        // Banding follows data-row numbers (same as the workspace), so group
        // headings, totals and separators never shift the stripe pattern.
        if (info?.kind === "row") {
          data.cell.styles.fillColor = report.band && info.n % 2 === 0 ? bandBg : [255, 255, 255];
        }
        // Row-number column design: a uniform mist rail with muted, right-aligned
        // numerals and a hairline separator — distinct from banded data cells.
        if (!showIndex || data.column.index !== 0) return;
        if (data.section === "body") {
          if (info?.kind !== "row") return;
          data.cell.styles.fillColor = BRAND.mist;
          data.cell.styles.textColor = BRAND.slate;
          data.cell.styles.halign = "right";
          data.cell.styles.lineWidth = { top: 0, right: 0.35, bottom: 0, left: 0 };
          data.cell.styles.lineColor = [225, 231, 239];
        } else if (data.section === "head") {
          data.cell.styles.halign = "right";
        }
      },
      willDrawCell: (data) => {
        if (data.section !== "body") return;
        const index = data.row.index;
        rowPage.set(index, data.pageNumber);
        if (meta[index]?.kind === "separator" && index > 0 && rowPage.get(index - 1) !== data.pageNumber) {
          data.row.height = 0;
          data.cell.height = 0;
          return false;
        }
      },
      didDrawCell: (data) => {
        if (data.section !== "body") return;
        const info = meta[data.row.index];
        if (info?.kind === "total" && data.column.index === lastColumnIndex) {
          // Paint the label band over the full row width, after every cell fill.
          const left = layout.marginX;
          const width = data.cell.x + data.cell.width - left;
          const bandFill = hexToRgb(info.variant === "grand" ? report.grandBg : report.totalBg);
          const bandText = hexToRgb(info.variant === "grand" ? report.grandFg : report.totalFg);
          doc.setFillColor(...bandFill);
          doc.rect(left, data.cell.y, width, TOTAL_LABEL_BAND, "F");
          doc.setFont(font, "bold");
          doc.setFontSize(tableFontSize);
          doc.setTextColor(...bandText);
          const text = String(doc.splitTextToSize(info.label, Math.max(20, width - 12))[0] ?? "");
          doc.text(text, left + 6, data.cell.y + TOTAL_LABEL_BAND / 2 + tableFontSize * 0.34);
          return;
        }
        if (data.column.index < (showIndex ? 1 : 0) || info?.kind !== "row") return;
        const lines = Array.isArray(data.cell.text) ? data.cell.text.map(String) : [String(data.cell.text ?? "")];
        const target = detectSafePdfLink(lines.join("")) ?? detectSafePdfLink(lines.join(" "));
        if (!target || !lines.length) return;
        const padding = data.cell.styles.cellPadding;
        // jsPDF-AutoTable accepts scalar, CSS-like array [top, right, bottom, left],
        // or object padding. Narrow each shape before reading side-specific values.
        const leftPad = typeof padding === "number"
          ? padding
          : Array.isArray(padding)
            ? Number(padding[3] ?? padding[1] ?? 3)
            : Number(padding?.left ?? padding?.horizontal ?? 3);
        const rightPad = typeof padding === "number"
          ? padding
          : Array.isArray(padding)
            ? Number(padding[1] ?? padding[3] ?? 3)
            : Number(padding?.right ?? padding?.horizontal ?? 3);
        const fontSize = Number(data.cell.styles.fontSize ?? tableFontSize);
        const lineHeight = fontSize * 1.18;
        const totalTextHeight = lines.length * lineHeight;
        const firstBaseline = data.cell.y + (data.cell.height - totalTextHeight) / 2 + fontSize * 0.88;
        doc.setFont(data.cell.styles.font ?? font, data.cell.styles.fontStyle === "bold" ? "bold" : "normal");
        doc.setFontSize(fontSize);
        lines.forEach((line, lineIndex) => {
          const textWidth = doc.getTextWidth(line);
          const available = Math.max(0, data.cell.width - leftPad - rightPad);
          const align = data.cell.styles.halign ?? "left";
          const textX = align === "right" ? data.cell.x + data.cell.width - rightPad - textWidth : align === "center" ? data.cell.x + (data.cell.width - textWidth) / 2 : data.cell.x + leftPad;
          const textY = firstBaseline + lineIndex * lineHeight - fontSize * 0.82;
          if (textWidth > 0 && textWidth <= available + 1) doc.link(textX, textY, textWidth, lineHeight, { url: target.href });
        });
      },
      willDrawPage: (data) => {
        if (data.pageNumber > 1) {
          let nextTop = plainPageTop(layout);
          if (repeatFullHeader) {
            nextTop = drawHeader(doc, report, actualPageWidth, true, font, layout.marginX, result.rows.length);
          } else if (headerOn) {
            nextTop = drawRunningHeader(doc, report, pageWidth, font, layout.marginX);
          }
          if (data.cursor) data.cursor.y = nextTop;
        }
      },
    });
  };

  bands.forEach((bandColumns, bandIndex) => {
    if (bandIndex > 0) {
      // Each column section starts on a fresh page with the usual header treatment.
      flowNewPage(flow);
    }
    drawTable(bandColumns, flow.y);
    const lastAutoTable = (doc as PdfDoc & { lastAutoTable?: { finalY?: number } }).lastAutoTable;
    flow.y = Math.max(flow.y, lastAutoTable?.finalY ?? flow.y) + 12;
  });

  const pages = doc.getNumberOfPages();
  const generatedAt = model?.metadata.generatedAt;
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    drawFooter(doc, report, actualPageWidth, actualPageHeight, page, pages, font, layout.marginX, generatedAt);
  }
  const bytes = doc.output("arraybuffer");
  assertValidPdfArtifact(new Uint8Array(bytes), pages);
  return { blob: new Blob([bytes], { type: "application/pdf" }), pages, pageWidth: actualPageWidth, pageHeight: actualPageHeight, orientation, columnSections: bands.length };
}

export function validatePdfConfig(report: ReportConfig, result: ProcessResult): string[] {
  const warnings: string[] = [];
  if (!result.included.length) warnings.push("The report has no visible columns.");
  if (!result.rows.length) warnings.push("The report contains no records.");
  if (report.title.length > 120) warnings.push("The report title exceeds the 120-character limit.");
  if (report.subtitle.length > 600) warnings.push("The report subtitle exceeds the 600-character limit.");
  if (report.logoDataUrl && !/^data:image\/(png|jpeg);base64,/i.test(report.logoDataUrl)) warnings.push("The logo format may not render correctly.");
  if (result.rows.length > 50000) warnings.push("This is a large PDF. Generation may use substantial memory on mobile devices.");
  return warnings;
}
