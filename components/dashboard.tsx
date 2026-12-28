"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useWorkspace } from "./workspace";
import {
  ArrowDownToLine,
  ArrowRight,
  Check,
  ChevronDown,
  TriangleAlert,
  Info,
  Search,
} from "lucide-react";
import {
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Cell,
  ScatterChart,
  Scatter,
  PieChart,
  Pie,
  ReferenceLine,
  ReferenceArea,
  Legend,
  ZAxis,
} from "recharts";
import {
  cell,
  numericValues,
  viewRows,
  metricStats,
  filterRecords,
  cautions,
  finite,
  temporal,
  fieldLabel,
  type Mode,
  type AdaptiveReport,
  type RecordQuery,
} from "@/lib/adaptive";
import { histogram, pearson } from "@/lib/statistics";
import { explainStatistics } from "@/lib/statistical-story";
import { demos } from "@/lib/demos";
import {
  ChartCard,
  Caution,
  COLORS,
  compact,
  exact,
  axis,
  EmptyChart,
  EvidenceDialog,
} from "./visual";
function download(name: string, value: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function display(v: unknown): string {
  if (v === undefined || v === null) return "—";
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}
function typeName(v: unknown) {
  return v === null || v === undefined
    ? "Missing"
    : Array.isArray(v)
      ? "Array"
      : typeof v === "object"
        ? "Object"
        : typeof v === "number"
          ? "Number"
          : typeof v === "boolean"
            ? "Boolean"
            : "Text";
}
function trendData(report: AdaptiveReport, metric: string, mode: Mode) {
  const rows = viewRows(report, mode).filter(
    (r) =>
      !report.company ||
      !["revenue", "profit"].includes(metric) ||
      String(r.clean.form).toLowerCase() === "accounts",
  );
  const points = rows.map((r) => ({
    label: report.timeField
      ? display(cell(r, report.timeField, mode))
      : `Row ${r.source + 1}`,
    value: finite(cell(r, metric, mode))
      ? (cell(r, metric, mode) as number)
      : null,
    source: r.source,
    sort:
      (report.timeField ? temporal(r.clean[report.timeField]) : r.time) ??
      "9999",
  }));
  const f = report.fields.find((f) => f.key === report.timeField);
  if (f?.kind === "year" && points.length) {
    const starts = points
      .filter((p) => p.sort !== "9999")
      .map((p) => Number(p.sort.slice(0, 4)));
    if (starts.length && Math.max(...starts) - Math.min(...starts) <= 150) {
      for (let n = Math.min(...starts); n <= Math.max(...starts); n++)
        if (!points.some((p) => Number(p.sort.slice(0, 4)) === n))
          points.push({
            label: `${n}-${String((n + 1) % 100).padStart(2, "0")}`,
            value: null,
            source: -1,
            sort: `${n}-04-01`,
          });
    }
  }
  points.sort((a, b) => a.sort.localeCompare(b.sort) || a.source - b.source);
  const undated = points.findIndex((p) => p.sort === "9999");
  if (undated > 0)
    points.splice(undated, 0, {
      label: "Undated →",
      value: null,
      source: -2,
      sort: "9999",
    });
  return points;
}
export default function Dashboard() {
  const { dataset, loadDataset, mode, setMode, storageNote } = useWorkspace();
  const { source, report, filename, exampleId: demo } = dataset!;
  const [metricKey, setMetricKey] = useState(""),
    [secondKey, setSecondKey] = useState(""),
    [categoryKey, setCategoryKey] = useState("");
  const [error, setError] = useState(""),
    [actionFilter, setActionFilter] = useState("all"),
    [actionSearch, setActionSearch] = useState(""),
    [attentionFirst, setAttentionFirst] = useState(true),
    [query, setQuery] = useState<RecordQuery>({
      field: "",
      op: "contains",
      value: "",
    }),
    [applied, setApplied] = useState<RecordQuery | null>(null),
    [queryError, setQueryError] = useState(""),
    [dialog, setDialog] = useState<"values" | "warnings" | null>(null);
  const metric =
    report.metrics.find((m) => m.key === metricKey) ?? report.metrics[0];
  const second =
    report.metrics.find((m) => m.key === secondKey && m.key !== metric?.key) ??
    report.metrics.find((m) => m.key !== metric?.key);
  const category =
    report.categories.find((c) => c.key === categoryKey) ??
    report.categories[0];
  const rows = viewRows(report, mode),
    active = report.records.filter((r) => r.state === "active"),
    values = metric ? numericValues(report, metric.key, mode) : [],
    stats = metric ? metricStats(report, metric.key, mode) : null;
  const series = metric
    ? trendData(report, metric.key, mode)
    : rows.map((r) => ({
        label: report.timeField
          ? display(cell(r, report.timeField, mode))
          : `Row ${r.source + 1}`,
        value: 1,
        source: r.source,
        sort:
          (report.timeField ? temporal(r.clean[report.timeField]) : r.time) ??
          "9999",
      }));
  const bins = histogram(values);
  const flaggedSources = new Set(
    report.actions
      .filter(
        (a) =>
          a.caution &&
          (a.field === metric?.key ||
            a.field === report.timeField ||
            a.field === "*"),
      )
      .flatMap((a) => a.rows),
  );
  const diagnosticRows = metric
    ? rows
        .filter((r) => finite(cell(r, metric.key, mode)))
        .map((r, i) => ({
          label: report.timeField
            ? display(cell(r, report.timeField, mode))
            : `Row ${r.source + 1}`,
          source: r.source,
          value: cell(r, metric.key, mode),
          z: stats?.zScores[i] ?? 0,
          outlier: stats?.outliers.includes(i) ?? false,
        }))
    : [];
  const unit =
    mode === "raw" ? "source units" : metric?.unit || "recorded units";
  const statisticalStory = explainStatistics(values, {
    label: metric ? fieldLabel(metric.key) : "numeric",
    unit,
    mode,
    observations: rows.filter(
      (r) =>
        !report.company ||
        !["revenue", "profit"].includes(metric?.key ?? "") ||
        String(r.clean.form).toLowerCase() === "accounts",
    ).length,
  });
  const metricCautions = cautions(
    report,
    metric ? [metric.key, report.timeField ?? ""] : ["*"],
    mode,
  );
  const groupData = useMemo(() => {
    const groups = new Map<
      string,
      { sum: number; count: number; rows: number }
    >();
    for (const r of rows) {
      const label = category
        ? display(cell(r, category.key, mode))
        : typeName(metric ? cell(r, metric.key, mode) : r.original);
      const g = groups.get(label) ?? { sum: 0, count: 0, rows: 0 };
      g.rows++;
      const value = metric ? cell(r, metric.key, mode) : null;
      if (finite(value)) {
        g.sum += value;
        g.count++;
      }
      groups.set(label, g);
    }
    return [...groups]
      .map(([label, g]) => ({
        label,
        value: metric ? (g.count ? g.sum / g.count : null) : g.rows,
        count: g.count,
        rows: g.rows,
      }))
      .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
  }, [rows, category, metric, mode]);
  const useGroupMean =
    !!metric && groupData.filter((g) => g.count > 0).length >= 2;
  const grouped = groupData
    .map((g) => ({ ...g, value: useGroupMean ? g.value : g.rows }))
    .sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity))
    .slice(0, 8);
  const pairs =
    metric && second
      ? rows.flatMap((r) => {
          const x = cell(r, metric.key, mode),
            y = cell(r, second.key, mode);
          return finite(x) && finite(y)
            ? [{ x, y, label: `Row ${r.source + 1}` }]
            : [];
        })
      : [];
  const correlation = pearson(pairs);
  const coverage = report.fields
    .filter((f) => !["structured"].includes(f.kind))
    .slice(0, 12)
    .map((f) => {
      const present = rows.filter((r) => {
        const v = cell(r, f.key, mode);
        return f.kind === "number"
          ? finite(v)
          : v !== null && v !== undefined && v !== "";
      }).length;
      return {
        label: fieldLabel(f.key),
        usable: rows.length ? (present / rows.length) * 100 : 0,
        missing: rows.length
          ? ((rows.length - present) / rows.length) * 100
          : 0,
      };
    });
  const types = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows)
      for (const v of Object.values(mode === "raw" ? r.raw : r.clean)) {
        const name = typeName(v);
        map.set(name, (map.get(name) ?? 0) + 1);
      }
    return [...map].map(([name, value]) => ({ name, value }));
  }, [rows, mode]);
  const extras = report.metrics
    .filter(
      (m) =>
        m.key !== metric?.key &&
        m.key !== second?.key &&
        numericValues(report, m.key, mode).length >= 4,
    )
    .slice(0, 6);
  const counts = {
    corrected: report.actions.filter((a) => a.outcome === "corrected").length,
    excluded: report.actions.filter((a) => a.outcome === "excluded").length,
    retained: report.actions.filter((a) => a.outcome === "retained").length,
    gap: report.actions.filter((a) => a.outcome === "gap").length,
  };
  const visibleActions = report.actions
    .filter(
      (a) =>
        (actionFilter === "all" || a.outcome === actionFilter) &&
        (!actionSearch ||
          JSON.stringify(a).toLowerCase().includes(actionSearch.toLowerCase())),
    )
    .sort((a, b) =>
      attentionFirst ? Number(b.caution) - Number(a.caution) : 0,
    );
  const shownRecords = useMemo(
    () =>
      applied ? filterRecords(report, mode, applied) : viewRows(report, mode),
    [report, mode, applied],
  );
  const dated = series.filter((p) => p.sort !== "9999" && p.value !== null);
  const first = dated[0] ?? series.find((p) => p.value !== null),
    last = dated.at(-1) ?? [...series].reverse().find((p) => p.value !== null);
  const change =
    first &&
    last &&
    first.value !== null &&
    last.value !== null &&
    first.value > 0
      ? (last.value / first.value - 1) * 100
      : null;
  const missingMeasures = metric
    ? series.filter((p) => p.value === null).length
    : 0;
  const leadingGroup = grouped.find((g) => g.value !== null);
  const stories = [
    {
      label: "The direction",
      text:
        metric && first && last
          ? `${fieldLabel(metric.key)} moves from ${compact(first.value)} to ${compact(last.value)}${change === null ? "" : `, a ${Math.abs(change).toFixed(1)}% ${change >= 0 ? "increase" : "decrease"}`} across observed records.`
          : "No numeric trend can be established from this collection.",
      note: report.timeField
        ? `Ordered by ${fieldLabel(report.timeField)}; not an annualized growth rate.`
        : "Source row order is used because no temporal field was found.",
    },
    {
      label: "The typical observation",
      text:
        stats?.median !== null && stats
          ? `Median ${exact(stats.median)} versus mean ${exact(stats.mean)}. ${stats.outliers.length} observation${stats.outliers.length === 1 ? "" : "s"} triggered the combined outlier rules.`
          : "No compatible numeric values are present.",
      note:
        stats && stats.count < 8
          ? "Small sample: Z-score thresholding is disabled below 8 observations."
          : "Mean can move sharply when extreme values remain in the series.",
    },
    {
      label: "The comparison",
      text:
        leadingGroup && category
          ? `${display(leadingGroup.label)} ${useGroupMean ? `has the highest observed average ${metric ? fieldLabel(metric.key).toLowerCase() : "value"}` : "accounts for the most records"} among the displayed groups.`
          : second && correlation !== null
            ? `The paired measures have a Pearson correlation of ${correlation.toFixed(2)} across ${pairs.length} records.`
            : "Explore the distribution and field coverage to understand this dataset.",
      note: category
        ? "Top eight groups shown; grouping labels reflect the selected mode."
        : "Association does not establish cause and effect.",
    },
  ];
  function load(
    data: unknown,
    name: string,
    id = "imported",
    collection?: string,
  ) {
    try {
      loadDataset(data, name, id, collection);
      setMetricKey("");
      setSecondKey("");
      setCategoryKey("");
      setApplied(null);
      setQuery({ field: "", op: "contains", value: "" });
      setQueryError("");
      setActionFilter("all");
      setActionSearch("");
      setError("");
      setDialog(null);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to analyze this source.",
      );
    }
  }
  const relevantActions = report.actions.filter(
    (a) => a.caution && (a.field === metric?.key || a.field === "*"),
  );
  const priorityAction = [...relevantActions].sort(
    (a, b) =>
      (a.code.includes("revenue_outlier")
        ? 0
        : a.code === "statistical_outlier"
          ? 1
          : 2) -
      (b.code.includes("revenue_outlier")
        ? 0
        : b.code === "statistical_outlier"
          ? 1
          : 2),
  )[0];
  function exportAnalysis() {
    download("filesure-analysis.json", {
      mode,
      source,
      collection: report.collection,
      report,
      statistics: Object.fromEntries(
        report.metrics.map((m) => [
          m.key,
          {
            raw: metricStats(report, m.key, "raw"),
            cleaned: metricStats(report, m.key, "cleaned"),
          },
        ]),
      ),
    });
  }
  const figure = (n: unknown) =>
    typeof n === "number" && Number.isFinite(n)
      ? `${mode === "cleaned" ? ({ INR: "₹", USD: "$", EUR: "€", GBP: "£" }[metric?.unit ?? ""] ?? "") : ""}${compact(n)}`
      : "—";
  const chartTooltip = (v: unknown) =>
    exact(typeof v === "number" ? v : Number(v));
  return (
    <div className={`dashboard mode-${mode}`}>
      <main id="main" className="dashboard-main">
        <div className="dashboard-heading">
          <div>
            <Link className="back-link" href="/source">
              Change source
            </Link>
            <h1>{report.title}</h1>
            <p>
              {demo !== "imported" ? "Fictional example · " : ""}
              {filename} · {report.rawCount} source records ·{" "}
              {report.fields.length} inferred fields ·{" "}
              {report.orderField
                ? `Chronological by ${fieldLabel(report.orderField)}`
                : "Source order"}
            </p>
          </div>
          <div className="dashboard-actions">
            <label className="dataset-label">
              Dataset
              <select
                aria-label="Example dataset"
                value={demo}
                onChange={(e) => {
                  const d = demos.find((d) => d.id === e.target.value);
                  if (d) load(d.data, `${d.id}.json`, d.id);
                }}
              >
                <option disabled value="imported">
                  {demo === "imported" ? filename : "Uploaded dataset"}
                </option>
                {demos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="secondary-button"
              aria-label="Export analysis"
              onClick={exportAnalysis}
            >
              <ArrowDownToLine size={15} />
              Export analysis
            </button>
          </div>
        </div>
        {error && (
          <div className="upload-error" role="alert">
            <TriangleAlert size={20} />
            <p>{error}</p>
          </div>
        )}
        {storageNote && (
          <p className="restore-note" role="status">
            {storageNote}
          </p>
        )}
        <div className="view-toolbar">
          <div className="view-tabs" role="group" aria-label="Data mode">
            <button
              aria-pressed={mode === "raw"}
              onClick={() => setMode("raw")}
            >
              Raw<span>As supplied</span>
            </button>
            <button
              aria-pressed={mode === "cleaned"}
              onClick={() => setMode("cleaned")}
            >
              Cleaned<span>Pipeline output</span>
            </button>
          </div>
          <p>
            {mode === "cleaned"
              ? "Canonical units · selected versions · explicit gaps"
              : "Original values · source scales · all versions"}
          </p>
        </div>
        {(mode === "raw" || metricCautions.length > 0) && (
          <div
            className={`warning-notice ${mode === "raw" ? "raw-banner" : ""}`}
            role="note"
          >
            <TriangleAlert size={22} />
            <div>
              <strong>
                {mode === "raw"
                  ? "Raw values can distort the picture."
                  : "Data treated. Uncertainty still visible."}
              </strong>
              <p>
                {mode === "raw"
                  ? "Original values, numeric text, units, duplicates, and earlier versions are preserved. Comparisons may not be meaningful."
                  : (priorityAction?.issue ??
                    "Missing observations and retained anomalies can affect this view.")}
              </p>
            </div>
            <button onClick={() => setDialog("warnings")}>
              Why it matters
            </button>
          </div>
        )}
        {report.collections.length > 1 && (
          <div className="collection-control">
            <label>
              Record collection{" "}
              <select
                aria-label="Record collection"
                value={report.collection}
                onChange={(e) => load(source, filename, demo, e.target.value)}
              >
                {report.collections.map((c) => (
                  <option key={c.path} value={c.path}>
                    {c.path} · {c.count} records · {c.shape}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Nested collections are analyzed independently; unrelated tables
              are never merged.
            </p>
          </div>
        )}
        <section className="key-figures snapshot" aria-label="Key figures">
          <div>
            <span>
              Latest{" "}
              {metric ? fieldLabel(metric.key).toLowerCase() : "observation"}
            </span>
            <strong data-testid="latest-value">{figure(last?.value)}</strong>
            <small>
              {last?.label ?? "No numeric observations"} · {unit}
            </small>
          </div>
          <div>
            <span>Typical observation / median</span>
            <strong>{figure(stats?.median)}</strong>
            <small>
              {stats?.count ?? 0} numeric observations · {unit}
            </small>
          </div>
          <div>
            <span>Records in this view</span>
            <strong data-testid="observation-count">
              {rows.length}
              <small>/ {report.rawCount} source rows</small>
            </strong>
            <small>
              {mode === "cleaned"
                ? `${report.rawCount - active.length} duplicate, superseded, or conflicting rows omitted`
                : "Every source version included"}
            </small>
          </div>
          <div className="attention-figure">
            <span>Visible cautions</span>
            <strong>{report.actions.filter((a) => a.caution).length}</strong>
            <small>Every detected issue has a documented treatment.</small>
          </div>
        </section>
        <section id="visuals" key={`${mode}-${metric?.key ?? "count"}`}>
          <div className="section-heading">
            <div>
              <h2 className="sr-only">Visual analysis</h2>
            </div>
            <div className="chart-controls">
              <label>
                Measure
                <select
                  aria-label="Primary measure"
                  value={metric?.key ?? ""}
                  onChange={(e) => setMetricKey(e.target.value)}
                >
                  {!report.metrics.length && (
                    <option value="">Record count</option>
                  )}
                  {report.metrics.map((m) => (
                    <option key={m.key} value={m.key}>
                      {fieldLabel(m.key)}
                      {mode === "cleaned" && m.unit ? ` · ${m.unit}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {category && (
                <label>
                  Group by
                  <select
                    aria-label="Group dimension"
                    value={category.key}
                    onChange={(e) => setCategoryKey(e.target.value)}
                  >
                    {report.categories.map((c) => (
                      <option key={c.key} value={c.key}>
                        {fieldLabel(c.key)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </div>
          <div className="story-grid">
            <ChartCard
              className="main-trend"
              tools={
                <>
                  <div className="chart-legend">
                    <span>
                      <i className="legend-line" />
                      Observed value
                    </span>
                    <span>
                      <i className="legend-line dashed" />
                      Median
                    </span>
                  </div>
                  <button
                    className="text-button"
                    onClick={() => setDialog("values")}
                  >
                    View exact values
                  </button>
                </>
              }
              kicker="The trajectory"
              title={
                metric
                  ? `${fieldLabel(metric.key)} over ${report.timeField ? "time" : "observations"}`
                  : "Record presence over observations"
              }
              cautions={metricCautions}
              insight={
                metric
                  ? `${stats?.count ?? 0} numeric observations · ${missingMeasures} gaps / unusable observations on this timeline. The dashed line marks the median; the band marks Q1–Q3.`
                  : "No numeric measure was inferred. Each bar represents one source observation; no quantitative trend is implied."
              }
            >
              {series.length ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <AreaChart
                    data={series}
                    margin={{ top: 15, right: 20, left: 4, bottom: 5 }}
                  >
                    <defs>
                      <linearGradient
                        id="trendFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor={mode === "raw" ? "#aa3e29" : "#343b52"}
                          stopOpacity={0.19}
                        />
                        <stop
                          offset="100%"
                          stopColor="#343b52"
                          stopOpacity={0.01}
                        />
                      </linearGradient>
                    </defs>
                    <CartesianGrid
                      strokeDasharray="3 5"
                      vertical={false}
                      stroke="#ddd8d1"
                    />
                    <XAxis
                      dataKey="label"
                      {...axis}
                      minTickGap={50}
                      tickFormatter={(s) => String(s).slice(0, 10)}
                      tickMargin={12}
                    />
                    <YAxis {...axis} tickFormatter={compact} width={60} />
                    <Tooltip
                      formatter={(v) => [
                        chartTooltip(v),
                        metric
                          ? `${fieldLabel(metric.key)} · ${unit}`
                          : "Records",
                      ]}
                      labelFormatter={(l) => `Observation: ${l}`}
                    />
                    {stats?.q1 !== null &&
                      stats?.q1 !== undefined &&
                      stats.q3 !== null && (
                        <ReferenceArea
                          y1={stats.q1}
                          y2={stats.q3}
                          fill="#9b7e6c"
                          fillOpacity={0.1}
                        />
                      )}
                    <ReferenceLine
                      y={stats?.median ?? undefined}
                      stroke="#706d70"
                      strokeDasharray="5 5"
                    />
                    <Area
                      dataKey="value"
                      type="linear"
                      stroke={mode === "raw" ? "#aa3e29" : "#343b52"}
                      strokeWidth={2.5}
                      fill="url(#trendFill)"
                      dot={
                        series.length < 110
                          ? (props: {
                              cx?: number;
                              cy?: number;
                              payload?: { source: number };
                            }) => {
                              const flagged =
                                mode === "cleaned" &&
                                props.payload &&
                                flaggedSources.has(props.payload.source);
                              if (
                                !Number.isFinite(props.cx) ||
                                !Number.isFinite(props.cy)
                              )
                                return <g />;
                              return (
                                <circle
                                  key={props.payload?.source}
                                  cx={props.cx}
                                  cy={props.cy}
                                  r={flagged ? 4.5 : 2.5}
                                  fill={flagged ? "#ffdc55" : "#fffdfa"}
                                  stroke={flagged ? "#332700" : "#343b52"}
                                  strokeWidth={flagged ? 2 : 1.5}
                                />
                              );
                            }
                          : false
                      }
                      connectNulls={false}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart />
              )}
            </ChartCard>
            <article className="insights-panel">
              <h3 className="insights-heading">
                What the data
                <br />
                is telling us.
              </h3>
              {stories.map((s, i) => (
                <div className="insight-story" key={s.label}>
                  <div>
                    <p className="eyebrow">{s.label}</p>
                    <p className="story-text">{s.text}</p>
                    <p className="story-note">{s.note}</p>
                  </div>
                </div>
              ))}
              <div className="insight-foot">
                <Info size={13} />
                <span>
                  Insights recalculate from{" "}
                  {mode === "raw" ? "untouched source" : "treated pipeline"}{" "}
                  observations.
                </span>
              </div>
            </article>
          </div>
          <div className="charts-grid">
            <ChartCard
              kicker="The spread"
              title={
                metric
                  ? `${fieldLabel(metric.key)} distribution`
                  : "Value type distribution"
              }
              cautions={metricCautions}
              insight={
                metric
                  ? `Median ${exact(stats?.median)} · IQR ${exact(stats?.iqr)}. ${stats?.modes.length ? `Mode${stats.modes.length > 1 ? "s" : ""}: ${stats.modes.slice(0, 4).map(exact).join(", ")}.` : "No repeated numeric mode."} Extreme observations are retained, not clipped.`
                  : "The source value types determine which numeric analyses are possible."
              }
            >
              {metric ? (
                bins.length ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={bins}
                      margin={{ top: 15, left: -10, right: 10, bottom: 5 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 5"
                        vertical={false}
                        stroke="#ddd8d1"
                      />
                      <XAxis
                        dataKey="range"
                        {...axis}
                        tickFormatter={(v) => compact(Number(v))}
                        minTickGap={20}
                      />
                      <YAxis {...axis} allowDecimals={false} />
                      <Tooltip
                        formatter={(v) => [v, "Observations"]}
                        labelFormatter={(_, p) =>
                          p?.[0]
                            ? `${exact(p[0].payload.low)} – ${exact(p[0].payload.high)}`
                            : ""
                        }
                      />
                      <Bar
                        dataKey="count"
                        fill="#b27864"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <EmptyChart text="No actual numeric values. Numeric strings are visible in raw records, not coerced." />
                )
              ) : (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={types}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="48%"
                      outerRadius="75%"
                      isAnimationActive={false}
                    >
                      {types.map((t, i) => (
                        <Cell key={t.name} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
            <ChartCard
              kicker="The differences"
              title={
                category
                  ? `${useGroupMean ? "Average by" : "Records by"} ${fieldLabel(category.key).toLowerCase()}`
                  : "Observations by value type"
              }
              cautions={cautions(
                report,
                [metric?.key ?? "", category?.key ?? ""],
                mode,
              )}
              insight={
                category
                  ? `Top ${grouped.length} groups, ordered by ${useGroupMean ? "observed arithmetic mean" : "record count"}. ${useGroupMean ? "Missing numeric cells are omitted from each group mean." : "Each record contributes once; no average is compared when fewer than two groups have numeric data."}`
                  : "No categorical grouping was inferred. Groups reflect observed JSON value types."
              }
            >
              {grouped.length ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={grouped}
                    layout="vertical"
                    margin={{ left: 0, right: 30, top: 15, bottom: 5 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 5"
                      horizontal={false}
                      stroke="#ddd8d1"
                    />
                    <XAxis type="number" {...axis} tickFormatter={compact} />
                    <YAxis
                      type="category"
                      dataKey="label"
                      {...axis}
                      width={90}
                      tickFormatter={(v) => String(v).slice(0, 17)}
                    />
                    <Tooltip
                      formatter={(v) => [
                        chartTooltip(v),
                        useGroupMean ? `Mean · ${unit}` : "Records",
                      ]}
                      labelFormatter={(l, p) =>
                        `${l} · ${p?.[0]?.payload.rows ?? 0} records`
                      }
                    />
                    <Bar
                      dataKey="value"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={25}
                      isAnimationActive={false}
                    >
                      {grouped.map((p, i) => (
                        <Cell
                          key={p.label}
                          fill={i === 0 ? "#343b52" : "#8c93a4"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart />
              )}
            </ChartCard>
            <ChartCard
              kicker="The relationship"
              title={
                metric && second
                  ? `${fieldLabel(metric.key)} × ${fieldLabel(second.key)}`
                  : "Data shape at a glance"
              }
              cautions={
                metric && second
                  ? cautions(report, [metric.key, second.key], mode)
                  : cautions(report, ["*"], mode)
              }
              insight={
                metric && second
                  ? `${pairs.length} complete pairs · Pearson r ${correlation === null ? "unavailable (too few pairs or a constant measure)" : correlation.toFixed(3)}. Correlation does not establish causation; retained outliers can dominate it.`
                  : "Type composition counts every observed cell, not records. Numeric strings stay text in Raw mode."
              }
            >
              {metric && second ? (
                <>
                  <div className="secondary-select">
                    <label>
                      Compare with{" "}
                      <select
                        aria-label="Secondary measure"
                        value={second.key}
                        onChange={(e) => setSecondKey(e.target.value)}
                      >
                        {report.metrics
                          .filter((m) => m.key !== metric.key)
                          .map((m) => (
                            <option key={m.key} value={m.key}>
                              {fieldLabel(m.key)}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                  {pairs.length ? (
                    <ResponsiveContainer width="100%" height="83%" minWidth={0}>
                      <ScatterChart
                        margin={{ left: 0, right: 20, top: 5, bottom: 10 }}
                      >
                        <CartesianGrid strokeDasharray="3 5" stroke="#ddd8d1" />
                        <XAxis
                          dataKey="x"
                          type="number"
                          name={fieldLabel(metric.key)}
                          {...axis}
                          tickFormatter={compact}
                        />
                        <YAxis
                          dataKey="y"
                          type="number"
                          name={fieldLabel(second.key)}
                          {...axis}
                          tickFormatter={compact}
                          width={60}
                        />
                        <ZAxis range={[36, 36]} />
                        <Tooltip
                          cursor={{ strokeDasharray: "3 3" }}
                          formatter={(v, n) => [chartTooltip(v), n]}
                        />
                        <Scatter
                          data={pairs}
                          fill="#343b52"
                          fillOpacity={0.7}
                          isAnimationActive={false}
                        />
                      </ScatterChart>
                    </ResponsiveContainer>
                  ) : (
                    <EmptyChart />
                  )}
                </>
              ) : (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={types}
                      dataKey="value"
                      nameKey="name"
                      innerRadius="48%"
                      outerRadius="75%"
                      isAnimationActive={false}
                    >
                      {types.map((t, i) => (
                        <Cell key={t.name} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </ChartCard>
            <ChartCard
              kicker="The blind spots"
              title="Field coverage"
              cautions={cautions(
                report,
                report.metrics.map((m) => m.key),
                mode,
              )}
              insight={`Up to 12 inferred fields. Coverage uses ${rows.length} ${mode === "raw" ? "source" : "active"} records as the denominator. Numeric coverage requires actual numbers in this mode; optional fields may legitimately be absent.`}
            >
              {coverage.length ? (
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={coverage}
                    layout="vertical"
                    margin={{ left: 0, right: 20, top: 10, bottom: 5 }}
                  >
                    <XAxis
                      type="number"
                      domain={[0, 100]}
                      {...axis}
                      tickFormatter={(v) => `${v}%`}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      {...axis}
                      width={100}
                      tickFormatter={(v) => String(v).slice(0, 18)}
                    />
                    <Tooltip
                      formatter={(v, n) => [
                        `${Number(v).toFixed(1)}%`,
                        n === "usable"
                          ? "Present / numeric"
                          : "Missing / unusable",
                      ]}
                    />
                    <Bar
                      stackId="coverage"
                      dataKey="usable"
                      fill="#6b778f"
                      maxBarSize={14}
                      isAnimationActive={false}
                    />
                    <Bar
                      stackId="coverage"
                      dataKey="missing"
                      fill="#e7e1d8"
                      maxBarSize={14}
                      radius={[0, 2, 2, 0]}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChart />
              )}
            </ChartCard>
            {!!stats && stats.count >= 3 && (
              <ChartCard
                kicker="The statistical signal"
                title="Standardized deviations · Z-scores"
                cautions={metricCautions}
                insight={`${stats.count} observations · values standardized as (x − mean) / population σ. ${stats.count < 8 ? "Below 8 observations, Z-score screening is disabled." : "Dashed limits mark |z| = 3."} Yellow bars triggered IQR, Z-score, or MAD diagnostics and remain in the data.`}
              >
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    data={diagnosticRows}
                    margin={{ top: 15, left: 0, right: 20, bottom: 5 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 5"
                      vertical={false}
                      stroke="#ddd8d1"
                    />
                    <XAxis
                      dataKey="label"
                      {...axis}
                      minTickGap={50}
                      tickFormatter={(v) => String(v).slice(0, 10)}
                    />
                    <YAxis {...axis} width={45} />
                    <Tooltip
                      formatter={(v) => [exact(v), "Z-score"]}
                      labelFormatter={(l, p) =>
                        `${l} · source row ${(p?.[0]?.payload.source ?? 0) + 1}`
                      }
                    />
                    {stats.count >= 8 && (
                      <>
                        <ReferenceLine
                          y={3}
                          ifOverflow="extendDomain"
                          stroke="#b98512"
                          strokeDasharray="4 4"
                        />
                        <ReferenceLine
                          y={-3}
                          ifOverflow="extendDomain"
                          stroke="#b98512"
                          strokeDasharray="4 4"
                        />
                      </>
                    )}
                    <ReferenceLine y={0} stroke="#9c978f" />
                    <Bar
                      dataKey="z"
                      radius={[2, 2, 0, 0]}
                      maxBarSize={18}
                      isAnimationActive={false}
                    >
                      {diagnosticRows.map((r) => (
                        <Cell
                          key={r.source}
                          fill={r.outlier ? "#d2a325" : "#8c93a4"}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            )}
            {extras.map((m) => {
              const points = trendData(report, m.key, mode),
                summary = metricStats(report, m.key, mode);
              return (
                <ChartCard
                  key={m.key}
                  kicker="Another perspective"
                  title={`${fieldLabel(m.key)} over observations`}
                  cautions={cautions(
                    report,
                    [m.key, report.timeField ?? ""],
                    mode,
                  )}
                  insight={`${summary.count} numeric observations · mean ${exact(summary.mean)} · median ${exact(summary.median)} · ${mode === "raw" ? "source units" : m.unit || "recorded units"}. Independent scale avoids mixing unrelated quantities.`}
                >
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <AreaChart
                      data={points}
                      margin={{ top: 15, right: 15, left: 0, bottom: 5 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 5"
                        vertical={false}
                        stroke="#ddd8d1"
                      />
                      <XAxis
                        dataKey="label"
                        {...axis}
                        minTickGap={50}
                        tickFormatter={(v) => String(v).slice(0, 10)}
                      />
                      <YAxis {...axis} tickFormatter={compact} width={60} />
                      <Tooltip
                        formatter={(v) => [chartTooltip(v), fieldLabel(m.key)]}
                      />
                      <Area
                        dataKey="value"
                        type="linear"
                        stroke="#343b52"
                        strokeWidth={2}
                        fill="#f1eee8"
                        connectNulls={false}
                        isAnimationActive={false}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </ChartCard>
              );
            })}
          </div>
        </section>
        <section id="statistics" className="statistics-section">
          <div className="section-heading">
            <div>
              <h2>What the numbers mean</h2>
            </div>
            <Caution title="Statistical analysis" messages={metricCautions} />
          </div>
          <div className="statistical-story">
            <div className="statistical-lead" aria-live="polite">
              <h3>{statisticalStory.headline}</h3>
              <p>{statisticalStory.summary}</p>
            </div>
            {!!statisticalStory.takeaways.length && (
              <div className="statistical-takeaways">
                {statisticalStory.takeaways.map((item) => (
                  <article key={item.label}>
                    <p className="takeaway-label">{item.label}</p>
                    <h4>{item.title}</h4>
                    <p>{item.body}</p>
                  </article>
                ))}
              </div>
            )}
            <p className="statistical-sample">{statisticalStory.sampleNote}</p>
            {mode === "raw" && (
              <button
                className="text-button story-compare"
                onClick={() => setMode("cleaned")}
              >
                Compare the cleaned view
              </button>
            )}
          </div>
          <details className="statistics-evidence">
            <summary>
              View the statistics behind this story
              <ChevronDown size={14} />
            </summary>
            <div className="stats-strip">
              {[
                {
                  label: "Mean",
                  value: stats?.mean,
                  note: "Arithmetic average",
                },
                {
                  label: "Median",
                  value: stats?.median,
                  note: "50th percentile",
                },
                {
                  label: "Mode",
                  value: stats?.modes.length
                    ? stats.modes.slice(0, 3).map(exact).join(", ")
                    : "None",
                  note: "Repeated values only",
                },
                {
                  label: "Standard deviation",
                  value: stats?.stdDev,
                  note: "Population σ · ddof = 0",
                },
                {
                  label: "IQR",
                  value: stats?.iqr,
                  note: `Q1 ${compact(stats?.q1)} · Q3 ${compact(stats?.q3)}`,
                },
                {
                  label: "Outlier diagnostics",
                  value: stats?.outliers.length ?? 0,
                  note: "IQR ∪ Z-score ∪ MAD",
                },
              ].map((s) => (
                <div key={s.label}>
                  <span>{s.label}</span>
                  <strong>
                    {typeof s.value === "string" ? s.value : compact(s.value)}
                  </strong>
                  <p>{s.note}</p>
                </div>
              ))}
            </div>
            <details className="method-note">
              <summary>
                <Info size={13} />
                How statistics and outliers are calculated
                <ChevronDown size={13} />
              </summary>
              <p>
                Statistics use only finite, comparable numeric observations in
                the selected mode. Quartiles use linear interpolation at (n −
                1)p. IQR flags values outside Q1 − 1.5×IQR and Q3 + 1.5×IQR (n ≥
                4). Z-scores use population σ and flag |z| &gt; 3 (n ≥ 8).
                Modified Z-scores use 0.6745×(x − median)/MAD and a 3.5
                threshold (n ≥ 5). With zero MAD and IQR, deviations from the
                constant median are flagged. The combined outlier count is a
                union, so a value is counted once. No value is removed solely
                because it is statistically unusual.
              </p>
            </details>
          </details>
        </section>
        <details className="pipeline-section">
          <summary>
            How the pipeline treated this source
            <ChevronDown size={15} />
          </summary>
          <div className="pipeline-body">
            <div className="section-heading">
              <div>
                <h2>How your data was handled</h2>
              </div>
              <span className="pill subtle">
                <Check size={12} />
                All detected issues assigned a treatment
              </span>
            </div>
            <div className="pipeline-steps">
              {report.steps.map((s, i) => (
                <details key={s.name}>
                  <summary>
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    {s.name}
                    <Check size={11} />
                  </summary>
                  <p>{s.detail}</p>
                </details>
              ))}
            </div>
            <p className="pipeline-foot">
              Treatment is not verification. Yellow cautions remain wherever
              data is uncertain, incomplete, excluded, or statistically unusual.
              No invented replacements.
            </p>
          </div>
        </details>
        <section id="records" className="records-section">
          <details className="records-details">
            <summary>
              <div>
                <p className="eyebrow">Source evidence</p>
                <h2>
                  {mode === "raw" ? "Untouched records" : "Treated records"} &
                  inferred schema
                </h2>
              </div>
              <span className="pill subtle">
                {shownRecords.length} records
                <ChevronDown size={13} />
              </span>
            </summary>
            <div className="record-tools">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  try {
                    filterRecords(report, mode, query);
                    setApplied(query.value ? { ...query } : null);
                    setQueryError("");
                  } catch (e) {
                    setQueryError(
                      e instanceof Error ? e.message : "Invalid query",
                    );
                  }
                }}
              >
                <select
                  aria-label="Query field"
                  value={query.field || report.fields[0]?.key || ""}
                  onChange={(e) =>
                    setQuery({ ...query, field: e.target.value })
                  }
                >
                  {report.fields.map((f) => (
                    <option key={f.key} value={f.key}>
                      {fieldLabel(f.key)} · {f.kind}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Query operator"
                  value={query.op}
                  onChange={(e) =>
                    setQuery({
                      ...query,
                      op: e.target.value as RecordQuery["op"],
                    })
                  }
                >
                  <option value="contains">contains</option>
                  <option value="eq">equals</option>
                  <option value="gt">greater than</option>
                  <option value="lt">less than</option>
                </select>
                <input
                  aria-label="Query value"
                  value={query.value}
                  placeholder="Value…"
                  onChange={(e) =>
                    setQuery({
                      ...query,
                      field: query.field || report.fields[0]?.key || "",
                      value: e.target.value,
                    })
                  }
                />
                <button className="btn" type="submit">
                  Apply
                  <ArrowRight size={12} />
                </button>
                {applied && (
                  <button
                    className="btn"
                    type="button"
                    onClick={() => setApplied(null)}
                  >
                    Clear
                  </button>
                )}
              </form>
              {queryError && <p role="alert">{queryError}</p>}
            </div>
            <div className="table-scroll">
              <table data-testid="records-table">
                <thead>
                  <tr>
                    <th>Source row</th>
                    <th>Chronological index</th>
                    <th>State</th>
                    {report.fields.slice(0, 10).map((f) => (
                      <th key={f.key}>
                        {fieldLabel(f.key)}
                        <small>
                          {f.kind}
                          {mode === "cleaned" && f.unit ? ` · ${f.unit}` : ""}
                        </small>
                      </th>
                    ))}
                    <th>Full evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {shownRecords.slice(0, 300).map((r) => (
                    <tr key={r.source}>
                      <td>{r.source + 1}</td>
                      <td>
                        {r.time?.slice(0, 10) ?? "Undated / no temporal field"}
                      </td>
                      <td>
                        <span
                          className={`pill ${mode === "raw" ? "subtle" : r.cautions.length ? "yellow" : "green"}`}
                        >
                          {mode === "raw"
                            ? "Source"
                            : r.cautions.length
                              ? "Active · caution"
                              : "Active"}
                        </span>
                      </td>
                      {report.fields.slice(0, 10).map((f) => (
                        <td key={f.key}>{display(cell(r, f.key, mode))}</td>
                      ))}
                      <td>
                        <details>
                          <summary>Inspect</summary>
                          <pre>
                            {JSON.stringify(
                              {
                                source: r.original,
                                treated: r.clean,
                                processingState: r.state,
                                cautions: r.cautions,
                              },
                              null,
                              2,
                            )}
                          </pre>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!shownRecords.length && (
                <p className="empty-copy">No matching records.</p>
              )}
            </div>
            <p className="record-limit">
              First 300 matching records displayed · export includes all rows,
              including duplicates and excluded versions.
            </p>
            <details className="schema-details">
              <summary>Inferred schema & supplied metadata</summary>
              <pre>
                {JSON.stringify(
                  { metadata: report.metadata, fields: report.fields },
                  null,
                  2,
                )}
              </pre>
            </details>
          </details>
        </section>
        <section id="handling" className="handling-section" tabIndex={-1}>
          <div className="section-heading">
            <div>
              <span className="section-index">The evidence</span>
              <h2>Every issue. Every treatment.</h2>
              <p>
                Every detected anomaly, the treatment it received, and the
                uncertainty that remains.
              </p>
            </div>
            <button
              className="btn"
              onClick={() =>
                download("filesure-treated-data.json", {
                  source,
                  collection: report.collection,
                  chronologicalRecords: report.records.map((r) => ({
                    sourceRow: r.source + 1,
                    time: r.time,
                    state: r.state,
                    values: r.clean,
                    original: r.original,
                    cautions: r.cautions,
                  })),
                  actions: report.actions,
                })
              }
            >
              <ArrowDownToLine size={13} />
              Export treated data
            </button>
          </div>
          <div className="handling-summary">
            {(["corrected", "excluded", "retained", "gap"] as const).map(
              (t) => (
                <button
                  key={t}
                  className={actionFilter === t ? "selected" : ""}
                  onClick={() =>
                    setActionFilter(actionFilter === t ? "all" : t)
                  }
                >
                  <span className={`treatment-dot ${t}`} />
                  <strong>{counts[t]}</strong>
                  {t === "retained"
                    ? "Retained with caution"
                    : t === "gap"
                      ? "Explicit gaps"
                      : t === "excluded"
                        ? "Excluded safely"
                        : "Corrected"}
                </button>
              ),
            )}
            <span className="zero-queue">
              <Check size={13} />
              All detected issues treated
            </span>
          </div>
          <div className="audit-toolbar">
            <div className="search-wrap">
              <Search size={13} />
              <input
                aria-label="Search handling log"
                value={actionSearch}
                onChange={(e) => setActionSearch(e.target.value)}
                placeholder="Search anomalies, fields, or treatments…"
              />
            </div>
            <select
              aria-label="Handling outcome"
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
            >
              <option value="all">All treatments</option>
              <option value="corrected">Corrected</option>
              <option value="excluded">Excluded</option>
              <option value="retained">Retained with caution</option>
              <option value="gap">Explicit gaps</option>
            </select>
            <label className="attention-sort">
              <input
                type="checkbox"
                checked={attentionFirst}
                onChange={(e) => setAttentionFirst(e.target.checked)}
              />
              Uncertainty first
            </label>
            <span>{visibleActions.length} documented actions</span>
          </div>
          <p className="mobile-table-hint">
            Scroll the table to see treatments and before / after evidence.
          </p>
          <div
            className="table-scroll audit-scroll"
            role="region"
            aria-label="Scrollable handling table"
            tabIndex={0}
          >
            <table data-testid="handling-table">
              <thead>
                <tr>
                  <th>Action / source</th>
                  <th>Anomaly or inconsistency</th>
                  <th>How it was handled</th>
                  <th>Outcome</th>
                  <th>Before → after</th>
                </tr>
              </thead>
              <tbody>
                {visibleActions.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.id}</strong>
                      <small>{a.field}</small>
                      <small>
                        {a.rows.length
                          ? `Rows ${a.rows
                              .slice(0, 8)
                              .map((n) => n + 1)
                              .join(
                                ", ",
                              )}${a.rows.length > 8 ? ` +${a.rows.length - 8}` : ""}`
                          : "Dataset-level"}
                      </small>
                    </td>
                    <td>{a.issue}</td>
                    <td>{a.handling}</td>
                    <td>
                      <span
                        className={`pill ${a.caution ? "yellow" : "green"}`}
                      >
                        {a.caution ? (
                          <TriangleAlert size={11} />
                        ) : (
                          <Check size={11} />
                        )}
                        {a.outcome === "retained"
                          ? "Retained · caution"
                          : a.outcome === "gap"
                            ? "Explicit gap"
                            : fieldLabel(a.outcome)}
                      </span>
                    </td>
                    <td>
                      {a.before !== undefined || a.after !== undefined ? (
                        <details>
                          <summary>View evidence</summary>
                          <pre>
                            {JSON.stringify(
                              { before: a.before, after: a.after },
                              null,
                              2,
                            )}
                          </pre>
                        </details>
                      ) : (
                        <span className="muted">No fabricated replacement</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!visibleActions.length && (
              <p className="empty-copy">No actions match this filter.</p>
            )}
          </div>
        </section>
        <EvidenceDialog
          open={dialog !== null}
          title={
            dialog === "values"
              ? "Underlying chart values"
              : "What you should know"
          }
          onClose={() => setDialog(null)}
        >
          {dialog === "values" ? (
            <>
              <p className="dialog-lead">
                {metric ? fieldLabel(metric.key) : "Record count"} · {unit} ·{" "}
                {mode === "raw" ? "untouched source values" : "treated values"}
              </p>
              <div className="dialog-table">
                <table>
                  <thead>
                    <tr>
                      <th scope="col">Period / observation</th>
                      <th scope="col">Source row</th>
                      <th scope="col">Exact value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {series.map((p, i) => (
                      <tr key={`${p.source}-${i}`}>
                        <td>{p.label}</td>
                        <td>{p.source >= 0 ? p.source + 1 : "Explicit gap"}</td>
                        <td className="numeric">{exact(p.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <>
              <p className="dialog-lead">
                {mode === "raw"
                  ? "Raw values have not been corrected or normalized."
                  : "A completed treatment is not independent verification."}
              </p>
              {relevantActions.length ? (
                relevantActions.slice(0, 20).map((a) => (
                  <article className="dialog-issue" key={a.id}>
                    <h3>{a.issue}</h3>
                    <p>{a.handling}</p>
                    {a.before !== undefined && (
                      <details>
                        <summary>Source evidence</summary>
                        <pre>
                          {JSON.stringify(
                            { before: a.before, after: a.after },
                            null,
                            2,
                          )}
                        </pre>
                      </details>
                    )}
                  </article>
                ))
              ) : (
                <p>
                  Source units, missing cells, and numeric text may affect
                  comparisons. Exact original values are available in the
                  evidence table.
                </p>
              )}
              <a
                href="#handling"
                className="text-link"
                onClick={() => {
                  setDialog(null);
                  requestAnimationFrame(() => {
                    const target = document.getElementById("handling");
                    target?.focus({ preventScroll: true });
                    target?.scrollIntoView();
                  });
                }}
              >
                Inspect every treatment
              </a>
            </>
          )}
        </EvidenceDialog>
      </main>
    </div>
  );
}
