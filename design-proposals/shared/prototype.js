/* Standalone design prototype. It never writes to the application or runs a new production pipeline. */
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = (v) =>
    String(v ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const stored = (k, fallback) => {
    try {
      return sessionStorage.getItem("filesure-proposal-" + k) ?? fallback;
    } catch {
      return fallback;
    }
  };
  const save = (k, v) => {
    try {
      sessionStorage.setItem("filesure-proposal-" + k, v);
    } catch {}
  };
  const direction = document.body.dataset.direction,
    screen = document.body.dataset.screen;
  const data = window.PROPOSAL_DATA ?? [];
  let chosen = stored("dataset", "filings"),
    mode = stored("mode", "cleaned");
  if (!data.some((d) => d.id === chosen)) chosen = "filings";
  if (!["raw", "cleaned"].includes(mode)) mode = "cleaned";
  let motion =
    stored("motion", "on") === "on" &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fmt = (n) =>
    typeof n === "number" && Number.isFinite(n)
      ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(n)
      : "—";
  const compact = (n) =>
    typeof n === "number" && Number.isFinite(n)
      ? new Intl.NumberFormat("en", {
          notation: "compact",
          maximumFractionDigits: 2,
        }).format(n)
      : "—";
  const money = (n, u) =>
    n == null
      ? "—"
      : `${u === "INR" ? "₹" : u === "USD" ? "$" : ""}${compact(n)}`;
  const svg = (w, h, body, label) =>
    `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
  const warning =
    '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3 2 21h20L12 3Z" fill="currentColor"/><path d="M12 9v5m0 3v.2" stroke="var(--warning-bg)" stroke-width="2.2" stroke-linecap="round"/></svg>';
  $$('[data-icon="warning"]').forEach((e) => (e.innerHTML = warning));
  function applyMotion() {
    document.documentElement.classList.toggle("reduce-motion", !motion);
    $$("[data-motion]").forEach((b) => {
      b.textContent = `Motion ${motion ? "on" : "off"}`;
      b.setAttribute("aria-pressed", String(motion));
    });
  }
  $$("[data-motion]").forEach((b) =>
    b.addEventListener("click", () => {
      motion = !motion;
      save("motion", motion ? "on" : "off");
      applyMotion();
    }),
  );
  applyMotion();
  $$("[data-proof-toggle]").forEach((b) =>
    b.addEventListener("click", () => {
      const proof = $(".record-proof");
      const clean = proof.classList.toggle("is-ordered");
      b.textContent = clean
        ? "Replay the transformation"
        : "See the records line up";
      b.setAttribute("aria-pressed", String(clean));
      $(".proof-state").textContent = clean
        ? "One timeline. One unit. Every source retained."
        : "Mixed dates. Repeated records. Different scales.";
    }),
  );
  $$("[data-start]").forEach((a) =>
    a.addEventListener("click", () => {
      document.body.classList.add("leaving");
    }),
  );
  const setText = (s, t) => {
    const e = $(s);
    if (e) e.textContent = t;
  };
  if (screen === "source") {
    const list = $("#example-list");
    let source = stored("upload", "") ? "upload" : "example";
    list.innerHTML = data
      .map(
        (d) =>
          `<label class="example-row"><input type="radio" name="example" value="${d.id}" ${d.id === chosen ? "checked" : ""}><span class="example-marker"></span><span><strong>${esc(d.label)}</strong><small>${esc(d.description)}</small></span><span class="row-count">${d.count}<small>records</small></span></label>`,
      )
      .join("");
    function example() {
      save("upload", "");
      source = "example";
      $(".upload-panel").classList.remove("active-source");
      $(".examples-panel").classList.add("active-source");
      setText(
        "#source-status",
        `${data.find((d) => d.id === chosen).label} selected · ${data.find((d) => d.id === chosen).count} fictional records`,
      );
      setText("#selection-kind", "Example dataset");
      setText("#selection-name", data.find((d) => d.id === chosen).label);
      $("#preview-link").href = `../shared/examples/${chosen}.json`;
      $("#build-preview").disabled = false;
    }
    $$('input[name="example"]').forEach((input) =>
      input.addEventListener("change", () => {
        chosen = input.value;
        save("dataset", chosen);
        example();
      }),
    );
    $("#choose-examples").addEventListener("click", () => {
      example();
      $('input[name="example"]:checked').focus();
    });
    $("#choose-upload").addEventListener("click", () =>
      $("#json-input").click(),
    );
    $("#browse-file").addEventListener("click", () => $("#json-input").click());
    const error = $("#upload-error");
    async function inspect(file) {
      error.hidden = true;
      try {
        if (file.size > 5 * 1024 * 1024)
          throw Error("This file is larger than the 5 MB prototype limit.");
        const value = JSON.parse(await file.text());
        save("upload", file.name);
        source = "upload";
        $(".upload-panel").classList.add("active-source");
        $(".examples-panel").classList.remove("active-source");
        setText(
          "#source-status",
          "JSON syntax checked. The next screen previews the design using fictional sample figures.",
        );
        setText("#selection-kind", "Your JSON · layout preview");
        setText("#selection-name", file.name);
        setText(
          "#upload-filename",
          `${file.name} · ${(file.size / 1024).toFixed(1)} KB · valid JSON`,
        );
        $("#build-preview").disabled = false;
        setText(
          "#upload-note",
          "Your file was checked locally. This design prototype does not analyze its contents.",
        );
      } catch (e) {
        error.hidden = false;
        setText(
          "#error-message",
          e instanceof SyntaxError
            ? "This file contains invalid JSON. Check the syntax and try again."
            : e.message,
        );
        error.focus();
      }
    }
    $("#json-input").addEventListener("change", (e) => {
      if (e.target.files[0]) void inspect(e.target.files[0]);
    });
    const drop = $("#dropzone");
    ["dragenter", "dragover"].forEach((event) =>
      drop.addEventListener(event, (e) => {
        e.preventDefault();
        drop.classList.add("drag-over");
      }),
    );
    ["dragleave", "drop"].forEach((event) =>
      drop.addEventListener(event, (e) => {
        e.preventDefault();
        drop.classList.remove("drag-over");
        if (event === "drop" && e.dataTransfer.files[0])
          void inspect(e.dataTransfer.files[0]);
      }),
    );
    $("#build-preview").addEventListener("click", () => {
      save("dataset", source === "example" ? chosen : "filings");
      const b = $("#build-preview");
      b.disabled = true;
      b.classList.add("preparing");
      setText("#build-text", "Opening your dashboard preview");
      setTimeout(() => (location.href = "dashboard.html"), motion ? 550 : 0);
    });
    if (source === "example") example();
    else {
      setText("#selection-kind", "Your JSON · layout preview");
      setText("#selection-name", stored("upload", ""));
      setText(
        "#source-status",
        "Design preview uses fictional figures, not your uploaded records.",
      );
      $("#build-preview").disabled = false;
      $(".upload-panel").classList.add("active-source");
    }
  }
  if (screen === "dashboard") {
    const select = $("#dataset-choice");
    select.innerHTML = data
      .map((d) => `<option value="${d.id}">${esc(d.label)}</option>`)
      .join("");
    select.value = chosen;
    const report = () => data.find((d) => d.id === chosen),
      current = () => report().modes[mode];
    const mainColor = () =>
      getComputedStyle(document.body).getPropertyValue("--chart").trim();
    function axes(w, h, ymin, ymax) {
      const rough = (ymax - ymin) / 4,
        magnitude = 10 ** Math.floor(Math.log10(rough || 1)),
        fraction = rough / magnitude,
        step =
          (fraction <= 1
            ? 1
            : fraction <= 2
              ? 2
              : fraction <= 2.5
                ? 2.5
                : fraction <= 5
                  ? 5
                  : 10) * magnitude;
      ymin = Math.floor(ymin / step) * step;
      ymax = Math.ceil(ymax / step) * step;
      if (ymin === ymax) ymax += step;
      const count = Math.round((ymax - ymin) / step);
      const l = 60,
        r = 20,
        t = 22,
        b = 42,
        pw = w - l - r,
        ph = h - t - b;
      let out = "";
      for (let i = 0; i <= count; i++) {
        const y = t + (ph * i) / count,
          v = ymax - step * i;
        out += `<line x1="${l}" x2="${w - r}" y1="${y}" y2="${y}" stroke="var(--grid)" stroke-dasharray="2 5"/><text x="${l - 12}" y="${y + 4}" text-anchor="end" class="axis-label">${esc(compact(v))}</text>`;
      }
      return {
        l,
        r,
        t,
        b,
        pw,
        ph,
        out,
        y: (v) => t + ph - ((v - ymin) / (ymax - ymin)) * ph,
      };
    }
    function lineChart(points, key, label, w = 820, h = 295) {
      if (innerWidth <= 620) {
        w = 500;
        h = 270;
      }
      const nums = points
        .map((p) => p[key])
        .filter((n) => typeof n === "number" && Number.isFinite(n));
      if (!nums.length)
        return '<div class="chart-empty">No compatible observations in this mode.</div>';
      let lo = Math.min(0, ...nums),
        hi = Math.max(0, ...nums);
      if (lo === hi) hi = lo + 1;
      const a = axes(w, h, lo, hi * 1.12),
        x = (i) => a.l + (i * a.pw) / Math.max(1, points.length - 1);
      let path = "",
        paths = [],
        marks = "",
        ticks = "",
        started = false;
      const stride = Math.max(1, Math.ceil(points.length / 6));
      points.forEach((p, i) => {
        if (p.sort === "9999" && i > 0 && points[i - 1].sort !== "9999") {
          if (path) paths.push(path);
          path = "";
          started = false;
        }
        if (i % stride === 0 || i === points.length - 1)
          ticks += `<text x="${x(i)}" y="${h - 15}" text-anchor="middle" class="axis-label">${esc(innerWidth <= 620 && /^\d{4}-\d{2}-\d{2}/.test(p.label) ? p.label.slice(5, 10) : p.label.slice(0, 10))}</text>`;
        if (typeof p[key] !== "number") {
          if (path) paths.push(path);
          path = "";
          started = false;
          return;
        }
        path += `${started ? "L" : "M"}${x(i)},${a.y(p[key])} `;
        started = true;
        const highlighted = p.caution && mode === "cleaned";
        marks += `<circle class="plot-point ${highlighted ? "flagged" : ""}" tabindex="${marks ? "-1" : "0"}" role="button" aria-label="${esc(`${p.label}: ${fmt(p[key])}. ${highlighted ? "Caution: source anomaly retained." : "Open exact values."}`)}" cx="${x(i)}" cy="${a.y(p[key])}" r="${highlighted ? 5 : 3.2}" fill="${highlighted ? "var(--warning-bg)" : "var(--surface)"}" stroke="${highlighted ? "var(--warning-ink)" : mainColor()}" stroke-width="${highlighted ? 2 : 1.8}" data-point="${i}" data-key="${key}"><title>${esc(p.label)}: ${esc(fmt(p[key]))}</title></circle>`;
      });
      if (path) paths.push(path);
      let median = "";
      if (key === "value" && current().stats.median !== null) {
        const y = a.y(current().stats.median);
        median = `<line x1="${a.l}" x2="${w - a.r}" y1="${y}" y2="${y}" stroke="var(--muted)" stroke-width="1" stroke-dasharray="6 5"/>`;
      }
      return svg(
        w,
        h,
        a.out +
          median +
          paths
            .map(
              (d) =>
                `<path class="data-line" d="${d}" fill="none" stroke="${mainColor()}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"/>`,
            )
            .join("") +
          marks +
          ticks,
        label,
      );
    }
    function histogramChart() {
      const bins = current().histogram,
        w = 580,
        h = 230;
      if (!bins.length)
        return '<div class="chart-empty">No numeric source values to plot.</div>';
      const max = Math.max(...bins.map((b) => b.count), 1),
        a = axes(w, h, 0, max * 1.15),
        bw = a.pw / bins.length;
      return svg(
        w,
        h,
        a.out +
          bins
            .map(
              (b, i) =>
                `<rect x="${a.l + i * bw + 3}" y="${a.y(b.count)}" width="${bw - 6}" height="${a.y(0) - a.y(b.count)}" fill="var(--chart-soft)"/>${innerWidth > 620 || i % Math.max(1, Math.ceil(bins.length / 4)) === 0 || i === bins.length - 1 ? `<text x="${a.l + (i + 0.5) * bw}" y="${h - 16}" text-anchor="middle" class="axis-label">${esc(compact(b.low))}</text>` : ""}`,
            )
            .join(""),
        "Distribution histogram; exact bin counts available in the data dialog.",
      );
    }
    function groupChart() {
      const groups = current().groups,
        w = 580,
        h = 230,
        max = Math.max(...groups.map((g) => g.value), 1),
        left = 125,
        pw = w - left - 45,
        bh = 27;
      return svg(
        w,
        h,
        groups
          .map(
            (g, i) =>
              `<text x="${left - 12}" y="${26 + i * bh}" text-anchor="end" class="axis-label">${esc(g.label.slice(0, 20))}</text><rect x="${left}" y="${13 + i * bh}" width="${(g.value / max) * pw}" height="17" fill="${i === 0 ? "var(--chart)" : "var(--chart-soft)"}"/><text x="${left + (g.value / max) * pw + 9}" y="${26 + i * bh}" class="axis-label">${g.value}</text>`,
          )
          .join(""),
        "Record count by category.",
      );
    }
    function scatterChart() {
      const ps = current().pairs,
        w = 580,
        h = 230;
      if (!ps.length)
        return '<div class="chart-empty">No complete numeric pairs.</div>';
      const xs = ps.map((p) => p.x),
        ys = ps.map((p) => p.y),
        xlo = Math.min(0, ...xs),
        xhi = Math.max(...xs, 1) * 1.1,
        ylo = Math.min(0, ...ys),
        yhi = Math.max(...ys, 1) * 1.1,
        a = axes(w, h, ylo, yhi),
        x = (v) => a.l + ((v - xlo) / (xhi - xlo)) * a.pw;
      return svg(
        w,
        h,
        a.out +
          ps
            .map(
              (p) =>
                `<circle cx="${x(p.x)}" cy="${a.y(p.y)}" r="4.5" fill="var(--chart)" opacity=".75"><title>${esc(`${p.label}: ${fmt(p.x)}, ${fmt(p.y)}`)}</title></circle>`,
            )
            .join("") +
          Array.from(
            { length: 4 },
            (_, i) =>
              `<text x="${a.l + (a.pw * i) / 3}" y="${h - 14}" class="axis-label" text-anchor="middle">${esc(compact(xlo + ((xhi - xlo) * i) / 3))}</text>`,
          ).join(""),
        `${report().primary} and ${report().secondary}; correlation is not causation.`,
      );
    }
    function renderAudit() {
      const d = report(),
        query = $("#audit-search").value.toLowerCase(),
        filter = $("#audit-filter").value;
      let actions = d.actions.filter(
        (a) =>
          (filter === "all" || a.outcome === filter) &&
          (!query || JSON.stringify(a).toLowerCase().includes(query)),
      );
      if ($("#attention-first").checked)
        actions.sort((a, b) => Number(b.caution) - Number(a.caution));
      $("#audit-body").innerHTML = actions
        .map(
          (a) =>
            `<tr><td><strong>${esc(a.id)}</strong><small>${
              a.rows.length
                ? "Source " +
                  a.rows
                    .slice(0, 4)
                    .map((n) => n + 1)
                    .join(", ")
                : "Dataset gap"
            }</small></td><td><strong>${esc(a.issue)}</strong><small>${esc(a.field)}</small></td><td>${esc(a.handling)}</td><td><span class="outcome ${a.caution ? "uncertain" : "resolved"}">${a.caution ? "⚠ " : ""}${a.outcome === "retained" ? "Retained with caution" : a.outcome === "gap" ? "Explicit gap" : a.outcome === "corrected" ? "Corrected" : "Excluded"}</span></td><td><details><summary>Evidence</summary><pre>${esc(JSON.stringify({ before: a.before, after: a.after }, null, 2))}</pre></details></td></tr>`,
        )
        .join("");
      setText(
        "#audit-count",
        `${actions.length} of ${d.actions.length} handling actions`,
      );
    }
    function render() {
      const d = report(),
        v = current(),
        u = mode === "raw" ? "source units" : d.unit || "recorded units",
        valid = v.points.filter((p) => typeof p.value === "number"),
        last = valid.filter((p) => p.sort !== "9999").at(-1) ?? valid.at(-1),
        stats = v.stats;
      document.body.dataset.mode = mode;
      setText("#dataset-title", d.title);
      setText(
        "#dataset-subtitle",
        `${d.count} source records · ${d.fields} inferred fields · ${d.time} order`,
      );
      setText("#active-records", v.count);
      setText(
        "#records-note",
        mode === "raw"
          ? "All source versions included"
          : `${d.count - v.count} repeated or superseded rows omitted`,
      );
      setText(
        "#latest-value",
        money(last?.value, mode === "cleaned" ? d.unit : ""),
      );
      setText("#latest-label", `Latest ${d.primary.toLowerCase()}`);
      setText("#latest-period", last?.label ?? "Not available");
      setText(
        "#median-value",
        money(stats.median, mode === "cleaned" ? d.unit : ""),
      );
      setText("#median-note", `${stats.count} numeric observations · ${u}`);
      setText("#caution-count", d.actions.filter((a) => a.caution).length);
      setText("#caution-note", "Handled with visible uncertainty");
      const upload = stored("upload", "");
      $("#uploaded-preview").hidden = !upload;
      if (upload)
        setText(
          "#uploaded-preview",
          `Layout preview for ${upload}. Charts below still use the fictional ${d.label.toLowerCase()} sample; your file has not been analyzed.`,
        );
      const isFinancial = d.id === "filings";
      const title =
        mode === "raw"
          ? "Raw values can distort the picture."
          : isFinancial
            ? "Possible unit mismatch in FY 2023–24."
            : `${d.primary}: unusual observations remain in the data.`;
      setText("#warning-title", title);
      setText(
        "#warning-description",
        mode === "raw"
          ? "Units, text numbers, duplicates, and earlier versions are shown as supplied. Interpret comparisons cautiously."
          : isFinancial
            ? "Revenue falls 98.6%, then jumps 12,521.8%. Reported amounts are retained, not silently changed."
            : "Statistical flags and incomplete observations have a documented treatment. A treatment is not independent verification.",
      );
      $$("button[data-mode]").forEach((b) =>
        b.setAttribute("aria-pressed", String(b.dataset.mode === mode)),
      );
      setText(
        "#mode-description",
        mode === "cleaned"
          ? "Canonical units · selected versions · explicit gaps"
          : "Untouched figures · original scales · all versions",
      );
      setText("#main-chart-title", `${d.primary} over time`);
      setText("#main-chart-subtitle", `${u} · observed values, not a forecast`);
      $("#main-plot").innerHTML = lineChart(
        v.points,
        "value",
        `${d.primary} over time`,
      );
      setText(
        "#chart-story",
        isFinancial && mode === "cleaned"
          ? "Revenue grows across the reported years, but the 2023–24 collapse interrupts the story. That uncertainty stays visible."
          : mode === "raw"
            ? "This is how the source looks before treatment. Values on a common axis are not necessarily comparable."
            : `Typical ${d.primary.toLowerCase()} is ${fmt(stats.median)} ${u}. Extreme observations remain visible rather than being clipped.`,
      );
      setText("#evidence-mean", fmt(stats.mean));
      setText("#evidence-median", fmt(stats.median));
      setText("#evidence-iqr", fmt(stats.iqr));
      setText("#evidence-stddev", fmt(stats.stdDev));
      setText(
        "#evidence-mode",
        stats.modes.length
          ? stats.modes.slice(0, 3).map(fmt).join(", ")
          : "No repeat",
      );
      setText("#evidence-outliers", stats.outliers.length);
      setText("#distribution-title", `${d.primary} distribution`);
      $("#histogram-plot").innerHTML = histogramChart();
      setText(
        "#distribution-insight",
        `${stats.count} numeric observations. Median ${fmt(stats.median)}; extreme values stretch the range.`,
      );
      setText("#group-title", `Records by ${d.group.toLowerCase()}`);
      $("#group-plot").innerHTML = groupChart();
      setText(
        "#group-insight",
        `${v.groups[0]?.label ?? "No group"} accounts for ${v.groups[0]?.value ?? 0} records in this view. Counts include only the selected mode.`,
      );
      setText("#scatter-title", `${d.primary} vs ${d.secondary}`);
      $("#scatter-plot").innerHTML = scatterChart();
      setText(
        "#scatter-insight",
        `${v.pairs.length} complete pairs · Pearson r ${v.correlation === null ? "unavailable" : v.correlation.toFixed(2)}. Association does not establish cause.`,
      );
      setText("#secondary-title", `${d.secondary} over time`);
      $("#secondary-plot").innerHTML = lineChart(
        v.points,
        "second",
        `${d.secondary} over time`,
        580,
        230,
      );
      setText(
        "#secondary-insight",
        `Independent scale · ${mode === "raw" ? "source units" : d.secondaryUnit || "recorded units"}. Missing values remain gaps.`,
      );
      $$("[data-point]").forEach((point) =>
        point.addEventListener("click", () =>
          showValues(Number(point.dataset.point)),
        ),
      );
      $$("[data-point]").forEach((point) =>
        point.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            showValues(Number(point.dataset.point));
          } else if (
            ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
          ) {
            e.preventDefault();
            const siblings = [
                ...point.closest("svg").querySelectorAll("[data-point]"),
              ],
              at = siblings.indexOf(point),
              next =
                e.key === "Home"
                  ? 0
                  : e.key === "End"
                    ? siblings.length - 1
                    : Math.max(
                        0,
                        Math.min(
                          siblings.length - 1,
                          at + (e.key === "ArrowRight" ? 1 : -1),
                        ),
                      );
            point.tabIndex = -1;
            siblings[next].tabIndex = 0;
            siblings[next].focus();
          }
        }),
      );
      renderAudit();
    }
    function openDialog(title, html) {
      setText("#dialog-title", title);
      $("#dialog-content").innerHTML = html;
      $("#detail-dialog").showModal();
    }
    function showValues(index) {
      const p = current().points[index];
      openDialog(
        "Exact observation",
        `<p class="dialog-lead">${esc(p.label)}</p><dl class="value-list"><dt>Source row</dt><dd>${p.source + 1}</dd><dt>${esc(report().primary)}</dt><dd>${esc(fmt(p.value))}</dd><dt>${esc(report().secondary)}</dt><dd>${esc(fmt(p.second))}</dd><dt>Mode</dt><dd>${mode}</dd></dl>${p.caution ? '<p class="dialog-caution">⚠ This observation has a documented caution. Inspect its treatment in the handling log.</p>' : ""}`,
      );
    }
    $$("button[data-mode]").forEach((b) =>
      b.addEventListener("click", () => {
        mode = b.dataset.mode;
        save("mode", mode);
        render();
      }),
    );
    select.addEventListener("change", () => {
      chosen = select.value;
      save("dataset", chosen);
      save("upload", "");
      $("#audit-search").value = "";
      $("#audit-filter").value = "all";
      render();
    });
    $("#audit-search").addEventListener("input", renderAudit);
    $("#audit-filter").addEventListener("change", renderAudit);
    $("#attention-first").addEventListener("change", renderAudit);
    $$("[data-inspect-warning]").forEach((b) =>
      b.addEventListener("click", () => {
        const issues = report().actions.filter(
          (a) =>
            a.caution && (a.field === report().primaryKey || a.field === "*"),
        );
        openDialog(
          "What you should know",
          `<p class="dialog-lead">Figures remain uncertain even after treatment.</p>${issues
            .slice(0, 8)
            .map(
              (a) =>
                `<article class="dialog-issue"><h3>${esc(a.issue)}</h3><p>${esc(a.handling)}</p></article>`,
            )
            .join(
              "",
            )}<a class="text-link" href="#handling" onclick="document.getElementById('detail-dialog').close()">See every treatment in the handling table</a>`,
        );
      }),
    );
    $("#show-values").addEventListener("click", () =>
      openDialog(
        "Underlying chart values",
        `<div class="dialog-table"><table><thead><tr><th>Period</th><th>${esc(report().primary)}</th><th>${esc(report().secondary)}</th></tr></thead><tbody>${current()
          .points.map(
            (p) =>
              `<tr><td>${esc(p.label)}</td><td class="numeric">${esc(fmt(p.value))}</td><td class="numeric">${esc(fmt(p.second))}</td></tr>`,
          )
          .join("")}</tbody></table></div>`,
      ),
    );
    $("#export-preview").addEventListener("click", () => {
      const payload = {
          designProposal: direction,
          notice:
            "Fictional example snapshot for design review. Not an analysis of an uploaded file.",
          dataset: report().id,
          mode,
          values: current(),
          actions: report().actions,
        },
        url = URL.createObjectURL(
          new Blob([JSON.stringify(payload, null, 2)], {
            type: "application/json",
          }),
        ),
        a = document.createElement("a");
      a.href = url;
      a.download = `filesure-${direction}-preview.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    $("#dialog-close").addEventListener("click", () =>
      $("#detail-dialog").close(),
    );
    let resizeTimer;
    addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(render, 100);
    });
    render();
  }
})();
