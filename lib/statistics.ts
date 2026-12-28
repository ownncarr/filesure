export type Statistics = {
  count: number;
  mean: number | null;
  median: number | null;
  modes: number[];
  min: number | null;
  max: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
  stdDev: number | null;
  mad: number | null;
  sum: number | null;
  outliers: number[];
  zScores: number[];
};
export function quantile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * p,
    lo = Math.floor(position),
    hi = Math.ceil(position);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (position - lo);
}
export function statistics(input: number[]): Statistics {
  const xs = input.filter(Number.isFinite),
    sorted = [...xs].sort((a, b) => a - b),
    n = xs.length;
  if (!n)
    return {
      count: 0,
      mean: null,
      median: null,
      modes: [],
      min: null,
      max: null,
      q1: null,
      q3: null,
      iqr: null,
      stdDev: null,
      mad: null,
      sum: null,
      outliers: [],
      zScores: [],
    };
  const mean = xs.reduce((s, x) => s + x / n, 0),
    median = quantile(sorted, 0.5)!,
    q1 = quantile(sorted, 0.25)!,
    q3 = quantile(sorted, 0.75)!,
    iqr = q3 - q1;
  const scale = Math.max(...xs.map((x) => Math.abs(x - mean))),
    stdDev =
      scale === 0
        ? 0
        : scale *
          Math.sqrt(xs.reduce((s, x) => s + ((x - mean) / scale) ** 2 / n, 0));
  const mad = quantile(
    xs.map((x) => Math.abs(x - median)).sort((a, b) => a - b),
    0.5,
  )!;
  const counts = new Map<number, number>();
  xs.forEach((x) => counts.set(x, (counts.get(x) ?? 0) + 1));
  const frequency = Math.max(...counts.values());
  const modes =
    frequency > 1
      ? [...counts]
          .filter(([, v]) => v === frequency)
          .map(([k]) => k)
          .sort((a, b) => a - b)
      : [];
  const zScores = xs.map((x) => (stdDev ? (x - mean) / stdDev : 0));
  const outliers = xs
    .map((x, i) => ({ x, i }))
    .filter(
      ({ x, i }) =>
        (n >= 4 && iqr > 0 && (x < q1 - 1.5 * iqr || x > q3 + 1.5 * iqr)) ||
        (n >= 8 && Math.abs(zScores[i]) > 3) ||
        (n >= 5 && mad > 0 && Math.abs((0.6745 * (x - median)) / mad) > 3.5) ||
        (n >= 5 && mad === 0 && iqr === 0 && x !== median),
    )
    .map(({ i }) => i);
  const sum = xs.reduce((a, b) => a + b, 0);
  return {
    count: n,
    mean: Number.isFinite(mean) ? mean : null,
    median,
    modes,
    min: sorted[0],
    max: sorted.at(-1)!,
    q1,
    q3,
    iqr,
    stdDev: Number.isFinite(stdDev) ? stdDev : null,
    mad,
    sum: Number.isFinite(sum) ? sum : null,
    outliers,
    zScores,
  };
}
export function histogram(values: number[]) {
  const s = statistics(values);
  if (!s.count || s.min === null || s.max === null) return [];
  if (s.min === s.max)
    return [{ range: String(s.min), count: s.count, low: s.min, high: s.max }];
  const width = s.iqr ? (2 * s.iqr) / Math.cbrt(s.count) : 0;
  const bins = Math.max(
    4,
    Math.min(
      16,
      width
        ? Math.ceil((s.max - s.min) / width)
        : Math.ceil(Math.log2(s.count) + 1),
    ),
  );
  const span = (s.max - s.min) / bins;
  const result = Array.from({ length: bins }, (_, i) => ({
    range: `${Number((s.min! + span * i).toPrecision(3))}`,
    count: 0,
    low: s.min! + span * i,
    high: s.min! + span * (i + 1),
  }));
  values
    .filter(Number.isFinite)
    .forEach(
      (v) =>
        result[Math.min(bins - 1, Math.max(0, Math.floor((v - s.min!) / span)))]
          .count++,
    );
  return result;
}
export function pearson(pairs: { x: number; y: number }[]): number | null {
  if (pairs.length < 3) return null;
  const a = statistics(pairs.map((p) => p.x)),
    b = statistics(pairs.map((p) => p.y));
  if (!a.stdDev || !b.stdDev || a.mean === null || b.mean === null) return null;
  const r = pairs.reduce(
    (s, p) =>
      s +
      (((p.x - a.mean!) / a.stdDev!) * ((p.y - b.mean!) / b.stdDev!)) /
        pairs.length,
    0,
  );
  return Number.isFinite(r) ? Math.max(-1, Math.min(1, r)) : null;
}
