import { analyzeAdaptive, type AdaptiveReport } from "./adaptive";
export type AnalysisRequest = { source: unknown; collection?: string };
export type AnalysisMessage =
  | { type: "stage"; step: number }
  | { type: "complete"; report: AdaptiveReport }
  | { type: "error"; message: string };
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<AnalysisRequest>) => void) | null;
  postMessage: (message: AnalysisMessage) => void;
};
scope.onmessage = (event) => {
  try {
    const report = analyzeAdaptive(
      event.data.source,
      event.data.collection,
      (step) => scope.postMessage({ type: "stage", step }),
    );
    scope.postMessage({ type: "complete", report });
  } catch (error) {
    scope.postMessage({
      type: "error",
      message:
        error instanceof Error
          ? error.message
          : "Unable to analyze this source.",
    });
  }
};
