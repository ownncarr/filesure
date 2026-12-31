import type { AdaptiveReport } from "./adaptive";
import type { AnalysisMessage } from "./analysis.worker";
export function runAnalysis(
  source: unknown,
  {
    signal,
    onStage,
    collection,
  }: {
    signal: AbortSignal;
    onStage: (step: number) => void;
    collection?: string;
  },
): Promise<AdaptiveReport> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Analysis cancelled", "AbortError"));
      return;
    }
    const worker = new Worker(
      new URL("./analysis.worker.ts", import.meta.url),
      { type: "module" },
    );
    const dispose = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      worker.terminate();
      signal.removeEventListener("abort", abort);
    };
    const fail = (error: Error) => {
      dispose();
      reject(error);
    };
    const abort = () =>
      fail(new DOMException("Analysis cancelled", "AbortError"));
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = (event: MessageEvent<AnalysisMessage>) => {
      const message = event.data;
      if (message.type === "stage") onStage(message.step);
      else if (message.type === "error") fail(new Error(message.message));
      else {
        dispose();
        resolve(message.report);
      }
    };
    worker.onerror = (event) => {
      event.preventDefault();
      fail(new Error("Local analysis could not finish. Please try again."));
    };
    worker.onmessageerror = () =>
      fail(new Error("The browser could not read the analysis result."));
    try {
      worker.postMessage({ source, collection });
    } catch (error) {
      fail(
        error instanceof Error
          ? error
          : new Error("Unable to start local analysis."),
      );
    }
  });
}
export function readLocalFile(
  file: File,
  onProgress: (fraction: number | null) => void,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (event) =>
      onProgress(
        event.lengthComputable && event.total
          ? Math.min(1, event.loaded / event.total)
          : null,
      );
    reader.onload = () => {
      onProgress(1);
      resolve(String(reader.result ?? ""));
    };
    reader.onerror = () =>
      reject(
        new Error(
          "The browser could not read this file. Please choose it again.",
        ),
      );
    reader.onabort = () =>
      reject(new DOMException("File reading cancelled", "AbortError"));
    reader.readAsText(file);
  });
}
export function completionTransition(
  enabled: boolean,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Analysis cancelled", "AbortError"));
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException("Analysis cancelled", "AbortError"));
    };
    const timer = setTimeout(
      () => {
        signal.removeEventListener("abort", abort);
        resolve();
      },
      enabled ? 420 : 0,
    );
    signal.addEventListener("abort", abort, { once: true });
  });
}
