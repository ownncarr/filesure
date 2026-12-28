export type Row = Record<string, unknown>;
export type Issue = {
  id: string;
  code: string;
  severity: "info" | "warning" | "error";
  status: "fixed" | "review";
  title: string;
  detail: string;
  handling: string;
  sources: number[];
  year?: string;
  before?: unknown;
  after?: unknown;
};
export type Filing = {
  key: string;
  source: number;
  id: string;
  form: string;
  filed: string | null;
  year: string | null;
  data: Row;
  original: Row;
  state: "active" | "duplicate" | "superseded" | "invalid";
  revenue: number | null;
  profit: number | null;
};
export type Point = {
  year: string;
  revenue: number | null;
  profit: number | null;
  margin: number | null;
  source: number | null;
  flags: string[];
};
export type Analysis = {
  company: string;
  note: string;
  metadata: Row;
  schema: {
    field: string;
    types: string[];
    present: number;
    missing: number;
  }[];
  filings: Filing[];
  issues: Issue[];
  financials: Point[];
  directors: string[];
  shareholders: number | null;
  capital: number | null;
  rawCount: number;
};
const moneyFields = [
  "revenue",
  "profit",
  "capital_inr",
  "raised_inr",
  "amount_inr",
];
const integerFields = ["shares", "shareholders"];
const units: Record<string, number> = {
  rupees: 1,
  lakhs: 100000,
  crores: 10000000,
};
const object = (x: unknown): x is Row =>
  !!x && typeof x === "object" && !Array.isArray(x);
const numeric = (x: unknown): x is number =>
  typeof x === "number" && Number.isFinite(x);
export function parseDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let s = value.trim();
  const local = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (local) s = `${local[3]}-${local[2]}-${local[1]}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const date = new Date(`${s}T00:00:00Z`);
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === s
    ? s
    : null;
}
function year(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}$/.test(value)) return null;
  return (Number(value.slice(0, 4)) + 1) % 100 === Number(value.slice(-2))
    ? value
    : null;
}
const canonical = (value: unknown): string =>
  Array.isArray(value)
    ? `[${value.map(canonical).join(",")}]`
    : object(value)
      ? `{${Object.keys(value)
          .sort()
          .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
          .join(",")}}`
      : (JSON.stringify(value) ?? "null");
function inferred(field: string, value: unknown): string {
  if (value === null) return "null";
  if (field === "financial_year" && year(value)) return "financial year";
  if (parseDate(value)) return "date";
  if (numeric(value)) return Number.isInteger(value) ? "integer" : "decimal";
  return Array.isArray(value) ? "array" : typeof value;
}
export function analyze(input: unknown): Analysis {
  if (!object(input) || !Array.isArray(input.filings))
    throw new Error("Expected a JSON object containing a filings array.");
  if (input.filings.length > 10000)
    throw new Error("A dataset can contain at most 10,000 filings.");
  const issues: Issue[] = [];
  const add = (issue: Omit<Issue, "id">) =>
    issues.push({
      ...issue,
      id: `I${String(issues.length + 1).padStart(3, "0")}`,
    });
  const fields = new Map<string, { types: Set<string>; present: number }>();
  const filings: Filing[] = input.filings.map((raw, source) => {
    if (!object(raw)) {
      add({
        code: "invalid_record",
        severity: "error",
        status: "review",
        title: "Filing is not an object",
        detail: `Source row ${source + 1} cannot be interpreted.`,
        handling:
          "Preserved in the audit; excluded from financial calculations.",
        sources: [source],
        before: raw,
      });
      return {
        key: `row-${source}`,
        source,
        id: `Row ${source + 1}`,
        form: "Invalid record",
        filed: null,
        year: null,
        data: { value: raw },
        original: { value: raw },
        state: "invalid",
        revenue: null,
        profit: null,
      };
    }
    for (const [k, v] of Object.entries(raw)) {
      const f = fields.get(k) ?? { types: new Set<string>(), present: 0 };
      f.types.add(inferred(k, v));
      f.present++;
      fields.set(k, f);
    }
    const data = { ...raw };
    for (const k of [...moneyFields, ...integerFields]) {
      const v = data[k];
      if (
        typeof v === "string" &&
        /^-?\d+(\.\d+)?$/.test(v.trim()) &&
        Number.isFinite(Number(v))
      ) {
        data[k] = Number(v);
        add({
          code: "numeric_string",
          severity: "info",
          status: "fixed",
          title: `Converted numeric text in ${k}`,
          detail: `Row ${source + 1} stores a number as text.`,
          handling: "Converted an unambiguous numeric string to a number.",
          sources: [source],
          before: v,
          after: data[k],
        });
      }
      if (
        data[k] !== undefined &&
        (!numeric(data[k]) ||
          (integerFields.includes(k) &&
            (!Number.isSafeInteger(data[k]) || Number(data[k]) < 0)) ||
          (["revenue", "capital_inr", "raised_inr", "amount_inr"].includes(k) &&
            Number(data[k]) < 0))
      ) {
        add({
          code: "invalid_number",
          severity: "error",
          status: "review",
          title: `Invalid ${k}`,
          detail: `Row ${source + 1} has an invalid numeric value.`,
          handling:
            "Value preserved; invalid financial values are excluded from charts.",
          sources: [source],
          before: data[k],
        });
      }
    }
    const filed = parseDate(data.filed);
    const fy = year(data.financial_year);
    if (!filed)
      add({
        code: "invalid_date",
        severity: "error",
        status: "review",
        title: "Missing or invalid filing date",
        detail: `Row ${source + 1} has no valid calendar date.`,
        handling: "Kept in an undated section after chronological filings.",
        sources: [source],
        before: data.filed,
      });
    else if (filed !== data.filed) {
      add({
        code: "date_format",
        severity: "info",
        status: "fixed",
        title: "Standardized filing date",
        detail: "A date used DD/MM/YYYY rather than ISO format.",
        handling: "Converted to YYYY-MM-DD without changing the calendar date.",
        sources: [source],
        before: data.filed,
        after: filed,
      });
      data.filed = filed;
    }
    const form =
      typeof data.form === "string" && data.form.trim()
        ? data.form.trim()
        : "Unknown";
    if (typeof data.id !== "string" || !data.id.trim() || form === "Unknown")
      add({
        code: "missing_identity",
        severity: "error",
        status: "review",
        title: "Missing filing identity",
        detail: `Row ${source + 1} needs an id and form.`,
        handling: "Assigned a display label; original values remain available.",
        sources: [source],
      });
    if (
      (data.financial_year != null && !fy) ||
      (["Accounts", "Annual return"].includes(form) && !fy)
    )
      add({
        code: "invalid_year",
        severity: "error",
        status: "review",
        title: "Missing or invalid financial year",
        detail: `Row ${source + 1} requires a consecutive YYYY-YY financial year.`,
        handling:
          "Preserved; excluded from year-based calculations when the year is invalid.",
        sources: [source],
        before: data.financial_year,
      });
    if (
      fy &&
      filed &&
      filed < `${Number(fy.slice(0, 4)) + 1}-04-01` &&
      ["Accounts", "Annual return"].includes(form)
    )
      add({
        code: "year_date",
        severity: "warning",
        status: "review",
        title: "Filing precedes financial year end",
        detail: `${form} for ${fy} was filed on ${filed}.`,
        handling: "Kept as reported; verify the filing date or financial year.",
        sources: [source],
        year: fy,
      });
    let revenue: number | null = null,
      profit: number | null = null;
    if (form === "Accounts") {
      const unit =
        typeof data.unit === "string" &&
        Object.hasOwn(units, data.unit.toLowerCase().trim())
          ? units[data.unit.toLowerCase().trim()]
          : undefined;
      if (!unit)
        add({
          code: "unknown_unit",
          severity: "error",
          status: "review",
          title: "Unknown monetary unit",
          detail: `Row ${source + 1} has an unsupported or missing unit.`,
          handling: "Excluded from monetary charts until the unit is verified.",
          sources: [source],
          year: fy ?? undefined,
          before: data.unit,
        });
      else {
        revenue =
          numeric(data.revenue) &&
          data.revenue >= 0 &&
          Number.isFinite(data.revenue * unit)
            ? data.revenue * unit
            : null;
        profit =
          numeric(data.profit) && Number.isFinite(data.profit * unit)
            ? data.profit * unit
            : null;
        if (unit !== 1)
          add({
            code: "unit_normalized",
            severity: "info",
            status: "fixed",
            title: `Normalized ${data.unit} to INR`,
            detail: `${fy ?? "Undated accounts"} uses ${data.unit}.`,
            handling:
              "Converted chart values to INR; source amounts and units are retained.",
            sources: [source],
            year: fy ?? undefined,
            before: {
              revenue: data.revenue,
              profit: data.profit,
              unit: data.unit,
            },
            after: { revenue, profit, unit: "INR" },
          });
      }
      for (const k of ["revenue", "profit"])
        if (data[k] === undefined)
          add({
            code: "missing_metric",
            severity: "warning",
            status: "review",
            title: `Missing ${k}`,
            detail: `Accounts row ${source + 1} has no ${k}.`,
            handling: "Shown as missing; never substituted with zero.",
            sources: [source],
            year: fy ?? undefined,
          });
    }
    return {
      key: `row-${source}`,
      source,
      id: typeof data.id === "string" ? data.id : `Row ${source + 1}`,
      form,
      filed,
      year: fy,
      data,
      original: raw,
      state: "active",
      revenue,
      profit,
    };
  });
  filings.sort(
    (a, b) =>
      (a.filed ?? "9999").localeCompare(b.filed ?? "9999") ||
      a.source - b.source,
  );
  const ids = new Map<string, Filing[]>();
  for (const f of filings)
    if (typeof f.data.id === "string" && f.data.id.trim())
      ids.set(f.id, [...(ids.get(f.id) ?? []), f]);
  for (const [id, rows] of ids)
    if (rows.length > 1) {
      const same = rows.every(
        (f) => canonical(f.data) === canonical(rows[0].data),
      );
      if (same) rows.slice(1).forEach((f) => (f.state = "duplicate"));
      else rows.forEach((f) => (f.state = "invalid"));
      add({
        code: same ? "duplicate" : "conflicting_id",
        severity: same ? "warning" : "error",
        status: same ? "fixed" : "review",
        title: same ? `Duplicate filing ${id}` : `Conflicting filing ID ${id}`,
        detail: same
          ? "Repeated records match after safe normalization."
          : "The same ID contains different data.",
        handling: same
          ? "Counted once. Duplicate source rows remain in the timeline."
          : "All conflicting versions excluded from financial calculations pending review.",
        sources: rows.map((f) => f.source),
        year: rows[0].year ?? undefined,
      });
    }
  const groups = new Map<string, Filing[]>();
  for (const f of filings)
    if (f.form === "Accounts" && f.year && f.state === "active")
      groups.set(f.year, [...(groups.get(f.year) ?? []), f]);
  for (const [fy, rows] of groups)
    if (rows.length > 1) {
      const revised = rows.filter(
        (f) =>
          typeof f.data.note === "string" && /\brevised\b/i.test(f.data.note),
      );
      const winner =
        revised.length === 1 &&
        revised[0].filed &&
        rows.every((f) => f.filed && f.filed <= revised[0].filed!)
          ? revised[0]
          : null;
      rows.forEach((f) => {
        if (f !== winner) f.state = winner ? "superseded" : "invalid";
      });
      add({
        code: winner ? "revision" : "conflicting_accounts",
        severity: "warning",
        status: winner ? "fixed" : "review",
        title: winner
          ? `Revised accounts selected · ${fy}`
          : `Conflicting accounts · ${fy}`,
        detail: `${rows.length} account filings cover the same year.`,
        handling: winner
          ? `Selected explicitly revised filing ${winner.id}; retained earlier versions in the timeline.`
          : "No unambiguous revised filing. All versions excluded from financial calculations.",
        sources: rows.map((f) => f.source),
        year: fy,
        before: rows.map((f) => ({
          id: f.id,
          revenue: f.revenue,
          profit: f.profit,
        })),
        after: winner
          ? { id: winner.id, revenue: winner.revenue, profit: winner.profit }
          : undefined,
      });
    }
  const allYears = filings
    .map((f) => f.year)
    .filter((s): s is string => s !== null)
    .map((s) => Number(s.slice(0, 4)));
  const financials: Point[] = [];
  if (allYears.length) {
    const start = Math.min(...allYears),
      end = Math.max(...allYears);
    if (end - start > 150)
      throw new Error(
        "Financial year span exceeds 150 years. Check the input years.",
      );
    for (let n = start; n <= end; n++) {
      const fy = `${n}-${String((n + 1) % 100).padStart(2, "0")}`;
      const rows = filings.filter(
        (f) => f.year === fy && f.form === "Accounts",
      );
      const selected = rows.find((f) => f.state === "active");
      if (!rows.length)
        add({
          code: "missing_accounts",
          severity: "warning",
          status: "review",
          title: `Missing accounts · ${fy}`,
          detail:
            "No accounts record exists for this year in the supplied dataset.",
          handling:
            "Shown as a gap in charts; no interpolation or compliance conclusion.",
          sources: [],
          year: fy,
        });
      if (!filings.some((f) => f.year === fy && f.form === "Annual return"))
        add({
          code: "missing_return",
          severity: "warning",
          status: "review",
          title: `Missing annual return · ${fy}`,
          detail:
            "No annual return exists for this year in the supplied dataset.",
          handling:
            "Flagged as a dataset gap; not evidence of a failure to file.",
          sources: [],
          year: fy,
        });
      const r = selected?.revenue ?? null,
        p = selected?.profit ?? null;
      financials.push({
        year: fy,
        revenue: r,
        profit: p,
        margin: r && p !== null ? (p / r) * 100 : null,
        source: selected?.source ?? null,
        flags: [],
      });
    }
  }
  for (let i = 1; i < financials.length; i++) {
    const prev = financials[i - 1],
      cur = financials[i];
    if (
      cur.revenue !== null &&
      prev.revenue !== null &&
      prev.revenue > 0 &&
      (cur.revenue / prev.revenue < 0.1 || cur.revenue / prev.revenue > 10)
    )
      add({
        code: "revenue_outlier",
        severity: "error",
        status: "review",
        title: `Revenue discontinuity · ${cur.year}`,
        detail: `Revenue changes by ${((cur.revenue / prev.revenue - 1) * 100).toFixed(1)}% from ${prev.year}. A unit mismatch is one possible explanation.`,
        handling:
          "Reported figures retained and annotated. Confirm source units before correcting; no inferred value is substituted.",
        sources: [prev.source, cur.source].filter(
          (s): s is number => s !== null,
        ),
        year: cur.year,
      });
  }
  for (const f of filings.filter(
    (f) => f.form === "Loan repaid" && f.state === "active",
  )) {
    const matches = filings.filter(
      (g) =>
        g.form === "Loan registered" &&
        g.state === "active" &&
        g.data.lender === f.data.lender &&
        g.data.amount_inr === f.data.amount_inr,
    );
    if (
      matches.length &&
      f.filed &&
      matches.every((g) => g.filed && g.filed > f.filed!)
    )
      add({
        code: "loan_chronology",
        severity: "error",
        status: "review",
        title: "Repayment precedes matching registration",
        detail: `${f.id}: same lender and amount, but registration is dated later. No loan ID establishes a link.`,
        handling:
          "Dates preserved. Do not infer an outstanding balance or assume these are the same loan.",
        sources: [f.source, ...matches.map((g) => g.source)],
      });
  }
  for (const p of financials)
    p.flags = issues
      .filter((i) => i.year === p.year && i.status === "review")
      .map((i) => i.title);
  const directors = new Set<string>();
  let shareholders: number | null = null,
    capital: number | null = null;
  for (const f of filings.filter((f) => f.state === "active" && f.filed)) {
    if (f.form === "Incorporation") {
      if (Array.isArray(f.data.directors))
        f.data.directors
          .filter((d): d is string => typeof d === "string")
          .forEach((d) => directors.add(d));
      if (numeric(f.data.capital_inr) && f.data.capital_inr >= 0)
        capital = f.data.capital_inr;
    }
    if (f.form === "Director left" && typeof f.data.name === "string")
      directors.delete(f.data.name);
    if (f.form === "Director joined" && typeof f.data.name === "string")
      directors.add(f.data.name);
    if (
      f.form === "Annual return" &&
      numeric(f.data.shareholders) &&
      Number.isSafeInteger(f.data.shareholders) &&
      f.data.shareholders >= 0
    )
      shareholders = f.data.shareholders;
  }
  const metadata = Object.fromEntries(
    Object.entries(input).filter(([k]) => k !== "filings"),
  );
  return {
    company:
      typeof input.company === "string" ? input.company : "Unnamed company",
    note: typeof input.note === "string" ? input.note : "",
    metadata,
    schema: [...fields]
      .map(([field, v]) => ({
        field,
        types: [...v.types].sort(),
        present: v.present,
        missing:
          input.filings instanceof Array ? input.filings.length - v.present : 0,
      }))
      .sort((a, b) => a.field.localeCompare(b.field)),
    filings,
    issues,
    financials,
    directors: [...directors],
    shareholders,
    capital,
    rawCount: input.filings.length,
  };
}
export type Query = {
  field: string;
  operator: "equals" | "contains" | "gt" | "lt";
  value: string;
};
export function queryFilings(rows: Filing[], query: Query): Filing[] {
  const numericFields = [...moneyFields, ...integerFields];
  const dateField = query.field === "filed";
  const yearField = ["year", "financial_year"].includes(query.field);
  const compare = ["gt", "lt"].includes(query.operator);
  if (compare) {
    if (dateField && !parseDate(query.value))
      throw new Error("Date comparisons require a valid YYYY-MM-DD date.");
    else if (yearField && !year(query.value))
      throw new Error(
        "Year comparisons require a valid YYYY-YY financial year.",
      );
    else if (
      !dateField &&
      !yearField &&
      (!numericFields.includes(query.field) ||
        query.value.trim() === "" ||
        !Number.isFinite(Number(query.value)))
    )
      throw new Error("Numeric comparisons require a numeric field and value.");
  }
  return rows.filter((f) => {
    const v = yearField
      ? f.year
      : query.field === "state"
        ? f.state
        : query.field === "filed"
          ? f.filed
          : query.field === "revenue"
            ? f.revenue
            : query.field === "profit"
              ? f.profit
              : f.data[query.field];
    if (v === null || v === undefined) return false;
    if (compare) {
      if (dateField || yearField) {
        const target = dateField ? parseDate(query.value)! : query.value;
        return (
          typeof v === "string" &&
          (query.operator === "gt" ? v > target : v < target)
        );
      }
      return (
        numeric(v) &&
        (query.operator === "gt"
          ? v > Number(query.value)
          : v < Number(query.value))
      );
    }
    if (query.operator === "contains")
      return String(v).toLowerCase().includes(query.value.toLowerCase());
    const target = dateField
      ? (parseDate(query.value) ?? query.value)
      : query.value;
    if (
      numericFields.includes(query.field) &&
      numeric(v) &&
      query.value.trim() !== "" &&
      Number.isFinite(Number(query.value))
    )
      return v === Number(query.value);
    return String(v).toLowerCase() === target.toLowerCase();
  });
}

export type Correction = {
  source: number;
  field: string;
  value: string | number;
  reason: string;
};
export function applyCorrections(
  input: unknown,
  corrections: Correction[],
): Analysis {
  if (!object(input) || !Array.isArray(input.filings))
    throw new Error("Expected a JSON object containing a filings array.");
  const raw = input.filings;
  const amended = raw.map((r) => (object(r) ? { ...r } : r));
  const audit: Issue[] = [];
  const allowed = [
    "id",
    "filed",
    "financial_year",
    "unit",
    "revenue",
    "profit",
    "note",
    "amount_inr",
    "raised_inr",
    "capital_inr",
    "shareholders",
    "shares",
  ];
  corrections.forEach((c, n) => {
    if (
      !Number.isInteger(c.source) ||
      c.source < 0 ||
      c.source >= raw.length ||
      !object(amended[c.source])
    )
      throw new Error("Choose a valid source row.");
    if (!allowed.includes(c.field))
      throw new Error("This field cannot be edited through the review form.");
    if (!c.reason.trim())
      throw new Error("A correction needs a verification reason.");
    const row = amended[c.source] as Row;
    if (
      [...moneyFields, ...integerFields].includes(c.field) &&
      !numeric(c.value)
    )
      throw new Error("A numeric correction requires a finite number.");
    audit.push({
      id: `M${n + 1}`,
      code: "manual_correction",
      severity: "info",
      status: "fixed",
      title: `User correction · ${c.field}`,
      detail: c.reason,
      handling:
        "Applied the user-provided value and reran every validation rule. Original source preserved.",
      sources: [c.source],
      before: row[c.field],
      after: c.value,
      year: year(row.financial_year) ?? undefined,
    });
    row[c.field] = c.value;
  });
  const result = analyze({ ...input, filings: amended });
  result.filings.forEach((f) => {
    const original = raw[f.source];
    if (object(original)) f.original = original;
  });
  result.issues = [...audit, ...result.issues];
  return result;
}
