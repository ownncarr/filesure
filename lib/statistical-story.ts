import { statistics } from "./statistics";
export type StatisticalTakeaway = {
  label: string;
  title: string;
  body: string;
};
export type StatisticalStory = {
  headline: string;
  summary: string;
  takeaways: StatisticalTakeaway[];
  sampleNote: string;
  comparisonMean: number | null;
  meanShift: "higher" | "lower" | "unchanged" | null;
};
type Context = {
  label: string;
  unit: string;
  mode: "raw" | "cleaned";
  observations: number;
};
export function explainStatistics(
  values: number[],
  context: Context,
): StatisticalStory {
  const xs = values.filter(Number.isFinite),
    s = statistics(xs),
    n = s.count;
  const number = (v: number) =>
    new Intl.NumberFormat("en", {
      notation: Math.abs(v) >= 10000 ? "compact" : "standard",
      maximumFractionDigits: 2,
    }).format(v);
  const format = (v: number) => {
    const currencies: Record<string, string> = {
      INR: "₹",
      USD: "$",
      EUR: "€",
      GBP: "£",
    };
    return Object.hasOwn(currencies, context.unit)
      ? `${currencies[context.unit]}${number(v)}`
      : `${number(v)}${context.unit ? ` ${context.unit}` : ""}`;
  };
  const missing = Math.max(0, context.observations - n),
    view = context.mode === "raw" ? "Raw" : "Cleaned";
  const sampleNote = `Based on ${n} numeric observation${n === 1 ? "" : "s"}${context.observations !== n ? ` from ${context.observations} relevant records` : ""} in ${view} mode.${missing ? ` ${missing} missing or non-numeric value${missing === 1 ? " was" : "s were"} not substituted with estimates.` : ""}${context.mode === "raw" ? " Source units and versions have not been reconciled; numeric strings stay text." : ""}`;
  if (n === 0)
    return {
      headline: "There is no numeric pattern to explain yet.",
      summary:
        context.mode === "raw"
          ? "This view has no actual JSON numbers for the selected measure. Numeric text stays text until it is safely parsed in Cleaned mode."
          : "No usable numeric values are available for this measure. Missing or incompatible values have not been invented.",
      takeaways: [],
      sampleNote,
      comparisonMean: null,
      meanShift: null,
    };
  const coverage: StatisticalTakeaway = {
    label: "How far to trust this",
    title:
      n < 8
        ? "A small sample, not a dependable pattern"
        : "The source still matters",
    body:
      n < 8
        ? `Only ${n} numeric observation${n === 1 ? " is" : "s are"} available. Treat comparisons as descriptive; this sample cannot establish a reliable pattern by itself.`
        : context.mode === "raw"
          ? "These summaries describe untouched source numbers. Mixed units, repeated records, or numeric text can make comparisons misleading; compare the Cleaned view."
          : `${missing ? `${missing} relevant records contribute no usable number. ` : ""}${s.outliers.length ? "Unusual values are still included. A statistical flag does not prove an error." : "The absence of an outlier flag does not verify the source values."}`,
  };
  if (n === 1)
    return {
      headline: "One observation is a starting point, not a pattern.",
      summary: `The only available ${context.label.toLowerCase()} value is ${format(xs[0])}. There is no second observation to compare it with.`,
      takeaways: [coverage],
      sampleNote,
      comparisonMean: null,
      meanShift: null,
    };
  if (s.min === s.max)
    return {
      headline: "Every observed value is the same.",
      summary: `All ${n} numeric observations are ${format(xs[0])}. There is no recorded variation in this sample; this does not establish accuracy or consistency outside it.`,
      takeaways: [coverage],
      sampleNote,
      comparisonMean: null,
      meanShift: null,
    };
  const flagged = new Set(s.outliers),
    unflagged = xs.filter((_, i) => !flagged.has(i)),
    comparison =
      flagged.size && unflagged.length ? statistics(unflagged) : null;
  const shift =
    comparison?.mean !== null &&
    comparison?.mean !== undefined &&
    s.mean !== null
      ? s.mean - comparison.mean
      : null;
  const tolerance =
    1e-10 *
    Math.max(
      Math.abs(s.mean ?? 0),
      Math.abs(comparison?.mean ?? 0),
      Math.abs(s.max ?? 0),
      Math.abs(s.min ?? 0),
      Number.MIN_VALUE,
    );
  const meanShift =
    shift === null
      ? null
      : Math.abs(shift) <= tolerance
        ? "unchanged"
        : shift > 0
          ? "higher"
          : "lower";
  const noun =
    flagged.size === 1 ? "One unusual value" : `${flagged.size} unusual values`;
  const materialGap =
    Math.abs(s.mean! - s.median!) >
    0.15 * Math.max(Math.abs(s.median!), s.iqr ?? 0, Number.MIN_VALUE);
  const headline =
    n < 4
      ? "A few observations show a range, not a pattern."
      : meanShift === "higher"
        ? `${noun} ${flagged.size === 1 ? "lifts" : "lift"} the average.`
        : meanShift === "lower"
          ? `${noun} ${flagged.size === 1 ? "lowers" : "lower"} the average.`
          : flagged.size
            ? "Unusual values widen the picture."
            : materialGap
              ? "The average does not tell the whole story."
              : "The middle and the average tell a similar story.";
  const summary =
    n < 4
      ? `There are only ${n} numeric observations, ranging from ${format(s.min!)} to ${format(s.max!)}. That is too little evidence to describe a usual range with confidence.`
      : flagged.size
        ? `The middle of this sample is ${format(s.median!)}, while the average is ${format(s.mean!)}. ${meanShift === "unchanged" ? "Higher and lower extremes can offset each other in the average." : "The unusual observations change that average; they have not been removed from the data."}`
        : `The middle observation is ${format(s.median!)} and the average is ${format(s.mean!)}. ${materialGap ? "Their separation is a reason to examine the spread, rather than rely on one headline number." : "Read them alongside the range to understand what the overall summaries leave out."}`;
  const typical: StatisticalTakeaway =
    n < 4
      ? {
          label: "What is actually observed",
          title: `${format(s.min!)} to ${format(s.max!)}`,
          body: "These are the smallest and largest available values. A short range of observations is not enough to establish a typical level.",
        }
      : {
          label: "Where the central observations sit",
          title: `${format(s.q1!)} to ${format(s.q3!)}`,
          body: `This band summarizes the middle half of the sample. Its centre, the median, is ${format(s.median!)}. The full dataset extends from ${format(s.min!)} to ${format(s.max!)}.`,
        };
  const influence: StatisticalTakeaway =
    n < 4
      ? {
          label: "The limits of the comparison",
          title: "Too few values to assess unusualness",
          body: "Outlier screening needs more observations. The lack of a flag in this small sample is not evidence that the data is consistent or error-free.",
        }
      : comparison && comparison.mean !== null
        ? {
            label: "What changes the headline",
            title:
              meanShift === "unchanged"
                ? "The extremes offset in the average"
                : `The average is ${meanShift} with the flagged values`,
            body: `${flagged.size === 1 ? `The flagged value is ${format(xs[s.outliers[0]])}. ` : ""}Including every value gives ${format(s.mean!)}. For comparison only, leaving out ${flagged.size === 1 ? "the flagged observation" : `the ${flagged.size} flagged observations`} gives ${format(comparison.mean)}.${comparison.stdDev !== null && s.stdDev !== null && comparison.stdDev < s.stdDev ? " The overall spread is also smaller in that comparison." : ""} This is a sensitivity check, not a change to your dataset.`,
          }
        : {
            label: "What the average leaves out",
            title: materialGap
              ? `The average sits ${s.mean! > s.median! ? "above" : "below"} the middle`
              : "Similar averages do not describe every observation",
            body: `Values at either end affect the arithmetic average more than the median. ${s.outliers.length ? "Inspect the flagged observations before interpreting the gap." : "No observation crosses the configured outlier thresholds; that does not prove a normal distribution or rule out a source error."}`,
          };
  return {
    headline,
    summary,
    takeaways: [typical, influence, coverage],
    sampleNote,
    comparisonMean: comparison?.mean ?? null,
    meanShift,
  };
}
