import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const demos = [
  ["filings", "Company filings"],
  ["retail", "Retail performance"],
  ["sensors", "Sensor telemetry"],
  ["workforce", "Workforce analytics"],
  ["commerce", "Commerce orders"],
  ["logistics", "Logistics operations"],
  ["energy", "Energy consumption"],
];
async function startExample(page: Page, id = "filings") {
  await page.goto("/source");
  await page
    .locator(".example-row")
    .filter({ has: page.locator(`input[value="${id}"]`) })
    .click();
  await page
    .getByRole("button", { name: "Build dashboard", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByLabel("Example dataset")).toHaveValue(id);
}
async function upload(page: Page, data: unknown, name = "uploaded.json") {
  await page.goto("/source");
  await page.getByLabel("Import JSON file").setInputFiles({
    name,
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(data)),
  });
  await expect(page.getByText("Valid JSON", { exact: false })).toBeVisible();
  await page
    .getByRole("button", { name: "Build dashboard", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("Margin welcome leads through source selection to the real dashboard", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("From messy records");
  await expect(page.locator("h1")).toContainText("to meaningful stories.");
  await page.getByRole("button", { name: "See the records line up" }).click();
  await expect(page.locator(".record-proof")).toHaveClass(/is-ordered/);
  await page.locator("h1 a").click();
  await expect(page).toHaveURL(/\/source$/);
  await page
    .getByRole("button", { name: "Build dashboard", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(
    page.getByRole("heading", { name: "Tarangini Packaging Private Limited" }),
  ).toBeVisible();
  await expect(page.locator("aside")).toHaveCount(0);
});

for (const [id, label] of demos)
  test(`live ${id} analysis supports both modes and adaptive charts`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await startExample(page, id);
    expect(await page.getByTestId("chart-card").count()).toBeGreaterThanOrEqual(
      5,
    );
    await expect(
      page.getByRole("button", { name: /^Cleaned/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: /^Raw/ }).click();
    await expect(page.getByRole("button", { name: /^Raw/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator(".raw-banner")).toContainText("Original values");
    expect(
      await page.locator('[data-testid="chart-card"] .caution-button').count(),
    ).toBeGreaterThanOrEqual(5);
    await page.getByRole("button", { name: /^Cleaned/ }).click();
    await expect(
      page.getByTestId("handling-table").locator("tbody tr").first(),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });

test("custom uploads drive actual chart values, not the fictional sample", async ({
  page,
}) => {
  const data = {
    company: "User Uploaded Analysis",
    records: [
      { id: "R2", date: "2024-02-01", amount: 250, group: "B" },
      { id: "R1", date: "2024-01-01", amount: "100", group: "A" },
      { id: "R3", date: "2024-03-01", amount: 400, group: "B" },
    ],
  };
  await upload(page, data, "my-company.json");
  await expect(
    page.getByRole("heading", { name: "User Uploaded Analysis" }),
  ).toBeVisible();
  await expect(page.getByTestId("latest-value")).toHaveText("400");
  await expect(page.getByTestId("observation-count")).toHaveText(/^3/);
  await page.getByRole("button", { name: "View exact values" }).click();
  await expect(page.getByRole("dialog")).toContainText("100");
  await expect(page.getByRole("dialog")).not.toContainText("112,460,000");
  await page.getByRole("button", { name: "Close evidence" }).click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export analysis" }).click();
  const exported = JSON.parse(
    await readFile((await (await pending).path())!, "utf8"),
  );
  expect(exported.source).toEqual(data);
  expect(exported.statistics.amount.cleaned.mean).toBe(250);
  expect(exported.statistics.amount.raw.count).toBe(2);
  expect(exported.statistics.amount.cleaned.count).toBe(3);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "User Uploaded Analysis" }),
  ).toBeVisible();
  await expect(page.getByTestId("latest-value")).toHaveText("400");
});

test("raw and cleaned values, queries, warnings, and exports preserve source evidence", async ({
  page,
}) => {
  await startExample(page);
  await expect(page.getByTestId("observation-count")).toHaveText(/^17/);
  await page.getByLabel("Primary measure").selectOption("revenue");
  await page.getByRole("button", { name: /^Raw/ }).click();
  await expect(page.getByTestId("observation-count")).toHaveText(/^19/);
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export analysis" }).click();
  const exported = JSON.parse(
    await readFile((await (await pending).path())!, "utf8"),
  );
  expect(exported.mode).toBe("raw");
  expect(
    exported.report.records.find((r: { source: number }) => r.source === 17).raw
      .revenue,
  ).toBe(8.91);
  expect(
    exported.report.records.find((r: { source: number }) => r.source === 17)
      .clean.revenue,
  ).toBe(891000);
  expect(exported.statistics.revenue.raw.count).toBe(10);
  expect(exported.statistics.revenue.cleaned.count).toBe(8);
  await page.getByRole("button", { name: /^Cleaned/ }).click();
  await page.getByRole("button", { name: "Why it matters" }).click();
  await expect(page.getByRole("dialog")).toContainText("Treatment");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .locator('[data-testid="chart-card"] .caution-button')
    .first()
    .click();
  await expect(page.getByRole("dialog")).toContainText("Interpret with care");
  await page.getByRole("button", { name: "Close evidence" }).click();
  await page.locator(".records-details>summary").click();
  await page.getByLabel("Query field").selectOption("revenue");
  await page.getByLabel("Query operator").selectOption("gt");
  await page.getByLabel("Query value").fill("60000000");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  const rows = page.getByTestId("records-table").locator("tbody tr");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("S1204");
  await expect(rows.nth(1)).toContainText("S1266");
  await page.getByLabel("Handling outcome").selectOption("retained");
  await page.getByLabel("Search handling log").fill("loan");
  await expect(page.getByTestId("handling-table")).toContainText(
    "Repayment precedes",
  );
  const treated = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export treated data" }).click();
  expect((await treated).suggestedFilename()).toBe(
    "filesure-treated-data.json",
  );
});

test("invalid uploads never open a sample dashboard, and valid sparse JSON remains supported", async ({
  page,
}) => {
  await page.goto("/source");
  await page.getByLabel("Import JSON file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{bad"),
  });
  await expect(page.getByRole("alert", { name: "Import error" })).toContainText(
    "invalid JSON",
  );
  await expect(
    page.getByRole("button", { name: "Build dashboard", exact: true }),
  ).toBeDisabled();
  await expect(page).toHaveURL(/\/source$/);
  for (const data of [
    [],
    null,
    ["red", "blue", "red"],
    [1, 1, 1, 2, 3],
    { hello: "world" },
  ]) {
    await upload(page, data);
    expect(await page.getByTestId("chart-card").count()).toBeGreaterThanOrEqual(
      5,
    );
    await expect(page.getByLabel("Example dataset")).toHaveValue("imported");
    await page.getByRole("button", { name: /^Raw/ }).click();
    await page.getByRole("button", { name: /^Cleaned/ }).click();
  }
});

test("multiple collections and chosen mode survive refresh and navigation", async ({
  page,
}) => {
  await upload(page, {
    title: "Several tables",
    orders: [
      { id: "A", date: "2024-01-01", amount: 1 },
      { id: "B", date: "2024-02-01", amount: 2 },
    ],
    staff: [{ id: "C", salary: 40 }],
  });
  await page.getByLabel("Record collection").selectOption("$.staff");
  await expect(page.getByTestId("observation-count")).toHaveText(/^1/);
  await expect(page.getByLabel("Primary measure")).toHaveValue("salary");
  await page.getByRole("button", { name: /^Raw/ }).click();
  await page.reload();
  await expect(page.getByLabel("Record collection")).toHaveValue("$.staff");
  await expect(page.getByRole("button", { name: /^Raw/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("link", { name: "Change source" }).click();
  await expect(page).toHaveURL(/\/source$/);
  await page.goBack();
  await expect(page.getByLabel("Record collection")).toHaveValue("$.staff");
});

test("direct dashboard access requires a real source; corrupted sessions recover safely", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/source$/);
  await page.evaluate(() =>
    sessionStorage.setItem("filesure.workspace.v1", "{broken"),
  );
  await page.reload();
  await expect(
    page.getByText("Your previous session could not be restored.", {
      exact: false,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Build dashboard", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test("animations respect OS reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "See the records line up" }).click();
  expect(
    await page
      .locator(".proof-paper")
      .first()
      .evaluate((e) => getComputedStyle(e).transitionDuration),
  ).toBe("0s");
});

test("all three screens fit mobile, with local fonts and no external upload requests", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (r) => {
    if (
      !r.url().startsWith("http://127.0.0.1:3100") &&
      !r.url().startsWith("data:") &&
      !r.url().startsWith("blob:")
    )
      external.push(r.url());
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "/private/tmp/filesure-margin-welcome.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("link", { name: "Start with your data" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "/private/tmp/filesure-margin-welcome-mobile.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Start with your data" }).click();
  await expect(
    page.getByRole("button", { name: "Build dashboard", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "/private/tmp/filesure-margin-source-mobile.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Build dashboard", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({
    path: "/private/tmp/filesure-margin-dashboard-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "/private/tmp/filesure-margin-dashboard.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 800 });
  for (const route of ["/", "/source", "/dashboard"]) {
    await page.goto(route);
    if (route === "/dashboard")
      await expect(page.getByLabel("Example dataset")).toBeVisible();
    else await expect(page.locator("h1")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(320);
  }
  expect(external).toEqual([]);
});

test("statistical context explains the data and keeps exact figures available as evidence", async ({
  page,
}) => {
  await startExample(page, "sensors");
  const section = page.locator("#statistics");
  await expect(
    section.getByRole("heading", { name: "What the numbers mean" }),
  ).toBeVisible();
  await expect(section.locator(".statistical-lead")).toContainText(
    "One unusual value lifts the average",
  );
  await expect(section.locator(".statistical-takeaways")).toContainText(
    "450 °C",
  );
  await expect(section.locator(".statistical-takeaways")).toContainText(
    "not a change to your dataset",
  );
  await expect(section.locator(".stats-strip")).toBeHidden();
  await section.locator(".statistics-evidence>summary").click();
  await expect(section.locator(".stats-strip")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await section.screenshot({
    path: "/private/tmp/filesure-statistical-story.png",
  });
  await page.getByRole("button", { name: /^Raw/ }).click();
  await expect(section.locator(".statistical-sample")).toContainText(
    "Source units and versions have not been reconciled",
  );
  await section
    .getByRole("button", { name: "Compare the cleaned view" })
    .click();
  await expect(page.getByRole("button", { name: /^Cleaned/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});

test("upload feedback reflects real file validation and shows the success state", async ({
  page,
}) => {
  await page.goto("/source");
  await page
    .getByLabel("Import JSON file")
    .setInputFiles({
      name: "animation.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({ records: [{ id: "A", value: 42 }] }),
      ),
    });
  await expect(page.locator(".dropzone")).toHaveAttribute(
    "data-upload-state",
    "ready",
  );
  await expect(page.locator(".upload-success-note")).toContainText(
    "Valid JSON",
  );
  await expect(page.locator(".upload-glyph")).toHaveClass(/glyph-ready/);
  await page
    .getByLabel("Import JSON file")
    .setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("{bad"),
    });
  await expect(page.locator(".dropzone")).toHaveAttribute(
    "data-upload-state",
    "error",
  );
  await expect(page.getByRole("alert", { name: "Import error" })).toContainText(
    "invalid JSON",
  );
  await expect(
    page.getByRole("button", { name: "Build dashboard", exact: true }),
  ).toBeDisabled();
});

test("build feedback follows worker milestones and cancellation never replaces the dataset", async ({
  page,
}) => {
  await page.goto("/source");
  await page
    .getByRole("button", { name: "Build dashboard", exact: true })
    .click();
  const building = page.getByRole("dialog", {
    name: "Making sense of your records.",
  });
  await expect(building).toBeVisible();
  await page.getByRole("button", { name: "Cancel dashboard build" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/source$/);
  expect(
    await page.evaluate(() => sessionStorage.getItem("filesure.workspace.v1")),
  ).toBeNull();
  await page
    .getByRole("button", { name: "Build dashboard", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page.getByRole("dialog").getByRole("progressbar"),
  ).toHaveAttribute("aria-valuemax", "8");
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByTestId("observation-count")).toHaveText(/^17/);
});

test("background analysis failures close feedback and never open a sample dashboard", async ({
  page,
}) => {
  await page.goto("/source");
  const source = {
    records: [
      Object.fromEntries(
        Array.from({ length: 251 }, (_, i) => [`field_${i}`, i]),
      ),
    ],
  };
  await page
    .getByLabel("Import JSON file")
    .setInputFiles({
      name: "too-wide.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(source)),
    });
  await expect(page.getByText("Valid JSON", { exact: false })).toBeVisible();
  await page
    .getByRole("button", { name: "Build dashboard", exact: true })
    .click();
  await expect(page.getByRole("alert", { name: "Import error" })).toContainText(
    "250 flattened fields",
  );
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/source$/);
  expect(
    await page.evaluate(() => sessionStorage.getItem("filesure.workspace.v1")),
  ).toBeNull();
});
