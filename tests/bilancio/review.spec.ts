import { test, expect } from "@playwright/test";
import { emptyBilancio, newAccount } from "../../src/bilancio";
import { mockCloud, signIn } from "./cloud-helpers";
for (const width of [320, 650, 960, 1440])
  test(`chart numbers, comparison and nested spacing ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    await page.goto("/");
    const cloud = await mockCloud(page),
      s = emptyBilancio();
    const a = newAccount(
      "Conto sintetico con nome particolarmente lungo per verificare il ritorno a capo",
      "",
      "EUR",
      "10000",
      "2025-01-01",
    );
    s.assets = [a];
    s.customCategories = [
      "Categoria sintetica molto lunga per controllare la disposizione delle etichette",
    ];
    s.movements = [
      ["2025-02-15", "200", "income", "Stipendio"],
      ["2025-03-15", "300", "income", "Stipendio"],
      ["2025-02-15", "-50", "expense", "Casa"],
      ["2025-03-15", "-90", "expense", "Casa"],
      ["2025-03-16", "20", "expense", "Casa"],
      ["2025-03-17", "-1000", "transfer", "Trasferimenti"],
      ["2025-03-18", "-900", "transfer", "Trasferimenti"],
    ].map(([date, amount, movementKind, category], i) => ({
      id: String(i),
      assetId: a.id,
      date,
      amount,
      movementKind: movementKind as
        "income" | "expense" | "transfer" | "review",
      category,
      currency: "EUR",
      description: "Descrizione sintetica " + "lunga ".repeat(25),
    }));
    cloud.remote = s;
    await page.getByRole("button", { name: "Accedi o crea account" }).click();
    await signIn(page);
    if (await page.locator(".balance-controls").count())
      await page.locator(".balance-controls > summary").click();
    await page.locator(".movement-filter-panel > summary").click();
    await page
      .getByRole("combobox", { name: "Periodo", exact: true })
      .selectOption("custom");
    await page.getByLabel("Inizio periodo", { exact: true }).fill("2025-03-01");
    await page.getByLabel("Fine periodo", { exact: true }).fill("2025-03-31");
    await page
      .getByRole("combobox", { name: "Confronta con", exact: true })
      .selectOption("custom");
    await page.getByLabel("Inizio confronto").fill("2025-02-01");
    await page.getByLabel("Fine confronto").fill("2025-02-28");
    const comparison = page.locator(".movement-summary");
    await expect(
      page.getByRole("heading", { name: "Rispetto al periodo precedente" }),
    ).toHaveCount(0);
    await expect(
      page.getByText("Come leggere il grafico", { exact: true }),
    ).toHaveCount(0);
    await expect(comparison).toContainText("+300,00");
    await expect(comparison).toContainText("-70,00");
    await expect(comparison).toContainText("+230,00");
    await expect(comparison.getByLabel("Variazione entrate")).toHaveText(
      "+50%",
    );
    await expect(comparison.getByLabel("Variazione uscite")).toHaveText("+40%");
    await expect(page.getByLabel("Raggruppa per")).toHaveValue("day");
    await page.getByLabel("Raggruppa per").selectOption("month");
    await page
      .locator("summary")
      .filter({ hasText: "Valori mensili accessibili" })
      .click();
    const table = page.locator(".movement-table-scroll");
    await expect(table).toContainText("-70,00");
    await expect(table).toContainText("230,00");
    await expect(page.locator(".overview-svg polyline")).toHaveCount(2);
    expect(
      await page.locator(".overview-svg polyline").evaluateAll((nodes) =>
        nodes.every((el) => {
          const points = el.getAttribute("points") || "";
          return points.length > 0 && !/NaN|Infinity/.test(points);
        }),
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Anello", exact: true }).click();
    const sum = await page
      .locator(".movement-ring circle[pathLength]")
      .evaluateAll((nodes) =>
        nodes.reduce(
          (n, el) =>
            n + Number(el.getAttribute("stroke-dasharray")!.split(" ")[0]),
          0,
        ),
      );
    expect(sum).toBeCloseTo(100);
    expect(
      await comparison
        .locator(".movement-metrics>p")
        .evaluateAll((nodes) =>
          nodes.every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
    ).toBe(true);
    await page.getByLabel("Fine periodo", { exact: true }).fill("2025-03-15");
    await page.getByLabel("Fine confronto").fill("2025-02-15");
    await expect(comparison).toContainText("2025-02-15");
    for (const name of ["Movimenti", "Conti e categorie", "Dashboard"]) {
      await page
        .getByRole("navigation")
        .getByRole("button", { name, exact: true })
        .click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    const aligned = await page.locator(".bb-header-inner").evaluate((el) => {
      const a = el.querySelector(".bb-brand")!.getBoundingClientRect(),
        b = el.querySelector(".bb-header-actions")!.getBoundingClientRect();
      return a.top < b.bottom && a.bottom > b.top;
    });
    expect(aligned).toBe(true);
    await page.locator(".balance-controls > summary").click();
    await page.locator(".movement-filter-panel > summary").click();
    expect(
      await page
        .getByRole("combobox", { name: "Periodo", exact: true })
        .evaluate((el) => el.getBoundingClientRect().width),
    ).toBeGreaterThan(140);
    await page.evaluate(() => window.scrollTo(0, 0));
    if (width === 320 || width === 1440)
      await page.screenshot({
        path: `test-results/review-${width}.png`,
        fullPage: true,
      });
  });
test("offline PWA retains login shell without demo or financial/token cache", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        ),
      );
  });
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Prova con dati di esempio" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await expect(
    page.getByRole("heading", { name: "Accedi al tuo bilancio" }),
  ).toBeVisible();
  const urls = await page.evaluate(async () =>
    (
      await Promise.all(
        (await caches.keys()).map(async (k) =>
          (await (await caches.open(k)).keys()).map((r) => r.url),
        ),
      )
    ).flat(),
  );
  expect(urls.length).toBeGreaterThan(0);
  expect(
    urls.every((url) => new URL(url).origin === new URL(page.url()).origin),
  ).toBe(true);
  expect(
    urls.some((url) => url.includes("googleapis") || url.includes("vaults")),
  ).toBe(false);
});
