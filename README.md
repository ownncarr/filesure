# Filesure

## AI conversation

The project conversation summary is saved as Markdown in [`ai-chats/2026-12-31-filesure-chat-summary.chat-export.md`](ai-chats/2026-12-31-filesure-chat-summary.chat-export.md).

An adaptive JSON analysis dashboard built with Next.js, React, TypeScript, Tailwind CSS, and Recharts. It discovers record collections, infers types, treats inconsistencies, computes statistical diagnostics, and presents an annotated visual story. No sidebar, API keys, external model, database, or upload server. Imported data stays in the browser.

## Run

```sh
npm ci
npm run dev
```

Open http://localhost:3000. For production, `npm run build && npm start`. Node.js 22 is the deployment baseline (`.nvmrc`); Node.js 22 or newer is required.

## Deploy to Netlify

This repository is configured for Netlify’s Next.js integration in `netlify.toml`:

| Setting           | Value                                                  |
| ----------------- | ------------------------------------------------------ |
| Base directory    | Repository root (the folder containing `package.json`) |
| Build command     | `npm run build`                                        |
| Publish directory | `.next`                                                |
| Node.js version   | `22`                                                   |

1. Commit the app files, fixtures, `public/` assets, `package-lock.json`, and `netlify.toml`, and push to your Git provider.
2. In Netlify, **Add new project → Import an existing project**, then select the repository. If Filesure is inside a larger repository, set the base directory to its folder.
3. Use the settings above. Netlify reads the checked-in configuration and automatically installs its maintained OpenNext adapter. No application environment variables, database, API keys, or manual plugin installation are required.
4. Deploy. Verify `/`, `/source`, and `/dashboard`, then build a dashboard from an example or a real JSON upload. A new visitor who opens `/dashboard` without a saved source is intentionally sent to `/source`.

Use Git-based deployment for this configuration; do not drag the source folder or `.next` into Netlify Drop. The Next.js adapter prepares the deploy output and routing during the Netlify build. No catch-all SPA redirect is needed. Browser uploads and analysis remain local; the selected dataset is stored only in that visitor’s tab session. The historical HTML proposals are outside `public/` and are not site pages.

For local production verification, run `nvm use` (if using nvm), `npm ci`, `npm run build`, and `npm start`. Netlify publishes the adapted build and does not run `npm start` as a long-running server. Project configuration is ready for import; no live Netlify site is created by these files.

References: [Next.js on Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/), [Netlify dependency management](https://docs.netlify.com/build/configure-builds/manage-dependencies/).

## Margin interface and three-screen flow

The approved Margin design is implemented in the application, with Source Serif 4 headings, IBM Plex Sans controls, aligned numeric evidence, vermilion actions, and persistent yellow cautions. Fonts are bundled locally with their licenses in `public/fonts/`.

1. **`/` — Welcome:** click the requested tagline or Start with your data. The record-alignment interaction explains normalization without using an uploaded file.
2. **`/source` — Choose data:** upload/drop a JSON file or select one of seven fictional examples, then Build dashboard. Uploads run through the real pipeline; invalid input stays on this screen with an error, and never falls back to example figures.
3. **`/dashboard` — Analyze:** charts, statistics, Raw/Cleaned switching, exact-value dialogs, source evidence, typed queries, collection selection, exports, and the dedicated final handling log all use the chosen source.

The selected JSON and collection are saved in **sessionStorage** for same-tab refresh and navigation. No database or upload server is involved. If browser storage is unavailable or full, the analysis continues in memory with an explicit notice that refresh recovery is unavailable. Exports preserve the original source. A fresh direct visit to `/dashboard` without a source returns to `/source`; corrupted saved sessions recover there with an explanatory message.

Motion respects the OS reduced-motion preference. Animations support the welcome interaction, screen orientation, charts, and dialogs; numerical values do not count up or interpolate between incompatible units. The earlier HTML proposals remain in `design-proposals/` as design review artifacts, separate from the working application.

The source screen animates drag-and-drop, actual local file-read progress, validation, and success/error feedback. Dashboard builds run in a Web Worker so the interface stays responsive. The build dialog follows eight real pipeline milestones, supports cancellation without replacing the current workspace, and briefly confirms completion before opening the charts. This completion transition is skipped for reduced motion; progress does not use simulated timers.

## Raw and Cleaned modes

**Raw** uses original JSON values for every dataset chart, statistic, category, insight, and query. No numeric-string coercion, unit conversion, deduplication, or version selection is applied to raw values. Numeric plots accept only actual finite JSON numbers; numeric text stays text and appears in coverage/type diagnostics and record evidence. A chronological display index is inferred without rewriting source values. Nested fields are flattened and columnar arrays aligned structurally for visualization; the exact source document is always retained in exports.

**Cleaned** uses active pipeline records and treated cells. Safe formatting fixes and explicit unit conversions apply. Duplicate and superseded rows are omitted from aggregates; conflicting identities are quarantined. Missing/invalid cells become nulls, never zeros or made-up estimates. Outliers and uncertain reported figures are retained with yellow cautions, rather than arbitrarily clipped or corrected. Each visual has its own caution panel; the final handling table records every detected issue and its treatment.

There is no pending review queue. Every detected issue receives **corrected**, **excluded**, **retained with caution**, or **explicit gap**. A completed treatment is not proof that an uncertain source value is correct. No rule engine can discover or resolve every possible business inconsistency or infer missing truth from arbitrary JSON.

## Supported JSON shapes

- Root arrays of objects or scalar values, including heterogeneous and empty arrays.
- Objects containing record arrays, including nested collections.
- Keyed objects whose child objects share a record shape.
- Column-oriented arrays, aligned by source index; unequal lengths remain explicit gaps.
- Single objects, scalar values, and null: explicit sparse/empty chart states are rendered when numeric analysis is not possible.

Multiple discovered collections are selectable and analyzed independently. No unrelated tables are merged. Discovery prefers record collections over scalar lists, then collection size. Nested keys flatten into dot paths, with literal dots/backslashes escaped to prevent collisions. Deep structured values remain inspectable. Shape discovery and type inference are heuristics; use the collection selector when the automatic choice is not the intended table.

Limits: 5 MB per upload, 10,000 records per collection, 250 flattened fields, and 12 discovery levels. The financial adapter supports a maximum span of 150 years.

## Eight pipeline stages

1. **Discover:** identify record collections, structure, and supplied metadata.
2. **Profile:** infer numeric measures, identifiers, dates, financial/calendar years, categories, booleans, structured values, and missingness.
3. **Parse:** strict numeric strings, formatted currency, supported thousands grouping, explicit percentage points, dates, true/false strings, and null markers. Ambiguous locale formats are not guessed.
4. **Reconcile:** count identical IDs once; select a sole explicitly revised version only when it is latest-dated; quarantine unresolved identity conflicts. Repeated scalar values are valid observations. Repeated objects without an identity remain intact with a caution.
5. **Order:** sort by temporal index ascending with stable source-row tie breaking; undated records come last. Financial filings use filing dates in evidence tables and financial years in financial trend charts. Missing financial years remain visual gaps.
6. **Diagnose:** mean, median, repeated modes, population standard deviation, min/max/sum, quartiles, IQR, MAD, Z-scores, histograms, and pairwise Pearson correlation.
7. **Treat:** record a deterministic treatment and before/after evidence. Preserve ambiguity and attach local caution signals; do not fabricate observations or infer unknown unit corrections.
8. **Visualize:** choose compatible measures, grouping dimensions, chart fallbacks, and computed insight text from the selected collection and mode.

Dates support `YYYY-MM-DD`, declared DD/MM/YYYY convention, ISO timestamps with a timezone, `YYYY-MM`, calendar years on year fields, and consecutive financial-year labels such as `2023-24` / `FY 2023/24`. Unsupported or ambiguous forms remain excluded/null with evidence.

Known unit families include INR rupees/lakhs/crores, currency labels, °F/°C, Wh/kWh/MWh, milliseconds/seconds/minutes, and grams/kilograms. Only known conversions are applied, with offsets for Fahrenheit. Currency symbols and explicit top-level currency metadata are recognized. Currencies are never exchanged using guessed rates. A single consistently supplied custom unit is preserved. If several incompatible families occur in one measure, the alphabetically first canonical family is the displayed series and other families are excluded from that series with a caution and explicit evidence. Unlabelled observations are not silently assigned units when other rows supply them. Conflicting currency symbols are excluded. Source labels and values remain available.

The company-filing adapter retains domain rules for revised accounts, missing accounts/annual returns, invalid financial fields, revenue discontinuities, director changes, and impossible-looking loan chronology. These rules activate from the recognized filing structure, not the sample company name. Missing returns are dataset coverage gaps, not legal compliance conclusions. Loan lender/amount matching cannot establish loan identity or an outstanding debt balance. Latest-recorded company details are included with supplied metadata in the evidence panel.

## Statistics and charts

**What the numbers mean** leads with an adaptive narrative: the central range, how flagged observations affect the average, and the limits of the available evidence. Any comparison that leaves flagged values out is explicitly a sensitivity check; it never changes the underlying dataset. Exact statistics and methodology remain available in an expandable evidence view. Small, empty, constant, and Raw-mode samples receive different explanations rather than unsupported claims of stability or accuracy.

- **Trend:** selected measure, chronological observations, median reference, and Q1–Q3 band. Gaps are not interpolated.
- **Distribution:** adaptive histogram (Freedman–Diaconis width; Sturges fallback, 4–16 bins). Categorical-only data gets a type-distribution fallback.
- **Group comparison:** averages for comparable groups; record counts when fewer than two groups have numeric observations. Top eight groups are shown.
- **Relationship:** scatter plot and Pearson correlation for two numeric measures; a type-composition fallback when no numeric pair exists.
- **Coverage:** present/usable vs missing/unusable values for up to 12 inferred fields. Optional fields may legitimately be absent.
- **Z-score diagnostics:** standardized deviations with threshold references and outlier colors when there are at least three numeric observations.
- **Additional measures:** independent-scale trend charts for up to six further supported measures with at least four numeric observations. All other measures remain selectable.

Statistics and insights recalculate from the selected mode. Quartiles use linear interpolation at `(n−1)p`. Outlier flags are a union of:

- 1.5×IQR fences when `n >= 4` and IQR is positive.
- Absolute population Z-score > 3 when `n >= 8`.
- Absolute modified Z-score `0.6745×(x−median)/MAD > 3.5` when `n >= 5` and MAD is positive.
- Deviations from a constant median when both MAD and IQR are zero and `n >= 5`.

No outlier is removed solely for statistical unusualness. These diagnostics do not establish causation, misconduct, or a measurement error. Raw mixed units can make the raw summaries meaningless; yellow cautions explain this. Percentages remain numeric percentage points; possible fractional/percentage scale mixtures remain cautioned rather than multiplied by an assumed factor.

## Six additional messy datasets

Select an example from the dashboard. Every fixture is explicitly synthetic and larger than the original filing sample.

| Fixture                   | Records | Shape               | Messiness                                                                                       |
| ------------------------- | ------: | ------------------- | ----------------------------------------------------------------------------------------------- |
| `fixtures/retail.json`    |      74 | Nested transactions | Case variants, text numbers, invalid dates, duplicate and conflicting identities, sales spike   |
| `fixtures/sensors.json`   |      91 | Sensor time series  | Mixed Fahrenheit/Celsius, missing/unknown units, invalid timestamps, duplicate, extreme reading |
| `fixtures/workforce.json` |      65 | Employee records    | Nested locations, missing salary, case variants, conflict, unusual compensation and engagement  |
| `fixtures/commerce.json`  |      81 | Root order array    | Nested baskets, numeric text, duplicate, bad date, missing costs, extreme amount                |
| `fixtures/logistics.json` |      69 | Keyed shipments     | Mixed seconds/minutes, conflicts, duration spike, invalid dates and numeric text                |
| `fixtures/energy.json`    |      84 | Column arrays       | Wh/kWh, unequal array lengths, malformed dates, missing cells, consumption spike                |

## Evidence, queries, and exports

The expandable record table supports typed text, numeric, date, and year queries in the selected mode and retains chronological order. Numeric comparisons use the displayed canonical units in Cleaned mode. Up to 300 matching rows display; exports include all records. Mode, measure, group, comparison measure, and record collection are selectable. Record queries filter the evidence table only, not charts or statistics.

The dedicated final handling table supports treatment filtering, search, row-level evidence, and before/after values. **Export analysis** saves the original source, collection, full treated report, and statistics for both modes. **Export treated data** saves all chronological rows, processing states, original source values, cautions, and handling actions. Reimport the original `source` from an export to reproduce the analysis. Exports are audit artifacts; no database persistence or manual-review form is required.

## Verify

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

Pipeline tests cover statistics, all fixtures, source immutability, mode isolation, parsing, unit conversions, conflicts, missingness, collection discovery, categorical/scalar/empty inputs, and queries. Browser tests exercise all seven datasets in both modes, arbitrary uploads, collection switching, cautions, exports, queries, and mobile layouts. Format with `npm run format`.

Key files: `lib/adaptive.ts` (generic pipeline), `lib/statistics.ts` (statistics), `lib/pipeline.ts` (company-filing rules and legacy correction utilities), `lib/demos.ts` (fixture catalog), `components/workspace.tsx` (same-tab state), `components/welcome.tsx` / `components/source-chooser.tsx` (onboarding), `components/dashboard.tsx` and `components/visual.tsx` (dashboard and charts), and `tests/` (unit/integration/browser coverage).
