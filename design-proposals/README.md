# Filesure design proposals

Standalone HTML approval artifacts. The Next.js app, dashboard implementation, and analysis pipeline are unchanged.

Open `index.html` directly, or serve this directory:

```sh
python3 -m http.server 8123 --bind 127.0.0.1 --directory design-proposals
```

Visit http://localhost:8123. Two directions each have three linked HTML screens:

- `ledger/welcome.html`, `ledger/source.html`, `ledger/dashboard.html`
- `margin/welcome.html`, `margin/source.html`, `margin/dashboard.html`

`research.html` contains the research, source links, design critique checklist, typography/colour decisions, motion specification, and prototype limitations.

Examples are snapshots generated using the existing analysis pipeline. Uploads are syntax-checked locally, but the dashboard remains explicitly labelled fictional sample data. All buttons shown have a preview interaction; there is no production integration or external write.

`shared/fonts/` contains locally bundled open-source font files and their licenses. All runtime assets are local. The downloadable JSON examples are fictional copies of existing fixtures.

Regenerate snapshots with `node --import tsx design-proposals/build-data.ts`. Regenerate the HTML shells with `python3 design-proposals/build-pages.py`. Shared CSS and JS are hand-authored.

With the preview server running, `PLAYWRIGHT_BROWSERS_PATH=/private/tmp/filesure-browsers node design-proposals/checks/check-proposals.mjs` exercises previews and writes screenshots plus `checks/results.json`.

Choose a complete direction or a screen combination before the Next.js rebuild begins.
