import { analyze, parseDate, type Row } from "./pipeline";
import { statistics, type Statistics } from "./statistics";
export type Mode = "raw" | "cleaned";
export type Action = {
  id: string;
  code: string;
  field: string;
  rows: number[];
  issue: string;
  handling: string;
  outcome: "corrected" | "excluded" | "retained" | "gap";
  caution: boolean;
  before?: unknown;
  after?: unknown;
};
export type Collection = { path: string; records: unknown[]; shape: string };
export type Profile = {
  key: string;
  kind: "number" | "date" | "year" | "category" | "boolean" | "structured";
  present: number;
  missing: number;
  distinct: number;
  unit: string;
  numericCount: number;
};
export type RecordEntry = {
  source: number;
  path: string;
  raw: Row;
  clean: Row;
  original: unknown;
  state: "active" | "duplicate" | "superseded" | "excluded";
  time: string | null;
  label: string;
  cautions: string[];
};
export type AdaptiveReport = {
  title: string;
  metadata: Row;
  collection: string;
  shape: string;
  collections: { path: string; count: number; shape: string }[];
  records: RecordEntry[];
  fields: Profile[];
  metrics: Profile[];
  categories: Profile[];
  timeField: string | null;
  orderField: string | null;
  actions: Action[];
  steps: { name: string; detail: string }[];
  rawCount: number;
  company: boolean;
};
const isObject = (v: unknown): v is Row =>
  v !== null && typeof v === "object" && !Array.isArray(v);
export const finite = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const blank = (v: unknown) =>
  v === undefined ||
  v === null ||
  (typeof v === "string" &&
    ["", "n/a", "na", "null", "none", "-", "—", "unknown"].includes(
      v.trim().toLowerCase(),
    ));
const idField = (k: string) =>
  /(^|[._])(id|uuid|sku|code|zip|postal|phone|account_number)([._]|$)/i.test(
    k,
  ) || /Id$/.test(k);
const dateField = (k: string) =>
  /(date|timestamp|filed|joined|shipped|delivered|^time$)/i.test(k);
const canonical = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canonical).join(",")}]`
    : isObject(v)
      ? `{${Object.keys(v)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${canonical(v[k])}`)
          .join(",")}}`
      : (JSON.stringify(v) ?? "null");
export function numberValue(v: unknown): number | null {
  if (finite(v)) return v;
  if (typeof v !== "string" || blank(v)) return null;
  let s = v.trim().replace(/^(₹|\$|€|£)\s*/, "");
  const parentheses = /^\(.*\)$/.test(s);
  if (parentheses) s = s.slice(1, -1);
  // Commas are only removed for explicit Western or Indian thousands grouping.
  if (s.includes(",")) {
    if (
      !/^-?\d{1,3}(,\d{3})+(\.\d+)?%?$/.test(s) &&
      !/^-?\d{1,2}(,\d{2})*,\d{3}(\.\d+)?%?$/.test(s)
    )
      return null;
    s = s.replaceAll(",", "");
  }
  s = s.replace(/%$/, "");
  if (!/^-?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s) * (parentheses ? -1 : 1);
  return Number.isFinite(n) ? n : null;
}
export function fiscalYear(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = /^(?:FY\s*)?(\d{4})[-/](\d{2}|\d{4})$/i.exec(v.trim());
  if (!m) return null;
  const start = Number(m[1]),
    end = Number(m[2]);
  if ((start + 1) % 100 !== end % 100) return null;
  return `${m[1]}-${String(end % 100).padStart(2, "0")}`;
}
const calendarYear = (v: unknown): string | null =>
  ((typeof v === "number" && Number.isInteger(v)) || typeof v === "string") &&
  /^\d{4}$/.test(String(v)) &&
  Number(v) >= 1000 &&
  Number(v) <= 9998
    ? String(v)
    : null;
export function temporal(v: unknown): string | null {
  const calendar = calendarYear(v);
  if (calendar) return `${calendar}-01-01`;
  const fy = fiscalYear(v);
  if (fy) return `${fy.slice(0, 4)}-04-01`;
  const plain = parseDate(v);
  if (plain) return plain;
  if (
    typeof v === "string" &&
    /^\d{4}-\d{2}$/.test(v) &&
    Number(v.slice(-2)) >= 1 &&
    Number(v.slice(-2)) <= 12
  )
    return `${v}-01`;
  if (
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(
      v,
    ) &&
    parseDate(v.slice(0, 10))
  ) {
    const d = new Date(v);
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  }
  return null;
}
function flatten(v: Row, prefix = "", depth = 0): Row {
  const out: Row = Object.create(null);
  for (const [key, value] of Object.entries(v)) {
    const safeKey = key.replaceAll("\\", "\\\\").replaceAll(".", "\\.");
    const path = prefix ? `${prefix}.${safeKey}` : safeKey;
    if (isObject(value) && Object.keys(value).length && depth < 6)
      Object.assign(out, flatten(value, path, depth + 1));
    else out[path] = value;
  }
  return out;
}
export function discover(input: unknown): Collection[] {
  const found: Collection[] = [];
  let seen = 0;
  function walk(v: unknown, path: string, depth: number) {
    if (++seen > 50000) throw new Error("JSON has too many nested nodes.");
    if (depth > 12) throw new Error("JSON nesting exceeds 12 levels.");
    if (Array.isArray(v)) {
      if (v.length > 10000)
        throw new Error("A collection can contain at most 10,000 records.");
      found.push({
        path,
        records: v,
        shape: v.some(isObject) ? "Record array" : "Value array",
      });
      return;
    }
    if (!isObject(v)) return;
    const entries = Object.entries(v),
      arrays = entries.filter(([, x]) => Array.isArray(x));
    if (
      arrays.length >= 2 &&
      arrays.every(([, x]) =>
        (x as unknown[]).every((y) => !isObject(y) && !Array.isArray(y)),
      )
    ) {
      const length = Math.max(
        ...arrays.map(([, x]) => (x as unknown[]).length),
      );
      if (length > 10000)
        throw new Error("A collection can contain at most 10,000 records.");
      found.push({
        path: `${path}::columns`,
        records: Array.from({ length }, (_, i) =>
          Object.fromEntries(arrays.map(([k, a]) => [k, (a as unknown[])[i]])),
        ),
        shape: "Column arrays",
      });
    }
    if (
      entries.length >= 2 &&
      entries.every(([, x]) => isObject(x)) &&
      (entries.some(([k]) => /\d/.test(k)) ||
        Object.keys(entries[0][1] as Row).some((k) =>
          entries.every(([, v]) => Object.hasOwn(v as Row, k)),
        ))
    ) {
      found.push({
        path: `${path}::values`,
        records: entries.map(([key, value]) => ({
          _record_key: key,
          ...(value as Row),
        })),
        shape: "Keyed records",
      });
      return;
    }
    for (const [k, x] of entries)
      if (Array.isArray(x) || isObject(x)) walk(x, `${path}.${k}`, depth + 1);
  }
  walk(input, "$", 0);
  if (!found.length)
    found.push({
      path: "$",
      records: isObject(input) ? [input] : [{ value: input }],
      shape: isObject(input) ? "Single object" : "Scalar value",
    });
  return found.sort(
    (a, b) =>
      (a.shape === "Value array" ? 1 : 0) -
        (b.shape === "Value array" ? 1 : 0) ||
      b.records.length - a.records.length ||
      (a.shape === "Column arrays"
        ? -1
        : b.shape === "Column arrays"
          ? 1
          : 0) ||
      a.path.localeCompare(b.path),
  );
}
const titleCase = (s: string) =>
  s
    .replaceAll("_", " ")
    .replaceAll(".", " › ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^./, (s) => s.toUpperCase());
export const fieldLabel = titleCase;
export function analyzeAdaptive(
  input: unknown,
  selected?: string,
  onStage?: (step: number) => void,
): AdaptiveReport {
  onStage?.(0);
  const collections = discover(input);
  const collection =
    collections.find((c) => c.path === selected) ??
    collections.find((c) => c.path === "$.filings") ??
    collections[0];
  const actions: Action[] = [];
  const add = (a: Omit<Action, "id">) =>
    actions.push({
      ...a,
      id: `A${String(actions.length + 1).padStart(3, "0")}`,
    });
  const records: RecordEntry[] = collection.records.map((original, source) => {
    const raw = isObject(original) ? flatten(original) : { value: original };
    return {
      source,
      path: `${collection.path}[${source}]`,
      raw,
      clean: { ...raw },
      original,
      state: "active",
      time: null,
      label: `Row ${source + 1}`,
      cautions: [],
    };
  });
  if (collection.shape === "Column arrays" && isObject(input))
    add({
      code: "column_alignment",
      field: "*",
      rows: [],
      issue: "Column arrays were aligned by source index.",
      handling:
        "Unequal column lengths become explicit nulls; original arrays are retained in the export.",
      outcome: "corrected",
      caution: true,
    });
  const keys = [...new Set(records.flatMap((r) => Object.keys(r.raw)))];
  if (keys.length > 250)
    throw new Error("A collection can contain at most 250 flattened fields.");
  onStage?.(1);
  const fields: Profile[] = keys.map((key) => {
    const values = records.map((r) => r.raw[key]),
      present = values.filter((v) => !blank(v)),
      numbers = present.filter((v) => numberValue(v) !== null).length;
    const years = present.filter(
        (v) =>
          fiscalYear(v) ||
          (/(^|[._])(year|period)$/.test(key) && calendarYear(v)),
      ).length,
      dates = present.filter(
        (v) =>
          typeof v === "string" &&
          temporal(v) &&
          !fiscalYear(v) &&
          !calendarYear(v),
      ).length;
    const bools = present.filter(
      (v) =>
        typeof v === "boolean" ||
        (typeof v === "string" && /^(true|false)$/i.test(v.trim())),
    ).length;
    let kind: Profile["kind"] =
      present.length && years / present.length >= 0.6
        ? "year"
        : present.length && dates / present.length >= 0.6
          ? "date"
          : present.length && bools / present.length >= 0.8
            ? "boolean"
            : present.length && numbers / present.length >= 0.5 && !idField(key)
              ? "number"
              : present.some((v) => isObject(v) || Array.isArray(v))
                ? "structured"
                : "category";
    if (
      dateField(key) &&
      !idField(key) &&
      kind === "category" &&
      present.length
    )
      kind = "date";
    if (idField(key)) kind = "category";
    return {
      key,
      kind,
      present: present.length,
      missing: values.length - present.length,
      distinct: new Set(present.map(canonical)).size,
      unit: "",
      numericCount: numbers,
    };
  });
  const metrics = fields.filter(
    (f) =>
      f.kind === "number" && !/(^|[._])(year|revision|version)$/.test(f.key),
  );
  const unitKeys = keys.filter((k) => /(^|[._])(unit|units|currency)$/.test(k));
  onStage?.(2);
  for (const r of records) {
    for (const f of fields) {
      const v = r.raw[f.key];
      if (blank(v)) {
        r.clean[f.key] = null;
        if (typeof v === "string")
          add({
            code: "missing_marker",
            field: f.key,
            rows: [r.source],
            issue: "A text marker represents missing data.",
            handling:
              "Standardized the explicit missing marker to null; retained a gap and preserved the source spelling.",
            outcome: "gap",
            caution: true,
            before: v,
            after: null,
          });
        continue;
      }
      if (f.kind === "number") {
        const n = numberValue(v);
        r.clean[f.key] = n;
        if (n === null)
          add({
            code: "invalid_numeric",
            field: f.key,
            rows: [r.source],
            issue: `Non-numeric value in ${f.key}.`,
            handling:
              "Excluded this cell from numeric calculations; preserved its source value.",
            outcome: "excluded",
            caution: true,
            before: v,
            after: null,
          });
        else if (!finite(v))
          add({
            code: "numeric_coercion",
            field: f.key,
            rows: [r.source],
            issue:
              "A measure was encoded as text or formatted currency/percentage.",
            handling:
              "Parsed explicit numeric syntax. Percentages remain in percentage points, without assuming a fraction.",
            outcome: "corrected",
            caution: false,
            before: v,
            after: n,
          });
      } else if (f.kind === "date" || f.kind === "year") {
        const t =
          f.kind === "year" ? (fiscalYear(v) ?? calendarYear(v)) : temporal(v);
        r.clean[f.key] = t;
        if (!t)
          add({
            code: "invalid_temporal",
            field: f.key,
            rows: [r.source],
            issue: `Invalid or ambiguous ${f.kind} value.`,
            handling:
              "Replaced the analysis value with null; placed undated rows after dated rows. No date guessed.",
            outcome: "excluded",
            caution: true,
            before: v,
            after: null,
          });
        else if (t !== v)
          add({
            code: "temporal_format",
            field: f.key,
            rows: [r.source],
            issue: "Inconsistent date or financial-year formatting.",
            handling:
              "Converted a supported, unambiguous temporal value to a canonical format.",
            outcome: "corrected",
            caution: false,
            before: v,
            after: t,
          });
      } else if (f.kind === "boolean" && typeof v === "string") {
        r.clean[f.key] = v.trim().toLowerCase() === "true";
        add({
          code: "boolean_format",
          field: f.key,
          rows: [r.source],
          issue: "Boolean stored as text.",
          handling: "Converted explicit true/false text to boolean.",
          outcome: "corrected",
          caution: false,
          before: v,
          after: r.clean[f.key],
        });
      } else if (typeof v === "string" && v !== v.trim()) {
        r.clean[f.key] = v.trim();
        add({
          code: "whitespace",
          field: f.key,
          rows: [r.source],
          issue: "Leading or trailing whitespace.",
          handling: "Trimmed outer whitespace; original source preserved.",
          outcome: "corrected",
          caution: false,
          before: v,
          after: r.clean[f.key],
        });
      }
    }
  }
  // Category variants are reconciled only to an observed spelling, never a guessed label.
  for (const f of fields.filter(
    (f) =>
      f.kind === "category" &&
      !idField(f.key) &&
      !/(name|note|description|address)/i.test(f.key),
  )) {
    const variants = new Map<string, Map<string, number>>();
    for (const r of records) {
      const v = r.clean[f.key];
      if (typeof v !== "string") continue;
      const k = v.toLowerCase();
      const m = variants.get(k) ?? new Map();
      m.set(v, (m.get(v) ?? 0) + 1);
      variants.set(k, m);
    }
    for (const m of variants.values())
      if (m.size > 1) {
        const winner = [...m].sort(
          (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
        )[0][0];
        for (const r of records) {
          const v = r.clean[f.key];
          if (typeof v === "string" && m.has(v) && v !== winner) {
            r.clean[f.key] = winner;
            add({
              code: "category_case",
              field: f.key,
              rows: [r.source],
              issue: "Category differs only in letter case.",
              handling:
                "Grouped under the most frequent observed spelling; no semantic categories merged.",
              outcome: "corrected",
              caution: false,
              before: v,
              after: winner,
            });
          }
        }
      }
  }
  // Unit families deliberately prevent addition of incompatible quantities or currencies.
  const conversions: Record<
    string,
    { family: string; unit: string; scale: number; offset?: number }
  > = {
    rupees: { family: "INR", unit: "INR", scale: 1 },
    inr: { family: "INR", unit: "INR", scale: 1 },
    lakhs: { family: "INR", unit: "INR", scale: 1e5 },
    crores: { family: "INR", unit: "INR", scale: 1e7 },
    usd: { family: "USD", unit: "USD", scale: 1 },
    eur: { family: "EUR", unit: "EUR", scale: 1 },
    gbp: { family: "GBP", unit: "GBP", scale: 1 },
    c: { family: "temperature", unit: "°C", scale: 1 },
    celsius: { family: "temperature", unit: "°C", scale: 1 },
    f: {
      family: "temperature",
      unit: "°C",
      scale: 5 / 9,
      offset: (-32 * 5) / 9,
    },
    fahrenheit: {
      family: "temperature",
      unit: "°C",
      scale: 5 / 9,
      offset: (-32 * 5) / 9,
    },
    wh: { family: "energy", unit: "kWh", scale: 0.001 },
    kwh: { family: "energy", unit: "kWh", scale: 1 },
    mwh: { family: "energy", unit: "kWh", scale: 1000 },
    ms: { family: "duration", unit: "seconds", scale: 0.001 },
    seconds: { family: "duration", unit: "seconds", scale: 1 },
    minutes: { family: "duration", unit: "seconds", scale: 60 },
    kg: { family: "weight", unit: "kg", scale: 1 },
    g: { family: "weight", unit: "kg", scale: 0.001 },
  };
  for (const f of metrics) {
    const explicit = keys.find(
      (k) => k === `${f.key}_unit` || k === `${f.key}.unit`,
    );
    let unitKey =
      explicit ??
      unitKeys.find(
        (k) =>
          /currency/.test(k) &&
          /(amount|revenue|profit|cost|salary|price|sales|spend|total)/i.test(
            f.key,
          ),
      ) ??
      unitKeys.find(
        (k) =>
          !k.includes(".") &&
          (metrics.length === 1 ||
            /(revenue|profit|value|reading|amount|consumption|duration)/i.test(
              f.key,
            )),
      );
    const symbols: Record<string, string> = {
      "₹": "inr",
      $: "usd",
      "€": "eur",
      "£": "gbp",
    };
    const symbolUnit = (v: unknown) =>
      typeof v === "string" ? (symbols[v.trim()[0]] ?? null) : null;
    const rootCurrency =
      isObject(input) &&
      typeof input.currency === "string" &&
      /(amount|revenue|profit|cost|salary|price|sales|spend|total)/i.test(f.key)
        ? input.currency
        : null;
    if (
      !unitKey &&
      (rootCurrency || records.some((r) => symbolUnit(r.raw[f.key])))
    ) {
      unitKey = `$detected_unit:${f.key}`;
      for (const r of records)
        r.clean[unitKey] = symbolUnit(r.raw[f.key]) ?? rootCurrency;
    }
    if (!unitKey) {
      const suffix = /(?:_|\.)(inr|usd|eur|gbp|kg|km|kwh|percent)$/i
        .exec(f.key)?.[1]
        ?.toLowerCase();
      if (suffix)
        f.unit =
          suffix === "percent" ? "percentage points" : suffix.toUpperCase();
      const percentSyntax = records.some(
        (r) =>
          typeof r.raw[f.key] === "string" &&
          String(r.raw[f.key]).trim().endsWith("%"),
      );
      if (percentSyntax) {
        f.unit = "percentage points";
        const fractional = records.filter(
          (r) =>
            finite(r.clean[f.key]) &&
            Number(r.clean[f.key]) > 0 &&
            Number(r.clean[f.key]) < 1,
        );
        if (fractional.length)
          add({
            code: "percentage_scale",
            field: f.key,
            rows: fractional.map((r) => r.source),
            issue:
              "Fractional-sized numbers coexist with explicit percentage strings.",
            handling:
              "Kept the explicit numeric magnitudes without multiplying by 100; marked the series with a scale-ambiguity caution.",
            outcome: "retained",
            caution: true,
          });
      }
      continue;
    }
    const populated = records.filter((r) => finite(r.clean[f.key]));
    const observed = populated
      .map((r) =>
        String(r.clean[unitKey] ?? "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean);
    const unknown = [
      ...new Set(observed.filter((u) => !Object.hasOwn(conversions, u))),
    ];
    const families = [
      ...new Set(
        observed
          .filter((u) => Object.hasOwn(conversions, u))
          .map((u) => conversions[u].family),
      ),
    ].sort();
    // A single consistently supplied custom unit is still useful; do not invent a conversion.
    if (!families.length && unknown.length === 1) {
      f.unit = unknown[0];
      for (const r of populated)
        if (blank(r.clean[unitKey])) {
          r.clean[f.key] = null;
          add({
            code: "missing_custom_unit",
            field: f.key,
            rows: [r.source],
            issue:
              "A numeric observation has no unit while other rows specify one.",
            handling:
              "Excluded the unlabelled cell from the comparable-unit series; source value retained.",
            outcome: "excluded",
            caution: true,
            before: r.raw[f.key],
            after: null,
          });
        }
      continue;
    }
    const chosen =
      families.length === 1
        ? families[0]
        : families.length > 1
          ? families[0]
          : null;
    f.unit = chosen
      ? Object.values(conversions).find((c) => c.family === chosen)!.unit
      : "";
    for (const r of populated) {
      const token = String(r.clean[unitKey] ?? "")
          .trim()
          .toLowerCase(),
        c = Object.hasOwn(conversions, token) ? conversions[token] : null;
      const symbol = symbolUnit(r.raw[f.key]);
      const symbolConflict =
        symbol && c && conversions[symbol].family !== c.family;
      if (!c || !chosen || c.family !== chosen || symbolConflict) {
        r.clean[f.key] = null;
        add({
          code: "incompatible_unit",
          field: f.key,
          rows: [r.source],
          issue: `Missing, unsupported, or incompatible unit (${token || "not supplied"}${symbolConflict ? "; currency symbol conflicts" : ""}).`,
          handling: chosen
            ? `Excluded this cell from the ${f.unit} series. Multiple currencies/quantities are never silently summed; inspect or select another collection.`
            : "Excluded cell rather than combining unknown units.",
          outcome: "excluded",
          caution: true,
          before: { value: r.raw[f.key], unit: token },
          after: null,
        });
      } else if (c.scale !== 1 || c.offset) {
        const before = r.clean[f.key];
        r.clean[f.key] = Number(before) * c.scale + (c.offset ?? 0);
        add({
          code: "unit_conversion",
          field: f.key,
          rows: [r.source],
          issue: `${token} differs from the canonical ${c.unit} unit.`,
          handling: `Applied explicit conversion to ${c.unit}; source amount and source unit preserved.`,
          outcome: "corrected",
          caution: false,
          before,
          after: r.clean[f.key],
        });
      }
    }
  }
  onStage?.(3);
  const company =
    collection.path === "$.filings" &&
    isObject(input) &&
    Array.isArray(input.filings) &&
    input.filings.some(
      (v) =>
        isObject(v) &&
        ["accounts", "incorporation"].includes(
          String(v.form).trim().toLowerCase(),
        ),
    );
  let companyDetails: Row = {};
  if (company) {
    const formNames = [
      "Accounts",
      "Annual return",
      "Incorporation",
      "Share allotment",
      "Director joined",
      "Director left",
      "Loan registered",
      "Loan repaid",
    ];
    const prepared = collection.records.map((raw, source) => {
      if (!isObject(raw)) return raw;
      const parsed: Row = { ...raw };
      if (typeof raw.form === "string") {
        const canonical = formNames.find(
          (f) => f.toLowerCase() === raw.form!.toString().trim().toLowerCase(),
        );
        if (canonical && canonical !== raw.form) {
          parsed.form = canonical;
          records[source].clean.form = canonical;
          add({
            code: "form_name",
            field: "form",
            rows: [source],
            issue:
              "A recognized filing form used inconsistent casing or whitespace.",
            handling:
              "Mapped the exact case-insensitive form label to its canonical domain label.",
            outcome: "corrected",
            caution: false,
            before: raw.form,
            after: canonical,
          });
        }
      }
      if (fiscalYear(raw.financial_year))
        parsed.financial_year = fiscalYear(raw.financial_year);
      for (const key of [
        "revenue",
        "profit",
        "capital_inr",
        "raised_inr",
        "amount_inr",
        "shares",
        "shareholders",
      ])
        if (!blank(raw[key]) && numberValue(raw[key]) !== null)
          parsed[key] = numberValue(raw[key]);
      if (typeof raw.unit === "string")
        parsed.unit = raw.unit.trim().toLowerCase();
      return parsed;
    });
    const domain = analyze({ ...(input as Row), filings: prepared });
    companyDetails = {
      directors_latest_recorded: domain.directors,
      shareholders_latest_recorded: domain.shareholders,
      incorporation_capital_inr: domain.capital,
      incorporated:
        domain.filings.find((f) => f.form === "Incorporation")?.filed ?? null,
    };
    for (const d of domain.filings) {
      const r = records[d.source];
      r.state = d.state === "invalid" ? "excluded" : d.state;
      if (d.form === "Accounts") {
        r.clean.revenue = finite(r.clean.revenue) ? d.revenue : null;
        r.clean.profit = finite(r.clean.profit) ? d.profit : null;
      }
    }
    for (const f of metrics)
      if (["revenue", "profit"].includes(f.key)) f.unit = "INR";
    const genericCodes = new Set([
      "date_format",
      "numeric_string",
      "unit_normalized",
    ]);
    for (const i of domain.issues)
      if (!genericCodes.has(i.code))
        add({
          code: `filing_${i.code}`,
          field:
            i.code === "revenue_outlier"
              ? "revenue"
              : i.code === "missing_accounts"
                ? "revenue"
                : "*",
          rows: i.sources,
          issue: i.title + (i.detail ? ` · ${i.detail}` : ""),
          handling:
            i.status === "fixed"
              ? i.handling
              : `${i.handling} Treatment complete: ${i.code.startsWith("missing") ? "left as an explicit gap" : i.code.startsWith("conflicting") ? "excluded from aggregates" : "retained as reported with a caution on affected visuals"}.`,
          outcome:
            i.status === "fixed"
              ? "corrected"
              : i.code.startsWith("missing")
                ? "gap"
                : i.code.startsWith("conflicting")
                  ? "excluded"
                  : "retained",
          caution: i.status === "review",
          before: i.before,
          after: i.after,
        });
  } else {
    const id = fields.find((f) =>
      /(^|[._])(id|uuid|record_id|order_id|employee_id|shipment_id)$/.test(
        f.key,
      ),
    )?.key;
    const seen = new Map<string, RecordEntry[]>();
    for (const r of records) {
      const k =
        id && !blank(r.clean[id])
          ? `id:${canonical(r.clean[id])}`
          : `content:${canonical(r.clean)}`;
      seen.set(k, [...(seen.get(k) ?? []), r]);
    }
    for (const rows of seen.values())
      if (rows.length > 1) {
        if (!id || rows.some((r) => blank(r.clean[id]))) {
          if (
            rows.every(
              (r) => isObject(r.original) && Object.keys(r.raw).length > 1,
            )
          )
            add({
              code: "possible_repeat",
              field: "*",
              rows: rows.map((r) => r.source),
              issue: "Identical observations without a unique identity.",
              handling:
                "Retained all observations with a caution; repetition alone is not proof of duplication.",
              outcome: "retained",
              caution: true,
            });
          continue;
        }
        const identical = rows.every(
          (r) => canonical(r.clean) === canonical(rows[0].clean),
        );
        let winner: RecordEntry | null = null;
        if (!identical) {
          const revised = rows.filter((r) =>
            Object.values(r.clean).some(
              (v) => typeof v === "string" && /^revised$/i.test(v),
            ),
          );
          const dt = fields.find((f) => f.kind === "date")?.key;
          if (
            revised.length === 1 &&
            dt &&
            temporal(revised[0].clean[dt]) &&
            rows.every(
              (r) =>
                temporal(r.clean[dt]) &&
                temporal(r.clean[dt])! <= temporal(revised[0].clean[dt])!,
            )
          )
            winner = revised[0];
        }
        if (identical) rows.slice(1).forEach((r) => (r.state = "duplicate"));
        else if (winner)
          rows
            .filter((r) => r !== winner)
            .forEach((r) => (r.state = "superseded"));
        else rows.forEach((r) => (r.state = "excluded"));
        add({
          code: identical
            ? "duplicate"
            : winner
              ? "revision"
              : "identity_conflict",
          field: id ?? "*",
          rows: rows.map((r) => r.source),
          issue: identical
            ? "Repeated records match after normalization."
            : winner
              ? "An explicit later revision replaces earlier versions."
              : "The same identity contains conflicting values.",
          handling: identical
            ? "Counted once; all original rows remain accessible."
            : winner
              ? "Selected the sole explicitly revised, latest-dated version; retained every earlier version."
              : "Quarantined every conflicting version from aggregates. No arbitrary winner chosen.",
          outcome: identical || winner ? "corrected" : "excluded",
          caution: !identical && !winner,
          before: rows.map((r) => r.raw),
        });
      }
  }
  onStage?.(4);
  const timeFields = fields
    .filter((f) => f.kind === "date" || f.kind === "year")
    .sort((a, b) => {
      const score = (f: Profile) =>
        f.present +
        (company && f.key === "financial_year" ? 10000 : 0) +
        (/^(date|timestamp|filed|time|month)$/.test(f.key) ? 10 : 0);
      return score(b) - score(a);
    });
  const timeField = timeFields[0]?.key ?? null;
  const orderField = company && keys.includes("filed") ? "filed" : timeField;
  for (const r of records) {
    r.time = orderField ? temporal(r.clean[orderField]) : null;
    r.label =
      timeField && r.clean[timeField] != null
        ? String(r.clean[timeField])
        : `Row ${r.source + 1}`;
  }
  records.sort(
    (a, b) =>
      (a.time ?? "9999").localeCompare(b.time ?? "9999") || a.source - b.source,
  );
  onStage?.(5);
  // Statistical diagnostics act on comparable, active observations only. An outlier is not proof of error.
  for (const f of metrics) {
    const active = records.filter(
      (r) => r.state === "active" && finite(r.clean[f.key]),
    );
    const values = active.map((r) => r.clean[f.key] as number);
    const stats = statistics(values);
    for (const i of stats.outliers)
      add({
        code: "statistical_outlier",
        field: f.key,
        rows: [active[i].source],
        issue: `Unusual ${f.key}: IQR / Z-score / MAD diagnostic.`,
        handling: `Retained the observed value with a yellow caution. n=${stats.count}; z=${stats.zScores[i].toFixed(2)}; Q1=${stats.q1}; Q3=${stats.q3}. No winsorization or imputation assumed.`,
        outcome: "retained",
        caution: true,
        before: values[i],
        after: values[i],
      });
    if (!company) {
      const missing = records.filter(
        (r) => blank(r.clean[f.key]) && r.state === "active",
      );
      if (missing.length)
        add({
          code: "missing_measure",
          field: f.key,
          rows: missing.map((r) => r.source),
          issue: `${missing.length} missing or unusable ${f.key} values.`,
          handling:
            "Kept null and excluded only those cells from calculations; chart lines break at gaps. No zero or mean substituted.",
          outcome: "gap",
          caution: true,
        });
    }
  }
  for (const f of fields.filter(
    (f) => (f.kind === "date" || f.kind === "year") && f.missing > 0,
  )) {
    const missing = records.filter(
      (r) =>
        blank(r.raw[f.key]) &&
        (!company ||
          f.key !== "financial_year" ||
          ["Accounts", "Annual return"].includes(String(r.raw.form))),
    );
    if (missing.length)
      add({
        code: "missing_time",
        field: f.key,
        rows: missing.map((r) => r.source),
        issue: `${missing.length} records have no ${f.key}.`,
        handling:
          "Temporal values remain null. Undated rows sort last and are visible in the record table.",
        outcome: "gap",
        caution: true,
      });
  }
  if (!records.length)
    add({
      code: "empty",
      field: "*",
      rows: [],
      issue: "The selected collection is empty.",
      handling:
        "Rendered explicit empty chart states. No sample or fabricated values inserted.",
      outcome: "gap",
      caution: true,
    });
  onStage?.(6);
  for (const a of actions.filter((a) => a.caution))
    for (const r of records)
      if (a.rows.includes(r.source)) r.cautions.push(a.id);
  onStage?.(7);
  const metadata: Row = isObject(input)
    ? Object.fromEntries(
        Object.entries(input).filter(
          ([, v]) =>
            !Array.isArray(v) &&
            (!isObject(v) ||
              Object.values(v).every((x) => !Array.isArray(x) && !isObject(x))),
        ),
      )
    : {};
  const name = isObject(input)
    ? [
        input.company,
        input.name,
        input.title,
        input.dataset,
        isObject(input.organization) ? input.organization.name : null,
      ].find((v) => typeof v === "string")
    : null;
  metrics.sort((a, b) =>
    company
      ? (["revenue", "profit"].includes(a.key) ? -100 : 0) -
          (["revenue", "profit"].includes(b.key) ? -100 : 0) ||
        b.numericCount - a.numericCount
      : b.numericCount +
        (/(revenue|sales|salary|reading|consumption|amount|duration|value)$/i.test(
          b.key,
        )
          ? 5
          : 0) -
        (a.numericCount +
          (/(revenue|sales|salary|reading|consumption|amount|duration|value)$/i.test(
            a.key,
          )
            ? 5
            : 0)),
  );
  return {
    title: typeof name === "string" ? name : "Imported dataset",
    metadata: { ...metadata, ...companyDetails },
    collection: collection.path,
    shape: collection.shape,
    collections: collections.map((c) => ({
      path: c.path,
      count: c.records.length,
      shape: c.shape,
    })),
    records,
    fields,
    metrics,
    categories: fields.filter(
      (f) =>
        ["category", "boolean"].includes(f.kind) &&
        !idField(f.key) &&
        !/(name|note|description|address)/i.test(f.key) &&
        f.distinct > 0 &&
        f.distinct <= Math.max(12, records.length * 0.5),
    ),
    timeField,
    orderField,
    actions,
    rawCount: records.length,
    company,
    steps: [
      {
        name: "Discover",
        detail: "Locate arrays, keyed records, columnar data, or scalars",
      },
      {
        name: "Profile",
        detail:
          "Infer dates, periods, numeric measures, IDs, categories, and nulls",
      },
      {
        name: "Parse",
        detail: "Validate syntax, dates, numeric strings, and explicit units",
      },
      {
        name: "Reconcile",
        detail: "Deduplicate, select explicit revisions, quarantine conflicts",
      },
      {
        name: "Order",
        detail: "Build a chronological index; undated records sort last",
      },
      {
        name: "Diagnose",
        detail:
          "Mean, median, modes, population σ, quartiles, IQR, Z-score, MAD",
      },
      {
        name: "Treat",
        detail: "Apply safe fixes; preserve ambiguity with local cautions",
      },
      {
        name: "Visualize",
        detail: "Select compatible measures and explain every handling action",
      },
    ],
  };
}
export function viewRows(report: AdaptiveReport, mode: Mode): RecordEntry[] {
  return mode === "raw"
    ? report.records
    : report.records.filter((r) => r.state === "active");
}
export function cell(row: RecordEntry, key: string, mode: Mode): unknown {
  return mode === "raw" ? row.raw[key] : row.clean[key];
}
export function numericValues(
  report: AdaptiveReport,
  key: string,
  mode: Mode,
): number[] {
  return viewRows(report, mode)
    .map((r) => cell(r, key, mode))
    .filter(finite);
}
export function metricStats(
  report: AdaptiveReport,
  key: string,
  mode: Mode,
): Statistics {
  return statistics(numericValues(report, key, mode));
}
export function cautions(
  report: AdaptiveReport,
  keys: string[],
  mode: Mode,
): string[] {
  const relevant = report.actions.filter(
    (a) =>
      a.caution &&
      (keys.includes(a.field) ||
        a.field === "*" ||
        a.code === "identity_conflict"),
  );
  const messages = [...new Set(relevant.map((a) => a.issue))];
  if (mode === "raw")
    messages.unshift(
      "Untouched source values: mixed units, numeric text, duplicates, and earlier versions are not corrected. Numeric charts use only actual JSON numbers.",
    );
  return messages;
}
export type RecordQuery = {
  field: string;
  op: "contains" | "eq" | "gt" | "lt";
  value: string;
};
export function filterRecords(
  report: AdaptiveReport,
  mode: Mode,
  query: RecordQuery,
): RecordEntry[] {
  const f = report.fields.find((f) => f.key === query.field);
  if (!query.value) return viewRows(report, mode);
  if ((query.op === "gt" || query.op === "lt") && !f)
    throw new Error("Choose a field.");
  let target: unknown = query.value;
  if (query.op === "gt" || query.op === "lt") {
    if (f?.kind === "number") {
      target = numberValue(query.value);
      if (target === null) throw new Error("Enter a numeric comparison value.");
    } else if (f?.kind === "date" || f?.kind === "year") {
      target = temporal(query.value);
      if (!target) throw new Error("Enter a valid date or financial year.");
    } else
      throw new Error(
        "Range comparisons require a number, date, or financial-year field.",
      );
  }
  return viewRows(report, mode).filter((r) => {
    const v = cell(r, query.field, mode);
    if (blank(v)) return false;
    if (query.op === "contains")
      return canonical(v).toLowerCase().includes(query.value.toLowerCase());
    if (query.op === "eq")
      return String(v).toLowerCase() === query.value.toLowerCase();
    const candidate =
      f?.kind === "date" || f?.kind === "year"
        ? temporal(v)
        : finite(v)
          ? v
          : null;
    if (candidate === null) return false;
    if (typeof candidate === "number" && typeof target === "number")
      return query.op === "gt" ? candidate > target : candidate < target;
    if (typeof candidate === "string" && typeof target === "string")
      return query.op === "gt" ? candidate > target : candidate < target;
    return false;
  });
}
