"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Upload, TriangleAlert, LoaderCircle } from "lucide-react";
import { demos } from "@/lib/demos";
import { discover } from "@/lib/adaptive";
import { useWorkspace } from "./workspace";
export default function SourceScreen() {
  const { ready } = useWorkspace();
  if (!ready)
    return (
      <main id="main" className="loading-screen" role="status">
        Restoring your workspace…
      </main>
    );
  return <SourceChooser />;
}
function SourceChooser() {
  const { dataset, loadDataset, restoreError } = useWorkspace(),
    router = useRouter(),
    input = useRef<HTMLInputElement>(null),
    errorRef = useRef<HTMLDivElement>(null);
  const [kind, setKind] = useState<"upload" | "example">(
      dataset?.exampleId === "imported" ? "upload" : "example",
    ),
    [example, setExample] = useState(
      dataset?.exampleId && dataset.exampleId !== "imported"
        ? dataset.exampleId
        : "filings",
    ),
    [uploaded, setUploaded] = useState<{
      data: unknown;
      name: string;
      size?: number;
    } | null>(
      dataset?.exampleId === "imported"
        ? { data: dataset.source, name: dataset.filename }
        : null,
    ),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reading, setReading] = useState(false),
    [drag, setDrag] = useState(false);
  const selected = demos.find((d) => d.id === example) ?? demos[0],
    selectedName = kind === "upload" ? uploaded?.name : selected.label;
  const count =
    kind === "upload" && uploaded
      ? discover(uploaded.data)[0]?.records.length
      : null;
  async function inspect(file: File) {
    setReading(true);
    setKind("upload");
    setUploaded(null);
    setError("");
    try {
      if (file.size > 5 * 1024 * 1024)
        throw new Error("Please choose a JSON file smaller than 5 MB.");
      const data: unknown = JSON.parse(await file.text());
      discover(data);
      setUploaded({ data, name: file.name, size: file.size });
      setKind("upload");
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? "This file contains invalid JSON. Check its syntax and try again."
          : e instanceof Error
            ? e.message
            : "Unable to read this file.",
      );
      requestAnimationFrame(() => errorRef.current?.focus());
    } finally {
      setReading(false);
      if (input.current) input.current.value = "";
    }
  }
  async function analyze() {
    setBusy(true);
    setError("");
    try {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (kind === "upload") {
        if (!uploaded) throw new Error("Choose a JSON file first.");
        loadDataset(uploaded.data, uploaded.name, "imported");
      } else loadDataset(selected.data, `${selected.id}.json`, selected.id);
      router.push("/dashboard");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to analyze this source.",
      );
      setBusy(false);
      requestAnimationFrame(() => errorRef.current?.focus());
    }
  }
  function downloadExample() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(selected.data, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selected.id}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <main id="main" className="source-main">
      <nav className="journey" aria-label="Progress">
        <Link href="/">Welcome</Link>
        <span>/</span>
        <strong aria-current="step">Choose data</strong>
        <span>/</span>
        <span>Dashboard</span>
      </nav>
      <div className="source-heading">
        <h1>
          Choose your
          <br className="desktop-only" /> starting point.
        </h1>
        <p>
          Use your own records, or explore a dataset
          <br className="desktop-only" /> that already has a few things to say.
        </p>
      </div>
      {restoreError && (
        <p className="restore-note" role="status">
          {restoreError}
        </p>
      )}
      <div className="source-layout">
        <section
          className={`upload-panel source-panel ${kind === "upload" ? "active-source" : ""}`}
        >
          <div className="path-title">
            <span className="path-number">01</span>
            <h2>Your JSON</h2>
            <button
              className="text-button"
              onClick={() => {
                setKind("upload");
                if (!uploaded) input.current?.click();
              }}
              disabled={busy || reading}
            >
              Choose file
            </button>
          </div>
          <div
            className={`dropzone ${drag ? "drag-over" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy && !reading) setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              if (!busy && !reading && e.dataTransfer.files[0])
                void inspect(e.dataTransfer.files[0]);
            }}
          >
            <Upload size={36} />
            <h3>
              {reading
                ? "Reading your JSON…"
                : uploaded
                  ? uploaded.name
                  : "Drop your JSON here."}
            </h3>
            <p>
              Nested objects, arrays, company filings.
              <br />
              Start with the data you have.
            </p>
            <button
              className="secondary-button"
              onClick={() => input.current?.click()}
              disabled={busy || reading}
            >
              {uploaded ? "Choose another file" : "Browse files"}
            </button>
            <input
              type="file"
              accept=".json,application/json"
              ref={input}
              hidden
              aria-label="Import JSON file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void inspect(f);
              }}
            />
            <small>JSON · up to 5 MB · processed in your browser</small>
            {uploaded && (
              <p className="file-result" role="status">
                Valid JSON
                {uploaded.size !== undefined
                  ? ` · ${(uploaded.size / 1024).toFixed(1)} KB`
                  : ""}{" "}
                · ready to analyze
              </p>
            )}
          </div>
          <p className="upload-note">
            Your file stays in this browser. The dashboard will use your
            records, with the original source preserved.
          </p>
        </section>
        <section
          className={`examples-panel source-panel ${kind === "example" ? "active-source" : ""}`}
        >
          <div className="path-title">
            <span className="path-number">02</span>
            <h2>An example</h2>
            <button
              className="text-button"
              disabled={busy || reading}
              onClick={() => {
                setKind("example");
                setError("");
              }}
            >
              Use examples
            </button>
          </div>
          <p className="examples-intro">
            Realistic mess. Fictional records. Seven ways to explore.
          </p>
          <fieldset className="example-list" disabled={busy || reading}>
            <legend className="sr-only">Choose an example dataset</legend>
            {demos.map((d) => (
              <label className="example-row" key={d.id}>
                <input
                  type="radio"
                  name="example"
                  value={d.id}
                  checked={kind === "example" && example === d.id}
                  onChange={() => {
                    setKind("example");
                    setExample(d.id);
                    setError("");
                  }}
                />
                <span className="example-marker" />
                <span>
                  <strong>{d.label}</strong>
                  <small>{d.description}</small>
                </span>
                <span className="row-count">
                  {discover(d.data).find((c) => c.path === "$.filings")?.records
                    .length ?? discover(d.data)[0].records.length}
                  <small>records</small>
                </span>
              </label>
            ))}
          </fieldset>
          <button className="text-link" onClick={downloadExample}>
            Download the selected source JSON
          </button>
        </section>
      </div>
      {error && (
        <div
          className="upload-error"
          role="alert"
          aria-label="Import error"
          ref={errorRef}
          tabIndex={-1}
        >
          <TriangleAlert size={21} />
          <div>
            <strong>We couldn’t analyze this file.</strong>
            <p>{error}</p>
          </div>
        </div>
      )}
      <div className="source-confirmation">
        <div>
          <span>{kind === "upload" ? "Your JSON" : "Example dataset"}</span>
          <strong>{selectedName ?? "Choose a JSON file"}</strong>
          <p role="status">
            {busy
              ? "Analyzing records, treating inconsistencies, and preparing your charts…"
              : kind === "upload"
                ? uploaded
                  ? `${count} records discovered in the primary collection. You can switch collections in the dashboard.`
                  : "Your upload will be analyzed locally."
                : `${selected.description}. Every figure is fictional.`}
          </p>
        </div>
        <button
          className="primary-button"
          disabled={busy || reading || (kind === "upload" && !uploaded)}
          onClick={() => void analyze()}
        >
          {busy ? (
            <>
              <LoaderCircle className="spinner" size={18} />
              Analyzing your data…
            </>
          ) : (
            <>
              Build dashboard
              <ArrowRight size={20} />
            </>
          )}
        </button>
      </div>
    </main>
  );
}
