"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  analyzeAdaptive,
  type AdaptiveReport,
  type Mode,
} from "@/lib/adaptive";
export type Dataset = {
  source: unknown;
  filename: string;
  exampleId: string;
  report: AdaptiveReport;
};
type Workspace = {
  dataset: Dataset | null;
  ready: boolean;
  restoreError: string;
  storageNote: string;
  loadDataset: (
    source: unknown,
    filename: string,
    exampleId?: string,
    collection?: string,
  ) => void;
  acceptAnalysis: (dataset: Dataset) => void;
  mode: Mode;
  setMode: (mode: Mode) => void;
  motionEnabled: boolean;
  systemReducedMotion: boolean;
  toggleMotion: () => void;
};
const Context = createContext<Workspace | null>(null);
const DATA_KEY = "filesure.workspace.v1",
  MODE_KEY = "filesure.mode.v1",
  MOTION_KEY = "filesure.motion.v1";
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [dataset, setDataset] = useState<Dataset | null>(null),
    [ready, setReady] = useState(false),
    [restoreError, setRestoreError] = useState(""),
    [storageNote, setStorageNote] = useState(""),
    [mode, setModeState] = useState<Mode>("cleaned"),
    [motion, setMotion] = useState(true),
    [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(media.matches);
    const change = () => setReduced(media.matches);
    media.addEventListener("change", change);
    try {
      const saved = sessionStorage.getItem(DATA_KEY);
      if (saved) {
        const entry = JSON.parse(saved);
        if (
          entry.version !== 1 ||
          typeof entry.filename !== "string" ||
          !Object.hasOwn(entry, "source")
        )
          throw new Error("Invalid saved dataset");
        const report = analyzeAdaptive(entry.source, entry.collection);
        setDataset({
          source: entry.source,
          filename: entry.filename,
          exampleId:
            typeof entry.exampleId === "string" ? entry.exampleId : "imported",
          report,
        });
      }
      const savedMode = sessionStorage.getItem(MODE_KEY);
      if (savedMode === "raw" || savedMode === "cleaned")
        setModeState(savedMode);
      setMotion(sessionStorage.getItem(MOTION_KEY) !== "off");
    } catch {
      setRestoreError(
        "Your previous session could not be restored. Choose a source to start a new analysis.",
      );
      try {
        sessionStorage.removeItem(DATA_KEY);
      } catch {}
    }
    setReady(true);
    return () => media.removeEventListener("change", change);
  }, []);
  const motionEnabled = motion && !reduced;
  useEffect(() => {
    document.documentElement.dataset.motion = motionEnabled ? "on" : "off";
  }, [motionEnabled]);
  const acceptAnalysis = useCallback((next: Dataset) => {
    setDataset(next);
    setRestoreError("");
    try {
      sessionStorage.setItem(
        DATA_KEY,
        JSON.stringify({
          version: 1,
          source: next.source,
          filename: next.filename,
          exampleId: next.exampleId,
          collection: next.report.collection,
        }),
      );
      setStorageNote("");
    } catch {
      try {
        sessionStorage.removeItem(DATA_KEY);
      } catch {}
      setStorageNote(
        "This analysis is available in this tab, but browser storage could not save it for refresh. Export your data before leaving.",
      );
    }
  }, []);
  const loadDataset = useCallback(
    (
      source: unknown,
      filename: string,
      exampleId = "imported",
      collection?: string,
    ) => {
      const report = analyzeAdaptive(source, collection);
      acceptAnalysis({ source, filename, exampleId, report });
    },
    [acceptAnalysis],
  );
  const setMode = useCallback((next: Mode) => {
    setModeState(next);
    try {
      sessionStorage.setItem(MODE_KEY, next);
    } catch {}
  }, []);
  function toggleMotion() {
    setMotion((v) => {
      try {
        sessionStorage.setItem(MOTION_KEY, v ? "off" : "on");
      } catch {}
      return !v;
    });
  }
  return (
    <Context.Provider
      value={{
        dataset,
        ready,
        restoreError,
        storageNote,
        loadDataset,
        acceptAnalysis,
        mode,
        setMode,
        motionEnabled,
        systemReducedMotion: reduced,
        toggleMotion,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("WorkspaceProvider is required");
  return value;
}
