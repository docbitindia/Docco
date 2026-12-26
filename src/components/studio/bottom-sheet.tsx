import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/primitives";

/**
 * Shared mobile bottom sheet.
 *
 * Behaviour contract (from the mobile usability review):
 * - Sits ABOVE the fixed mobile navigation bar, which stays visible and
 *   interactive while the sheet is open.
 * - Swipe-to-close works ONLY from the drag handle; scrolling the content
 *   never dismisses the sheet.
 * - Smooth transition with a sensible dismiss threshold and snap-back.
 * - Heading and subheading use a tight, consistent gap.
 * - Respects the safe-area insets.
 */

const DISMISS_THRESHOLD = 96;

export function BottomSheet({ open, onOpenChange, title, subtitle, children, initialHeight = "66dvh", cellEditor = false }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  initialHeight?: string;
  cellEditor?: boolean;
}) {
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<number | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayHistoryRef = useRef(false);
  const onOpenChangeRef = useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;

  const resetDrag = useCallback(() => {
    dragStart.current = null;
    setDragging(false);
    setDragOffset(0);
  }, []);

  // Escape closes; drag state resets when the sheet closes.
  useEffect(() => {
    if (!open) resetDrag();
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onOpenChange(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange, resetDrag]);

  // Android/browser Back closes the active sheet before leaving its route.
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ docbitOverlay: "bottom-sheet" }, "", window.location.href);
    overlayHistoryRef.current = true;
    const closeOnBack = () => { overlayHistoryRef.current = false; onOpenChangeRef.current(false); };
    window.addEventListener("popstate", closeOnBack);
    return () => {
      window.removeEventListener("popstate", closeOnBack);
      if (overlayHistoryRef.current && window.history.state?.docbitOverlay === "bottom-sheet") {
        overlayHistoryRef.current = false;
        window.history.back();
      }
    };
  }, [open]);

  if (!open) return null;

  function onHandlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStart.current = event.clientY;
    setDragging(true);
  }
  function onHandlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (dragStart.current === null) return;
    const delta = Math.max(0, event.clientY - dragStart.current);
    setDragOffset(delta);
  }
  function onHandlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (dragStart.current === null) return;
    const delta = Math.max(0, event.clientY - dragStart.current);
    event.currentTarget.releasePointerCapture(event.pointerId);
    dragStart.current = null;
    setDragging(false);
    if (delta > DISMISS_THRESHOLD) {
      setDragOffset(0);
      onOpenChange(false);
    } else {
      // Snap back smoothly.
      setDragOffset(0);
    }
  }

  return (
    <div className="fixed inset-0" style={{ zIndex: 45 }} role="dialog" aria-modal="false" aria-label={title} data-cell-editor-surface={cellEditor ? "" : undefined}>
      {/* Dimmed backdrop; the navigation bar sits above it (z-index 60) and stays tappable. */}
      <button
        type="button"
        aria-label="Close sheet"
        tabIndex={-1}
        className="absolute inset-0 w-full bg-black/40 fade-in"
        onClick={() => onOpenChange(false)}
      />
      <div
        className="sheet-in absolute inset-x-0 flex flex-col overflow-hidden rounded-t-2xl border border-b-0 border-border bg-card shadow-panel outline-none"
        style={{
          bottom: "var(--docbit-mobile-nav-clearance)",
          height: `min(${initialHeight}, calc(100dvh - var(--docbit-mobile-nav-clearance) - 1rem))`,
          transform: dragging ? `translateY(${dragOffset}px)` : undefined,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
      >
        {/* Drag handle: the only surface that dismisses via swipe. */}
        <div
          data-testid="sheet-drag-handle"
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={onHandlePointerUp}
          className="docbit-sheet-header flex touch-none justify-center pt-2 pb-1"
          aria-hidden="true"
        >
          <span className="h-1 w-9 cursor-grab rounded-full bg-border active:cursor-grabbing" />
        </div>
        {/* Tight heading/subheading block (4px gap), shared by every sheet. */}
        <div className="docbit-sheet-header flex items-start justify-between gap-3 border-b border-border px-4 pb-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold leading-5 text-foreground">{title}</h2>
            {subtitle ? <p className="mt-1 text-xs leading-4 text-muted-foreground">{subtitle}</p> : null}
          </div>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} aria-label={`Close ${title}`}>Done</Button>
        </div>
        <div ref={contentRef} className="pb-safe min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {children}
        </div>
      </div>
    </div>
  );
}
