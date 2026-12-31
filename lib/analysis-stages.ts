export const ANALYSIS_STAGES = [
  {
    name: "Discover records",
    detail: "Finding the collections in your source.",
  },
  {
    name: "Understand fields",
    detail: "Identifying dates, measures, categories, and missing values.",
  },
  {
    name: "Normalize values",
    detail: "Parsing supported formats and aligning explicit units.",
  },
  {
    name: "Reconcile records",
    detail: "Handling duplicate identities and revised versions.",
  },
  {
    name: "Put time in order",
    detail: "Sorting dated records and preserving undated observations.",
  },
  {
    name: "Find statistical signals",
    detail: "Calculating distributions, ranges, and outlier diagnostics.",
  },
  {
    name: "Attach the evidence",
    detail: "Recording treatments and cautions without inventing values.",
  },
  {
    name: "Prepare your view",
    detail: "Assembling measures, metadata, and the audit trail.",
  },
] as const;
