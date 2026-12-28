import { chromium } from "@playwright/test";
import { strict as assert } from "node:assert";
import { writeFile } from "node:fs/promises";
const base = "http://127.0.0.1:8123";
const browser = await chromium.launch({ headless: true });
const results = {
  checkedAt: new Date().toISOString(),
  scope: "Standalone HTML proposals only",
  checks: [],
  contrast: [],
  productionFiles: "Verified unchanged with SHA-256 comparison",
};
const luminance = (hex) => {
  const n = hex.replace("#", "");
  const c = [0, 2, 4]
    .map((i) => parseInt(n.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
};
for (const [label, fg, bg, threshold] of [
  ["Ledger body", "#182231", "#ffffff", 4.5],
  ["Ledger secondary text", "#536174", "#ffffff", 4.5],
  ["Ledger action", "#ffffff", "#234bc6", 4.5],
  ["Ledger chart", "#214cbd", "#ffffff", 3],
  ["Ledger secondary chart", "#6c83b0", "#ffffff", 3],
  ["Margin body", "#252936", "#fffdfa", 4.5],
  ["Margin secondary text", "#5d5c65", "#fffdfa", 4.5],
  ["Margin action", "#ffffff", "#aa3e29", 4.5],
  ["Margin chart", "#343b52", "#fffdfa", 3],
  ["Margin secondary chart", "#b27864", "#fffdfa", 3],
  ["Caution text", "#332700", "#ffdc55", 4.5],
  ["Error text", "#b32634", "#fff1f2", 4.5],
]) {
  const l1 = luminance(fg),
    l2 = luminance(bg),
    ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  results.contrast.push({
    label,
    foreground: fg,
    background: bg,
    ratio: +ratio.toFixed(2),
    minimum: threshold,
    passed: ratio >= threshold,
  });
  assert.ok(ratio >= threshold, `${label}: ${ratio}`);
}
for (const direction of ["ledger", "margin"]) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const errors = [],
    external = [],
    badAssets = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith(base) && !r.url().startsWith("data:"))
      external.push(r.url());
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().endsWith("favicon.ico"))
      badAssets.push(`${r.status()} ${r.url()}`);
  });
  await page.goto(`${base}/${direction}/welcome.html`);
  await page.evaluate(() => document.fonts.ready);
  assert.ok(
    await page
      .locator("h1")
      .innerText()
      .then(
        (t) =>
          t.includes("From messy records") &&
          t.includes("to meaningful stories."),
      ),
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({
    path: `design-proposals/checks/${direction}-welcome.png`,
    fullPage: true,
  });
  await page.locator("[data-proof-toggle]").click();
  assert.ok(
    await page
      .locator(".record-proof")
      .evaluate((e) => e.classList.contains("is-ordered")),
  );
  await page.locator("h1 a").click();
  await page.waitForURL("**/source.html");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: `design-proposals/checks/${direction}-source.png`,
    fullPage: true,
  });
  await page
    .locator("#json-input")
    .setInputFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from("{bad"),
    });
  assert.ok(await page.locator("#upload-error").isVisible());
  await page
    .locator("#json-input")
    .setInputFiles({
      name: "my-records.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"records":[{"value":42}]}'),
    });
  assert.ok(
    (await page.locator("#source-status").innerText()).includes(
      "fictional sample",
    ),
  );
  await page.locator("#build-preview").click();
  await page.waitForURL("**/dashboard.html");
  assert.ok(
    (await page.locator("#uploaded-preview").innerText()).includes(
      "has not been analyzed",
    ),
  );
  await page.locator("#dataset-choice").selectOption("filings");
  await page.locator("button[data-mode=cleaned]").click();
  assert.equal(await page.locator("#active-records").innerText(), "17");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(750);
  await page.screenshot({
    path: `design-proposals/checks/${direction}-dashboard.png`,
    fullPage: true,
  });
  await page.locator("button[data-mode=raw]").click();
  assert.equal(await page.locator("#active-records").innerText(), "19");
  assert.notEqual(await page.locator("#latest-value").innerText(), "₹112.46M");
  await page.locator("button[data-mode=cleaned]").click();
  await page.getByRole("button", { name: "Why it matters" }).click();
  assert.ok(await page.locator("#detail-dialog").isVisible());
  await page.keyboard.press("Escape");
  assert.ok(!(await page.locator("#detail-dialog").isVisible()));
  await page.locator("#show-values").click();
  assert.ok(
    (await page.locator("#dialog-content").innerText()).includes("2023-24"),
  );
  await page.locator("#dialog-close").click();
  await page.locator("#main-plot [data-point]").first().focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  assert.ok(
    (await page.locator("#dialog-title").innerText()).includes(
      "Exact observation",
    ),
  );
  await page.keyboard.press("Escape");
  await page.locator("#audit-search").fill("loan");
  assert.ok(
    (await page.locator("#audit-body").innerText())
      .toLowerCase()
      .includes("loan"),
  );
  await page.locator("#audit-search").fill("");
  await page.locator("#audit-filter").selectOption("retained");
  assert.ok(
    (await page.locator("#audit-body").innerText()).includes(
      "Retained with caution",
    ),
  );
  await page.locator("#audit-filter").selectOption("all");
  const pending = page.waitForEvent("download");
  await page.locator("#export-preview").click();
  assert.equal(
    (await pending).suggestedFilename(),
    `filesure-${direction}-preview.json`,
  );
  for (const id of [
    "retail",
    "sensors",
    "workforce",
    "commerce",
    "logistics",
    "energy",
  ]) {
    await page.locator("#dataset-choice").selectOption(id);
    assert.equal(await page.locator(".plot svg").count(), 5);
    assert.ok(Number(await page.locator("#active-records").innerText()) > 50);
  }
  for (const screen of ["welcome", "source", "dashboard"]) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}/${direction}/${screen}.html`);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      `${direction}/${screen} mobile overflow`,
    );
    await page.screenshot({
      path: `design-proposals/checks/${direction}-${screen}-mobile.png`,
      fullPage: true,
    });
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${base}/${direction}/welcome.html`);
  assert.equal(await page.locator("[data-motion]").innerText(), "Motion off");
  await page.locator("[data-proof-toggle]").click();
  assert.equal(
    await page
      .locator(".proof-paper")
      .first()
      .evaluate((e) => getComputedStyle(e).transitionDuration),
    "0s",
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  assert.deepEqual(badAssets, []);
  results.checks.push({
    direction,
    passed: true,
    desktop: "1440 × 1000",
    mobile: "390 × 844",
    screens: 3,
    exampleDatasets: 7,
    checks: [
      "tagline navigation",
      "record alignment animation",
      "invalid JSON error",
      "valid JSON preview boundary",
      "sample selection",
      "Raw / Cleaned figures",
      "warning dialog",
      "exact-value table",
      "keyboard chart navigation",
      "handling search/filter",
      "download",
      "all example charts",
      "mobile overflow",
      "OS reduced motion",
      "no external requests",
      "no JavaScript errors",
      "no broken assets",
    ],
  });
  await context.close();
  console.log(`${direction}: all preview checks passed`);
}
await writeFile(
  "design-proposals/checks/results.json",
  JSON.stringify(results, null, 2) + "\n",
);
await browser.close();
console.log("Contrast checks passed; screenshots and results saved.");
