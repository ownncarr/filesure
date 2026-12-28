import { test } from "node:test";
import assert from "node:assert/strict";
import sample from "../filings.json";
import { analyze, parseDate, queryFilings } from "../lib/pipeline";
const account = (extra: Record<string, unknown> = {}) => ({
  id: "A",
  form: "Accounts",
  filed: "2024-10-30",
  financial_year: "2023-24",
  unit: "lakhs",
  revenue: 20,
  profit: 2,
  ...extra,
});
test("sample: reconcile without destroying source records", () => {
  const r = analyze(sample);
  assert.equal(r.rawCount, 19);
  assert.equal(r.filings.length, 19);
  assert.equal(r.filings.filter((f) => f.state === "duplicate").length, 1);
  assert.equal(r.filings.filter((f) => f.state === "superseded").length, 1);
  assert.equal(
    r.financials.find((p) => p.year === "2021-22")?.revenue,
    41290000,
  );
  assert.equal(r.financials.find((p) => p.year === "2020-21")?.revenue, null);
  assert.equal(r.financials.find((p) => p.year === "2023-24")?.revenue, 891000);
  assert.equal(r.issues.filter((i) => i.code === "revenue_outlier").length, 2);
  assert.ok(r.issues.some((i) => i.code === "loan_chronology"));
  assert.deepEqual(r.directors, ["Meera Joshi", "Farah Khan"]);
  assert.equal(r.shareholders, 5);
  assert.equal(
    r.filings.find((f) => f.source === 6)?.original.filed,
    "29/10/2019",
  );
  assert.deepEqual(
    r.filings.map((f) => f.filed),
    r.filings.map((f) => f.filed).sort(),
  );
  assert.equal(sample.filings[6].filed, "29/10/2019");
});
test("strict calendar validation", () => {
  assert.equal(parseDate("29/02/2024"), "2024-02-29");
  assert.equal(parseDate("2023-02-29"), null);
  assert.equal(parseDate("2024-13-01"), null);
  assert.equal(parseDate("2024-04-31"), null);
});
test("normalize numeric strings and reject negative revenue", () => {
  const r = analyze({ filings: [account({ revenue: "20.50", profit: "-2" })] });
  assert.equal(r.financials[0].revenue, 2050000);
  assert.equal(r.financials[0].profit, -200000);
  const bad = analyze({ filings: [account({ revenue: -4 })] });
  assert.equal(bad.financials[0].revenue, null);
  assert.ok(bad.issues.some((i) => i.code === "invalid_number"));
});
test("conflicting duplicate IDs are quarantined", () => {
  const r = analyze({ filings: [account(), account({ profit: 5 })] });
  assert.ok(r.filings.every((f) => f.state === "invalid"));
  assert.equal(r.financials[0].profit, null);
  assert.ok(
    r.issues.some((i) => i.code === "conflicting_id" && i.status === "review"),
  );
});
test("unmarked accounts are never selected by arbitrary last-write-wins", () => {
  const r = analyze({
    filings: [account(), account({ id: "B", filed: "2024-11-30", profit: 4 })],
  });
  assert.equal(r.financials[0].revenue, null);
  assert.ok(r.issues.some((i) => i.code === "conflicting_accounts"));
});
test("unknown units and missing metrics never become zero", () => {
  const r = analyze({
    filings: [account({ unit: "millions", profit: undefined })],
  });
  assert.equal(r.financials[0].revenue, null);
  assert.equal(r.financials[0].profit, null);
  assert.ok(r.issues.some((i) => i.code === "unknown_unit"));
  assert.ok(r.issues.some((i) => i.code === "missing_metric"));
});
test("invalid records and invalid years are preserved, not charted", () => {
  const r = analyze({
    filings: [null, account({ financial_year: "2023-25", filed: "nonsense" })],
  });
  assert.equal(r.rawCount, 2);
  assert.equal(r.financials.length, 0);
  assert.ok(r.issues.some((i) => i.code === "invalid_year"));
  assert.throws(() => analyze([]), /filings array/);
});
test("deduplication ignores JSON object key order", () => {
  const a = account();
  const b = Object.fromEntries(Object.entries(a).reverse());
  const r = analyze({ filings: [a, b] });
  assert.equal(r.filings.filter((f) => f.state === "duplicate").length, 1);
});
test("typed queries use normalized INR and maintain chronology", () => {
  const r = analyze(sample);
  const rows = queryFilings(r.filings, {
    field: "revenue",
    operator: "gt",
    value: "60000000",
  });
  assert.deepEqual(
    rows.map((f) => f.id),
    ["S1204", "S1266"],
  );
  assert.throws(
    () =>
      queryFilings(r.filings, { field: "form", operator: "gt", value: "4" }),
    /Numeric/,
  );
  assert.equal(
    queryFilings(r.filings, {
      field: "year",
      operator: "equals",
      value: "2023-24",
    }).length,
    1,
  );
});
test("no financial records produces an empty chart dataset", () => {
  const r = analyze({ company: "Empty", filings: [] });
  assert.deepEqual(r.financials, []);
  assert.equal(r.company, "Empty");
});

test("manual corrections rerun checks and preserve immutable source", async () => {
  const { applyCorrections } = await import("../lib/pipeline");
  const r = applyCorrections(sample, [
    {
      source: 17,
      field: "unit",
      value: "crores",
      reason: "Verified against the original document",
    },
  ]);
  assert.equal(
    r.financials.find((p) => p.year === "2023-24")?.revenue,
    89100000,
  );
  assert.equal(r.issues.filter((i) => i.code === "revenue_outlier").length, 0);
  assert.equal(r.filings.find((f) => f.source === 17)?.original.unit, "lakhs");
  assert.equal(r.issues[0].before, "lakhs");
  assert.equal(r.issues[0].after, "crores");
  assert.throws(
    () =>
      applyCorrections(sample, [
        { source: 17, field: "unit", value: "crores", reason: "" },
      ]),
    /reason/,
  );
  assert.equal(sample.filings[17].unit, "lakhs");
});

test("dates and financial years support typed range queries", () => {
  const r = analyze(sample);
  assert.equal(
    queryFilings(r.filings, {
      field: "filed",
      operator: "lt",
      value: "2017-01-01",
    }).length,
    1,
  );
  assert.equal(
    queryFilings(r.filings, { field: "year", operator: "gt", value: "2022-23" })
      .length,
    2,
  );
  assert.throws(
    () =>
      queryFilings(r.filings, {
        field: "filed",
        operator: "gt",
        value: "tomorrow",
      }),
    /Date comparisons/,
  );
});
test("unknown unit names cannot resolve inherited object properties", () => {
  const r = analyze({ filings: [account({ unit: "constructor" })] });
  assert.ok(r.issues.some((i) => i.code === "unknown_unit"));
  assert.equal(r.financials[0].revenue, null);
});
