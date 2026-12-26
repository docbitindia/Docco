/// Off-main-thread dataset processing (filter, sort, group, aggregate, calculated columns).
import { processDataset, type ProcessConfig } from "@/lib/docbit/process.ts";
import type { Dataset } from "@/lib/docbit/types.ts";

type InMessage =
  | { type: "dataset"; version: number; dataset: Dataset }
  | { type: "process"; id: number; version: number; config: ProcessConfig };

const ctx = self as unknown as {
  postMessage(message: unknown): void;
  onmessage: ((event: MessageEvent<InMessage>) => void) | null;
};

let dataset: Dataset | null = null;
let datasetVersion = -1;

ctx.onmessage = (event) => {
  const message = event.data;
  if (message.type === "dataset") {
    dataset = message.dataset;
    datasetVersion = message.version;
    return;
  }
  try {
    if (!dataset || datasetVersion !== message.version) throw new Error("The worker does not have the current dataset.");
    ctx.postMessage({ type: "result", id: message.id, result: processDataset(dataset, message.config) });
  } catch (error) {
    ctx.postMessage({ type: "error", id: message.id, message: error instanceof Error ? error.message : "Processing failed." });
  }
};
