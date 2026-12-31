import { test } from "node:test";
import assert from "node:assert/strict";
import {
  analyzeAdaptive,
  cell,
  discover,
  numberValue,
  numericValues,
  filterRecords,
  temporal,
  metricStats,
  viewRows,
} from "../lib/adaptive";
import { statistics, histogram, pearson } from "../lib/statistics";
import { demos } from "../lib/demos";
test("statistics: reference results, linear quartiles, population variance", () => {
  const s = statistics([1, 2, 3, 4, 5]);
  assert.equal(s.mean, 3);
  assert.equal(s.median, 3);
  assert.equal(s.q1, 2);
  assert.equal(s.q3, 4);
  assert.equal(s.iqr, 2);
  assert.ok(Math.abs(s.stdDev! - Math.sqrt(2)) < 1e-12);
  assert.deepEqual(s.modes, []);
  assert.equal(s.sum, 15);
  assert.equal(s.mad, 1);
});
test("statistics: modes, constants, empty inputs, robust outlier union", () => {
  assert.deepEqual(statistics([1, 1, 2, 2, 3]).modes, [1, 2]);
  assert.equal(statistics([7, 7, 7]).stdDev, 0);
  assert.equal(statistics([]).mean, null);
  assert.equal(statistics([1, 2, 3, 4, 5, 6, 7, 1000]).outliers.length, 1);
  assert.deepEqual(statistics([1, 1, 1, 1, 1, 100]).outliers, [5]);
  assert.equal(
    histogram([1, 1, 2, 3, 4]).reduce((a, b) => a + b.count, 0),
    5,
  );
  assert.equal(histogram([5, 5]).length, 1);
  assert.ok(
    Math.abs(
      pearson([
        { x: 1, y: 2 },
        { x: 2, y: 4 },
        { x: 3, y: 6 },
      ])! - 1,
    ) < 1e-12,
  );
  assert.equal(pearson([{ x: 1, y: 2 }]), null);
});
test("strict numeric and temporal parsing avoids locale guesses", () => {
  assert.equal(numberValue("₹1,00,000"), 100000);
  assert.equal(numberValue("(1200.5)"), -1200.5);
  assert.equal(numberValue("42%"), 42);
  assert.equal(numberValue("1,5"), null);
  assert.equal(numberValue("NA"), null);
  assert.equal(temporal("2024-02-31"), null);
  assert.equal(temporal("03/04/24"), null);
  assert.equal(temporal("29/02/2024"), "2024-02-29");
});
test("financial raw mode uses original values, cleaned uses INR and version selection", () => {
  const input = demos[0].data;
  const before = JSON.stringify(input),
    r = analyzeAdaptive(input);
  assert.equal(r.rawCount, 19);
  assert.equal(viewRows(r, "cleaned").length, 17);
  assert.equal(r.records.find((x) => x.source === 17)?.raw.revenue, 8.91);
  assert.equal(r.records.find((x) => x.source === 17)?.clean.revenue, 891000);
  assert.equal(r.metrics[0].key, "revenue");
  assert.equal(numericValues(r, "revenue", "raw").length, 10);
  assert.equal(numericValues(r, "revenue", "cleaned").length, 8);
  assert.ok(
    r.actions.some(
      (a) =>
        a.code === "filing_revenue_outlier" &&
        a.outcome === "retained" &&
        a.caution,
    ),
  );
  assert.ok(
    r.actions.some((a) => a.code === "filing_loan_chronology" && a.caution),
  );
  assert.ok(
    r.actions.every(
      (a) =>
        a.handling &&
        ["corrected", "excluded", "retained", "gap"].includes(a.outcome),
    ),
  );
  assert.equal(JSON.stringify(input), before);
  assert.deepEqual(
    r.records.map((r) => r.time),
    r.records.map((r) => r.time).sort(),
  );
});
for (const d of demos.slice(1))
  test(`adaptive fixture: ${d.id} is independently inferred and safely treated`, () => {
    const before = JSON.stringify(d.data);
    const r = analyzeAdaptive(d.data);
    assert.ok(r.rawCount >= 60);
    assert.ok(r.metrics.length >= 2);
    assert.ok(r.timeField);
    assert.ok(r.categories.length);
    assert.ok(r.actions.some((a) => a.outcome === "corrected"));
    assert.ok(r.actions.some((a) => a.caution));
    assert.ok(metricStats(r, r.metrics[0].key, "cleaned").count > 30);
    assert.equal(JSON.stringify(d.data), before);
    assert.ok(r.records.every((record) => record.source < r.rawCount));
    assert.ok(r.actions.every((a) => a.rows.every((s) => s < r.rawCount)));
  });
test("sensor units use scale and offset, without converting unrelated humidity", () => {
  const r = analyzeAdaptive({
    readings: [
      { id: "A", date: "2024-01-01", reading: 68, unit: "F", humidity: 50 },
      { id: "B", date: "2024-01-02", reading: 20, unit: "C", humidity: 55 },
    ],
  });
  assert.ok(Math.abs(Number(r.records[0].clean.reading) - 20) < 1e-10);
  assert.equal(r.records[0].clean.humidity, 50);
  assert.equal(r.metrics.find((f) => f.key === "reading")?.unit, "°C");
});
test("identity conflicts are excluded; bare repeated values remain valid observations", () => {
  const r = analyzeAdaptive([
    { id: "A", date: "2024-01-01", value: 5 },
    { id: "A", date: "2024-01-01", value: 8 },
  ]);
  assert.equal(viewRows(r, "cleaned").length, 0);
  assert.ok(r.actions.some((a) => a.code === "identity_conflict"));
  const values = analyzeAdaptive([1, 1, 1, 2, 3]);
  assert.equal(viewRows(values, "cleaned").length, 5);
  assert.deepEqual(metricStats(values, "value", "cleaned").modes, [1]);
});
test("no identity: identical object observations are retained with caution", () => {
  const r = analyzeAdaptive([
    { date: "2024-01-01", value: 2 },
    { date: "2024-01-01", value: 2 },
  ]);
  assert.equal(viewRows(r, "cleaned").length, 2);
  assert.ok(
    r.actions.some(
      (a) => a.code === "possible_repeat" && a.outcome === "retained",
    ),
  );
});
test("discovery supports multi-collections, alphabetical keys, and column length mismatch", () => {
  const collections = discover({
    a: [{ id: "A", value: 1 }],
    b: [
      { id: "B", value: 2 },
      { id: "C", value: 3 },
    ],
  });
  assert.equal(collections[0].path, "$.b");
  assert.equal(
    analyzeAdaptive({ a: [{ value: 1 }], b: [{ value: 2 }] }, "$.a").collection,
    "$.a",
  );
  const keyed = analyzeAdaptive({ NY: { amount: 1 }, LA: { amount: 2 } });
  assert.equal(keyed.rawCount, 2);
  assert.equal(keyed.shape, "Keyed records");
  const columns = analyzeAdaptive({
    date: ["2024-01-01", "2024-01-02"],
    value: [1],
  });
  assert.equal(columns.shape, "Column arrays");
  assert.equal(columns.rawCount, 2);
  assert.equal(columns.records[1].raw.value, undefined);
  assert.equal(columns.records[1].clean.value, null);
});
test("numbers stored as identifiers remain identifiers; calendar years become temporal fields", () => {
  const r = analyzeAdaptive([
    { id: "0001", year: 2023, amount: "$1,200" },
    { id: "0002", year: 2024, amount: 2000 },
  ]);
  assert.equal(r.fields.find((f) => f.key === "id")?.kind, "category");
  assert.equal(r.fields.find((f) => f.key === "year")?.kind, "year");
  assert.equal(r.metrics[0].key, "amount");
  assert.equal(r.records[0].clean.id, "0001");
  assert.equal(r.records[0].time, "2023-01-01");
});
test("mode-specific queries do not coerce source numeric text", () => {
  const r = analyzeAdaptive([
    { date: "2024-01-01", value: "50" },
    { date: "2024-01-02", value: 20 },
  ]);
  assert.equal(
    filterRecords(r, "raw", { field: "value", op: "gt", value: "30" }).length,
    0,
  );
  assert.equal(
    filterRecords(r, "cleaned", { field: "value", op: "gt", value: "30" })
      .length,
    1,
  );
  assert.equal(
    filterRecords(r, "cleaned", {
      field: "date",
      op: "lt",
      value: "2024-01-02",
    }).length,
    1,
  );
  assert.throws(
    () =>
      filterRecords(r, "raw", { field: "date", op: "gt", value: "bad date" }),
    /valid date/,
  );
});
test("empty, categorical, scalar, nested, and escaped-dot records are supported", () => {
  assert.equal(analyzeAdaptive([]).rawCount, 0);
  assert.equal(analyzeAdaptive(null).rawCount, 1);
  assert.equal(analyzeAdaptive(["a", "b", "b"]).metrics.length, 0);
  const r = analyzeAdaptive([{ a: { b: 3 }, "a.b": 2 }]);
  assert.equal(Object.keys(r.records[0].raw).length, 2);
  assert.equal(r.records[0].raw["a.b"], 3);
  assert.equal(r.records[0].raw["a\\.b"], 2);
});
test("unrecognized and mixed currencies are not added together", () => {
  const r = analyzeAdaptive([
    { id: "A", amount: 100, currency: "INR" },
    { id: "B", amount: 200, currency: "USD" },
  ]);
  assert.ok(
    r.actions.some(
      (a) =>
        a.code === "incompatible_unit" && a.outcome === "excluded" && a.caution,
    ),
  );
  assert.equal(numericValues(r, "amount", "cleaned").length, 1);
  assert.equal(numericValues(r, "amount", "raw").length, 2);
});

test("currency symbols establish units and never silently override a conflicting currency", () => {
  const r = analyzeAdaptive([
    { id: "A", amount: "₹100" },
    { id: "B", amount: "$200" },
  ]);
  assert.equal(numericValues(r, "amount", "raw").length, 0);
  assert.equal(numericValues(r, "amount", "cleaned").length, 1);
  assert.ok(r.actions.some((a) => a.code === "incompatible_unit"));
  const conflict = analyzeAdaptive([{ amount: "$200", currency: "INR" }]);
  assert.equal(numericValues(conflict, "amount", "cleaned").length, 0);
  assert.ok(conflict.actions.some((a) => a.caution));
});
test("percentage/fraction ambiguity is retained with a local caution, never guessed", () => {
  const r = analyzeAdaptive([{ rate: "65%" }, { rate: 0.7 }]);
  assert.deepEqual(numericValues(r, "rate", "cleaned"), [65, 0.7]);
  assert.ok(
    r.actions.some(
      (a) => a.code === "percentage_scale" && a.outcome === "retained",
    ),
  );
});
test("valid null financial years on event filings are not treated as missing periods", () => {
  const r = analyzeAdaptive(demos[0].data);
  assert.ok(
    !r.actions.some(
      (a) => a.code === "missing_time" && a.field === "financial_year",
    ),
  );
});
test("filing domain rules compose with generic currency/date/case normalization", () => {
  const r = analyzeAdaptive({
    filings: [
      {
        id: "A",
        form: "accounts",
        filed: "29/10/2024",
        financial_year: "FY 2023/24",
        unit: "Lakhs",
        revenue: "1,200",
        profit: "120",
      },
    ],
  });
  assert.equal(r.records[0].clean.revenue, 120000000);
  assert.equal(r.records[0].clean.financial_year, "2023-24");
  assert.equal(r.records[0].clean.filed, "2024-10-29");
  assert.ok(r.actions.some((a) => a.code === "form_name"));
});

test("real pipeline progress emits ordered stages without changing the analysis", () => {
  const stages: number[] = [];
  const input = demos[0].data;
  const report = analyzeAdaptive(input, undefined, (step) => stages.push(step));
  assert.deepEqual(stages, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(report, analyzeAdaptive(input));
});
