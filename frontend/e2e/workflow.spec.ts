import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";

test("guided project, numerical run, exports, responsive layouts and offline recovery", async ({
  page,
}) => {
  await page.goto("/#landing");
  await page.getByRole("button", { name: "Run guided example" }).click();
  await expect(
    page.getByRole("heading", { name: "Training", exact: true }),
  ).toBeVisible();
  await page.goto("/#simulation");
  const save = page.getByRole("button", { name: "Run & save" });
  const queued = page.waitForResponse(
    (r) => r.url().endsWith("/runs") && r.request().method() === "POST",
  );
  await save.click();
  const run = (await (await queued).json()).id;
  const source = page.getByLabel("Display source");
  await expect(
    source.locator("option[value='" + run + "/prediction']"),
  ).toHaveCount(1);
  await source.selectOption(run + "/prediction");
  await expect(page.getByText(/Saved field/)).toBeVisible();
  await page.reload();
  await source.selectOption(run + "/prediction");
  await expect(page.getByText(/Saved field/)).toBeVisible();
  await source.selectOption("");
  await page.getByText("Material & geometry").click();
  const length = page.getByRole("spinbutton", { name: "Span length (m)" });
  await length.fill("-1");
  await expect(length).toHaveValue("0.12");
  await page.getByText("Material & geometry").click();
  const output = resolve("..", "runtime", "qa");
  mkdirSync(output, { recursive: true });
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(350);
    await page.screenshot({
      path: resolve(output, `simulation-${width}.png`),
      fullPage: true,
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    );
    expect(overflow).toBe(false);
  }
  await page.goto("/#reports");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "CSV" }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(
    /aerotwin-.*\.csv/,
  );
  const pdfPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: "PDF" }).click();
  expect((await pdfPromise).suggestedFilename()).toMatch(/aerotwin-.*\.pdf/);
  await page.route("**/api/v1/projects", (route) => route.abort());
  await page.reload();
  await expect(page.getByText(/Local preview/).first()).toBeVisible();
  await page.unroute("**/api/v1/projects");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText(/Connected/).first()).toBeVisible();
});

test("WebGL failure keeps a readable 2D fallback", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (type: string, ...args: unknown[]) {
        if (type.startsWith("webgl")) return null;
        return original.apply(this, [type, ...args] as Parameters<
          typeof original
        >);
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByText(
      "3D unavailable. Stored field tables and plots remain accessible when a run is selected.",
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Thermal setup",
    }),
  ).toBeVisible();
});

test("supervised benchmark, checkpoint inference and simulation", async ({
  page,
}) => {
  await page.goto("/#landing");
  await page.getByRole("button", { name: "Run guided example" }).click();
  await page.getByText(/Optional · Train/).click();
  await page.getByRole("button", { name: "Prepare example" }).click();
  await expect(page.getByText(/Example ready/)).toBeVisible();
  const submit = async (name: string) => {
    const response = page.waitForResponse(
      (r) => r.url().endsWith("/runs") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name, exact: true }).click();
    const r = await response;
    expect(r.status()).toBe(202);
    return (await r.json()).id;
  };
  const id = await submit("Train example");
  await expect(
    page.getByRole("heading", { name: "Held-out benchmark scores" }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Checkpoint", exact: true })
    .selectOption(id);
  await expect(
    page.getByRole("button", { name: "Blade inference" }),
  ).toBeDisabled();
  const replay = await submit("Example inference");
  await expect(page.getByText(replay, { exact: true }).first()).toBeVisible();
  await expect(
    page.getByText("completed", { exact: true }).first(),
  ).toBeVisible();
  await page.evaluate(() => {
    location.hash = "simulation";
  });
  const simulation = await submit("Run & save");
  await page
    .getByLabel("Display source")
    .selectOption(simulation + "/prediction");
  await expect(page.getByText(/Saved field/)).toBeVisible();
});
