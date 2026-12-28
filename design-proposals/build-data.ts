// Read-only adapter: proposals reuse the existing pipeline, without changing the app.
import { writeFileSync, mkdirSync } from "node:fs";
mkdirSync("design-proposals/shared/examples", { recursive: true });
import { demos } from "../lib/demos";
import {
  analyzeAdaptive,
  cell,
  viewRows,
  finite,
  metricStats,
  temporal,
  fieldLabel,
} from "../lib/adaptive";
import { histogram, pearson } from "../lib/statistics";
const data = demos.map((d) => {
  writeFileSync(
    `design-proposals/shared/examples/${d.id}.json`,
    JSON.stringify(d.data, null, 2),
  );
  const r = analyzeAdaptive(d.data),
    primary = r.metrics[0],
    secondary = r.metrics[1],
    group = r.categories[0];
  const modes = Object.fromEntries(
    (["raw", "cleaned"] as const).map((mode) => {
      const rows = viewRows(r, mode),
        observations = rows.filter(
          (row) => !r.company || row.raw.form === "Accounts",
        );
      const points = observations.map((row) => ({
        source: row.source,
        label: String(
          r.timeField
            ? (cell(row, r.timeField, mode) ?? "Undated")
            : `Row ${row.source + 1}`,
        ),
        sort: r.timeField
          ? (temporal(row.clean[r.timeField]) ?? "9999")
          : String(row.source).padStart(5, "0"),
        value: finite(cell(row, primary.key, mode))
          ? cell(row, primary.key, mode)
          : null,
        second:
          secondary && finite(cell(row, secondary.key, mode))
            ? cell(row, secondary.key, mode)
            : null,
        caution: row.cautions.length > 0,
      }));
      if (r.company)
        for (let n = 2016; n <= 2024; n++) {
          if (!points.some((p) => Number(p.sort.slice(0, 4)) === n))
            points.push({
              source: -1,
              label: `${n}-${String(n + 1).slice(-2)}`,
              sort: `${n}-04-01`,
              value: null,
              second: null,
              caution: true,
            });
        }
      points.sort(
        (a, b) => a.sort.localeCompare(b.sort) || a.source - b.source,
      );
      const pairs = points
        .filter((p) => finite(p.value) && finite(p.second))
        .map((p) => ({
          x: p.value as number,
          y: p.second as number,
          label: p.label,
        }));
      const groups = new Map<string, number>();
      for (const row of rows) {
        const label = group
          ? String(cell(row, group.key, mode) ?? "Missing")
          : "Records";
        groups.set(label, (groups.get(label) ?? 0) + 1);
      }
      return [
        mode,
        {
          count: rows.length,
          points,
          stats: metricStats(r, primary.key, mode),
          secondaryStats: secondary
            ? metricStats(r, secondary.key, mode)
            : null,
          histogram: histogram(points.map((p) => p.value).filter(finite)),
          pairs,
          correlation: pearson(pairs),
          groups: [...groups]
            .map(([label, value]) => ({ label, value }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 7),
        },
      ];
    }),
  );
  return {
    id: d.id,
    label: d.label,
    description: d.description,
    title: r.title,
    shape: r.shape,
    count: r.rawCount,
    fields: r.fields.length,
    primaryKey: primary.key,
    primary: fieldLabel(primary.key),
    secondary: secondary ? fieldLabel(secondary.key) : null,
    unit: primary.unit,
    secondaryUnit: secondary?.unit ?? "",
    group: group ? fieldLabel(group.key) : "Record type",
    time: r.timeField ? fieldLabel(r.timeField) : "Source order",
    metadata: r.metadata,
    modes,
    actions: r.actions,
  };
});
writeFileSync(
  "design-proposals/shared/data.js",
  "// Snapshot generated from the existing analysis pipeline. All examples are fictional.\nwindow.PROPOSAL_DATA=" +
    JSON.stringify(data) +
    ";\n",
);
