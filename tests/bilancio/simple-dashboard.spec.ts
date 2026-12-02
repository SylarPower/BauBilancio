import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
async function start(page: any) {
  await page.clock.install({ time: new Date("2026-03-12T12:00:00Z") });
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  s.assets = [newAccount("Test", "", "EUR", "", "")];
  s.movements = [
    ["2026-03-10", "-20", "expense"],
    ["2026-03-10", "200", "income"],
    ["2026-02-10", "-10", "expense"],
    ["2026-02-10", "100", "income"],
    ["2026-01-10", "1000", "income"],
    ["2026-01-10", "-5", "expense"],
  ].map(([date, amount, movementKind], i) => ({
    id: String(i),
    assetId: s.assets[0].id,
    date,
    amount,
    movementKind: movementKind as "expense" | "income",
    currency: "EUR",
    description: "Esempio",
    category: "Alimentari",
  }));
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  return cloud;
}
test("refresh restores verified access, reads latest data, does not rewrite; logout clears tab access", async ({
  page,
}) => {
  const cloud = await start(page),
    writes = cloud.writes;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Il tuo bilancio, in chiaro." }),
  ).toBeVisible();
  expect(cloud.writes).toBe(writes);
  expect(cloud.reads).toBeGreaterThan(1);
  expect(
    await page.evaluate(() => JSON.stringify({ ...localStorage })),
  ).not.toContain("test-refresh");
  const tab = await page.evaluate(() => JSON.stringify({ ...sessionStorage }));
  expect(tab).not.toContain("Alimentari");
  expect(tab).not.toContain("password");
  await page.getByRole("button", { name: "Profilo e impostazioni" }).click();
  await page.getByRole("button", { name: "Esci", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Accedi o crea account" }),
  ).toBeVisible();
});
for (const width of [320, 1440])
  test(`simple monthly overview and arbitrary comparison ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    await start(page);
    await expect(page.locator(".balance-controls")).not.toHaveAttribute(
      "open",
      "",
    );
    await expect(
      page.getByRole("combobox", { name: "Periodo", exact: true }),
    ).not.toBeVisible();
    await page.locator(".balance-controls > summary").click();
    await expect(
      page.getByRole("combobox", { name: "Periodo", exact: true }),
    ).toHaveValue("previous-month");
    await expect(page.locator(".movement-summary")).toContainText("100,00");
    await expect(page.locator(".movement-summary")).toContainText("10,00");
    await expect(page.locator(".movement-summary")).toContainText("100%");
    await page
      .getByRole("combobox", { name: "Periodo", exact: true })
      .selectOption("previous-month");
    await expect(page.locator(".movement-summary")).toContainText("100,00");
    await page
      .getByRole("combobox", { name: "Confronta con", exact: true })
      .selectOption("custom");
    await page.getByLabel("Inizio confronto").fill("2026-01-01");
    await page.getByLabel("Fine confronto").fill("2026-01-31");
    await expect(page.locator(".movement-summary")).toContainText("-90%");
    expect(await page.locator("body").innerText()).not.toMatch(
      /firebase|firestore|localstorage|sessionstorage/i,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/simple-${width}.png`,
      fullPage: true,
    });
  });

for (const width of [320, 1440])
  test(`data first, inline comparisons and centered signs ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    await start(page);
    const summary = page.locator(".movement-summary"),
      chart = page.locator(".overview-chart");
    await expect(page.locator(".balance-controls")).not.toHaveAttribute(
      "open",
      "",
    );
    await expect(summary).toContainText("2026-02-01 — 2026-02-28");
    await expect(summary).toContainText("+100,00");
    await expect(summary.getByLabel("Variazione entrate")).toHaveText("-90%");
    await expect(summary.getByLabel("Variazione uscite")).toHaveText("+100%");
    await expect(summary.getByLabel("Variazione differenza")).toHaveText(
      "-91%",
    );
    await expect(
      page.getByRole("heading", { name: "Rispetto al periodo precedente" }),
    ).toHaveCount(0);
    expect(
      await summary.evaluate((el) => el.getBoundingClientRect().top),
    ).toBeLessThan(380);
    expect(
      await chart.evaluate((el) => el.getBoundingClientRect().top),
    ).toBeLessThan(800);
    const signs = await summary
      .locator(".metric-label b")
      .evaluateAll((nodes) =>
        nodes.map((el) => {
          const box = el.getBoundingClientRect(),
            range = document.createRange();
          range.selectNodeContents(el);
          const glyph = range.getBoundingClientRect();
          return (
            box.width === 25 &&
            box.height === 25 &&
            Math.abs((glyph.left + glyph.right - box.left - box.right) / 2) <
              1 &&
            glyph.top >= box.top - 1 &&
            glyph.bottom <= box.bottom + 1
          );
        }),
      );
    expect(signs).toEqual([true, true]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: `test-results/data-first-${width}.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "Nascondi importi" }).click();
    await expect(summary).not.toContainText("100%");
    await expect(summary.getByLabel("Variazione entrate")).toHaveText("•••%");
  });

for (const width of [320, 1440])
  test(`category drilldown keeps context and restores the overview ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const cloud = await start(page);
    const s = structuredClone(cloud.document!);
    s.movements.push({
      id: "extra",
      assetId: s.assets[0].id,
      date: "2026-02-15",
      amount: "-30",
      currency: "EUR",
      description: "Test categoria",
      category: "Tempo libero",
      movementKind: "expense",
    });
    cloud.remote = s;
    await page.reload();
    const categories = page.locator(".category-chart-list");
    await expect(categories.locator("button")).toHaveCount(2);
    await expect(page.locator(".movement-summary")).toContainText("-40,00");
    const chart = page.locator(".overview-chart");
    await chart.locator("details > summary").click();
    await expect(chart.locator("tbody")).toContainText("-40,00");
    await categories.getByRole("button", { name: /Alimentari/ }).click();
    await expect(categories.locator("button")).toHaveCount(2);
    await expect(
      categories.getByRole("button", { name: /Alimentari/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(chart.locator("tbody")).toContainText("-10,00");
    await expect(page.locator(".balance-controls")).not.toHaveAttribute(
      "open",
      "",
    );
    await page
      .getByRole("button", { name: "Tutte le categorie", exact: true })
      .click();
    await expect(chart.locator("tbody")).toContainText("-40,00");
    await expect(page.locator(".active-category")).toHaveCount(0);
    await categories.getByRole("button", { name: /Tempo libero/ }).click();
    await expect(chart.locator("tbody")).toContainText("-30,00");
    await categories.getByRole("button", { name: /Tempo libero/ }).click();
    await expect(chart.locator("tbody")).toContainText("-40,00");
    expect(cloud.writes).toBe(0);
  });
