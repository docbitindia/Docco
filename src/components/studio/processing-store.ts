import { create } from "zustand";
import { processDataset, type ProcessConfig } from "@/lib/docbit/process.ts";
import { createRequestGate } from "@/lib/docbit/request-gate.ts";
import type { Dataset, ProcessResult } from "@/lib/docbit/types.ts";

/**
 * Datasets above this many rows are processed in a Web Worker. Measured on the
 * pure engine, ~30,000 rows with two grouping levels takes a few hundred
 * milliseconds, which is where main-thread work starts to be felt while typing.
 */
export const WORKER_ROW_THRESHOLD = 30_000;

export type ProcessingState = {
  /** Latest completed result for a large dataset (may be one step behind while `processing`). */
  result: ProcessResult | null;
  processing: boolean;
  cancelled: boolean;
  error: string | null;
  startedAt: number | null;
  recordCount: number;
};

export const useProcessingStore = create<ProcessingState>(() => ({
  result: null, processing: false, cancelled: false, error: null, startedAt: null, recordCount: 0,
}));

const gate = createRequestGate();
let worker: Worker | null = null;
let sentDataset: Dataset | null = null;
let sentVersion = 0;
let lastRequest: { dataset: Dataset; config: ProcessConfig } | null = null;

function ensureWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === "undefined") return null;
  try {
    worker = new Worker(new URL("../../workers/process.worker.ts", import.meta.url), { type: "module" });
    return worker;
  } catch {
    return null;
  }
}

function disposeWorker() {
  worker?.terminate();
  worker = null;
  sentDataset = null;
}

export function requestProcessing(dataset: Dataset, config: ProcessConfig) {
  lastRequest = { dataset, config };
  const token = gate.begin();
  useProcessingStore.setState({ processing: true, cancelled: false, error: null, startedAt: Date.now(), recordCount: dataset.rows.length });
  const active = ensureWorker();
  if (!active) {
    // No worker support: fall back to the main thread, still off the render path.
    window.setTimeout(() => {
      if (!gate.isCurrent(token)) return;
      try {
        useProcessingStore.setState({ result: processDataset(dataset, config), processing: false, startedAt: null });
      } catch (error) {
        useProcessingStore.setState({ processing: false, startedAt: null, error: error instanceof Error ? error.message : "Processing failed." });
      }
    }, 0);
    return;
  }
  active.onmessage = (event: MessageEvent<{ type: "result"; id: number; result: ProcessResult } | { type: "error"; id: number; message: string }>) => {
    const message = event.data;
    if (!gate.isCurrent(token) || message.id !== token) return; // stale response: ignore
    if (message.type === "result") useProcessingStore.setState({ result: message.result, processing: false, startedAt: null });
    else useProcessingStore.setState({ processing: false, startedAt: null, error: message.message });
  };
  active.onerror = () => {
    if (!gate.isCurrent(token)) return;
    disposeWorker();
    useProcessingStore.setState({ processing: false, startedAt: null, error: "Background processing stopped unexpectedly. Retry to continue." });
  };
  // The dataset is only re-sent when it actually changed.
  if (sentDataset !== dataset) {
    sentVersion += 1;
    sentDataset = dataset;
    active.postMessage({ type: "dataset", version: sentVersion, dataset });
  }
  active.postMessage({ type: "process", id: token, version: sentVersion, config });
}

/** Stops the running job. The previous result stays on screen and is marked out of date. */
export function cancelProcessing() {
  if (!gate.active) return;
  gate.cancel();
  disposeWorker();
  useProcessingStore.setState({ processing: false, cancelled: true, startedAt: null });
}

export function retryProcessing() {
  if (lastRequest) requestProcessing(lastRequest.dataset, lastRequest.config);
}

export function resetProcessing() {
  gate.cancel();
  disposeWorker();
  lastRequest = null;
  useProcessingStore.setState({ result: null, processing: false, cancelled: false, error: null, startedAt: null, recordCount: 0 });
}
