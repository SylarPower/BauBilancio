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
    await expect(summary.getByLabel("Variazione flusso di cassa")).toHaveText(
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
    expect(signs).toEqual([]);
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
  for (const theme of ["light", "amoled"])
    test(`category drilldown filters everything and restores the overview ${width} ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 950 });
      const cloud = await start(page);
      await page.evaluate((t) => {
        localStorage.setItem("bau-theme", t);
        document.documentElement.dataset.theme = t;
      }, theme);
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
      s.movements.push({
        id: "extra-prior",
        assetId: s.assets[0].id,
        date: "2026-01-15",
        amount: "-20",
        currency: "EUR",
        description: "Test confronto",
        category: "Tempo libero",
        movementKind: "expense",
      });
      cloud.remote = s;
      await page.reload();
      const categories = page.locator(".category-chart-list");
      await expect(categories.locator("button")).toHaveCount(2);
      await expect(page.locator(".movement-summary")).toContainText("-40,00");
      const chart = page.locator(".overview-chart");
      await expect(page.getByLabel("Raggruppa per")).toHaveValue("day");
      await page.getByLabel("Raggruppa per").selectOption("month");
      await chart.locator("details > summary").click();
      await expect(chart.locator("tbody")).toContainText("-40,00");
      await categories.getByRole("button", { name: /Alimentari/ }).click();
      await expect(categories.locator("button")).toHaveCount(2);
      await expect(
        categories.getByRole("button", { name: /Alimentari/ }),
      ).toHaveAttribute("aria-pressed", "true");
      await expect(chart.locator("tbody")).toContainText("-10,00");
      await expect(
        page.locator(".movement-summary").getByLabel("Variazione uscite"),
      ).toHaveText("+100%");
      await expect(
        page.locator(".movement-insights .movement-ring"),
      ).toContainText("-40,00");
      await expect(
        page.locator('.category-slice[data-selected="true"]'),
      ).toHaveCount(1);
      await expect(
        page.locator('.category-slice[data-selected="false"]'),
      ).toHaveAttribute("opacity", "0.3");
      await expect(page.locator(".movement-summary")).not.toContainText(
        "-40,00",
      );
      const reset = page.getByRole("button", {
        name: "Tutte le categorie",
        exact: true,
      });
      const inViewport = await reset.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= 0 &&
          r.right <= innerWidth &&
          r.top >= 0 &&
          r.bottom <= innerHeight
        );
      });
      expect(inViewport).toBe(true);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await expect(reset).toBeInViewport();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/filtered-${width}-${theme}.png`,
        fullPage: true,
      });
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
      await expect(
        page.locator(".movement-summary").getByLabel("Variazione uscite"),
      ).toHaveText("+50%");
      await categories.getByRole("button", { name: /Tempo libero/ }).click();
      await expect(chart.locator("tbody")).toContainText("-40,00");
      expect(cloud.writes).toBe(0);
    });

for (const width of [320, 1440])
  test(`category reset stacks with unsaved changes and handles empty long categories ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const cloud = await start(page);
    const seeded = structuredClone(cloud.document!);
    seeded.movements.push({
      id: "long-income",
      assetId: seeded.assets[0].id,
      date: "2026-01-20",
      amount: "7",
      currency: "EUR",
      description: "Rendita sintetica",
      category: "Interessi, dividendi e affitti ricevuti",
      movementKind: "income",
    });
    cloud.remote = seeded;
    await page.reload();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Movimenti", exact: true })
      .click();
    await page
      .locator(".movement-row")
      .first()
      .getByLabel("Categoria del movimento")
      .selectOption("Shopping");
    await expect(page.locator(".draft-save-bar")).toBeVisible();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Dashboard", exact: true })
      .click();
    await page
      .locator(".category-chart-list")
      .getByRole("button", { name: /Alimentari/ })
      .click();
    const dock = page.locator(".workspace-floating-actions");
    await expect(dock.locator(".category-reset-bar")).toBeVisible();
    await expect(dock.locator(".draft-save-bar")).toBeVisible();
    const stacked = await dock.evaluate((el) => {
      const reset = el
          .querySelector(".category-reset-bar")!
          .getBoundingClientRect(),
        draft = el.querySelector(".draft-save-bar")!.getBoundingClientRect();
      return (
        reset.top >= 0 &&
        draft.top >= 0 &&
        (reset.bottom <= draft.top || draft.bottom <= reset.top) &&
        reset.right <= innerWidth &&
        draft.right <= innerWidth &&
        reset.left >= 0 &&
        draft.left >= 0 &&
        reset.bottom <= innerHeight &&
        draft.bottom <= innerHeight
      );
    });
    expect(stacked).toBe(true);
    await page.screenshot({
      path: `test-results/floating-stack-${width}.png`,
      fullPage: false,
    });
    await page
      .getByRole("button", { name: "Tutte le categorie", exact: true })
      .click();
    await expect(page.locator(".movement-summary h2")).toBeFocused();
    await page.locator(".balance-controls > summary").click();
    await page.locator(".movement-filter-panel > summary").click();
    await page
      .locator(".movement-filter-panel")
      .getByRole("combobox", { name: "Categoria", exact: true })
      .selectOption("Interessi, dividendi e affitti ricevuti");
    await expect(
      page.getByRole("button", { name: "Tutte le categorie", exact: true }),
    ).toBeInViewport();
    const fits = await page
      .locator(".category-reset-bar")
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          el.getBoundingClientRect().right <= innerWidth,
      );
    expect(fits).toBe(true);
    await page
      .getByRole("button", { name: "Tutte le categorie", exact: true })
      .click();
    await expect(page.locator(".category-reset-bar")).toHaveCount(0);
    await expect(page.locator(".draft-save-bar")).toBeVisible();
    expect(cloud.writes).toBe(0);
  });

for (const width of [320, 1440])
  test(`daily flows keep calendar gaps and toast expires without losing draft ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const cloud = await start(page);
    const s = structuredClone(cloud.document!);
    s.movements.push({
      id: "later",
      assetId: s.assets[0].id,
      date: "2026-02-13",
      amount: "-25",
      currency: "EUR",
      description: "Giorno successivo",
      category: "Tempo libero",
      movementKind: "expense",
    });
    cloud.remote = s;
    await page.reload();
    const chart = page.locator(".overview-chart");
    await expect(page.getByLabel("Raggruppa per")).toHaveValue("day");
    await expect(chart.locator(".daily-flow-bar")).toHaveCount(8);
    await expect(chart.locator("polyline")).toHaveCount(0);
    await chart.locator("details > summary").click();
    await expect(chart.locator("tbody")).toContainText("2026-02-11");
    await expect(chart.locator("tbody")).toContainText("2026-02-12");
    expect(
      await chart
        .locator("svg")
        .evaluate((el) => !/NaN|Infinity/.test(el.outerHTML)),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/daily-gaps-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Movimenti", exact: true })
      .click();
    await page
      .locator(".movement-row")
      .first()
      .getByLabel("Categoria del movimento")
      .selectOption("Shopping");
    const toast = page.locator(".feedback-toast");
    await expect(toast).toContainText("bozza");
    expect(
      await toast.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          r.left >= 0 &&
          r.right <= innerWidth
        );
      }),
    ).toBe(true);
    await page.mouse.move(0, 0);
    await page.locator("h1").click();
    await page.clock.runFor(6000);
    await expect(toast).toHaveCount(0);
    await expect(page.locator(".draft-save-bar")).toBeVisible();
    expect(cloud.writes).toBe(0);
  });

for (const width of [320, 390, 768, 1440])
  test(`summary decimals smaller and dense chart fits card ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const cloud = await start(page);
    const s = structuredClone(cloud.document!);
    s.movements = Array.from({ length: 28 }, (_, i) => ({
      id: `dense-${i}`,
      assetId: s.assets[0].id,
      date: `2026-02-${String(i + 1).padStart(2, "0")}`,
      amount: i % 2 ? "125.37" : "-37.29",
      currency: "EUR",
      description: "Dense sample",
      category: "Alimentari",
      movementKind: i % 2 ? "income" : "expense",
    }));
    cloud.remote = s;
    await page.reload();
    for (const total of await page
      .locator(".movement-total")
      .filter({ has: page.locator(".amount-decimal") })
      .all()) {
      await expect(total.locator(".amount-decimal")).toHaveCount(2);
      expect(
        await total.evaluate(
          (el) =>
            parseFloat(
              getComputedStyle(el.querySelector(".amount-decimal")!).fontSize,
            ) < parseFloat(getComputedStyle(el).fontSize),
        ),
      ).toBe(true);
      await expect(total.locator(".amount-decimal").first()).toHaveText(",");
    }
    const plot = page.locator(".overview-plot-scroll");
    await expect(page.locator(".daily-flow-bar")).toHaveCount(56);
    expect(
      await plot.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page
        .locator(".overview-svg")
        .evaluate((el) => !/NaN|Infinity/.test(el.outerHTML)),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/dense-fit-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Nascondi importi", exact: true })
      .click();
    await expect(page.locator(".amount-decimal")).toHaveCount(0);
  });

for (const width of [320, 1440])
  test(`cashflow and end-of-period account balance are separate ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const cloud = await start(page);
    const s = structuredClone(cloud.document!);
    s.assets[0].details.openingAmount = "1000";
    s.assets[0].details.openingDate = "2026-01-31";
    s.movements.push({
      id: "transfer-single",
      assetId: s.assets[0].id,
      date: "2026-02-15",
      amount: "-20",
      currency: "EUR",
      description: "Passaggio tra conti",
      category: "Trasferimenti",
      movementKind: "transfer",
    });
    cloud.remote = s;
    await page.reload();
    const closing = page.locator(".closing-balance-metric");
    await expect(page.locator(".cashflow-metric")).toContainText(
      "Flusso di cassa",
    );
    await expect(page.locator(".cashflow-metric")).toContainText("+90,00");
    await expect(closing).toContainText("+1070,00");
    await expect(closing).toContainText("2026-02-28");
    await page
      .locator(".category-chart-list")
      .getByRole("button", { name: /Alimentari/ })
      .click();
    await expect(closing).toContainText("+1070,00");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const sizes = await page
      .locator(".movement-metrics")
      .evaluate((el) => ({
        secondary: parseFloat(
          getComputedStyle(el.querySelector(".flow-secondary .movement-total")!)
            .fontSize,
        ),
        primary: parseFloat(
          getComputedStyle(
            el.querySelector(".cashflow-metric .movement-total")!,
          ).fontSize,
        ),
      }));
    expect(sizes.secondary).toBeLessThan(sizes.primary);
    await page.screenshot({
      path: `test-results/four-metrics-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Nascondi importi", exact: true })
      .click();
    await expect(closing.locator(".movement-total")).toHaveText("••••••");
    expect(cloud.writes).toBe(0);
  });
