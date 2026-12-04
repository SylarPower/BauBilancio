import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
for (const width of [320, 1440])
  test(`premium descriptive insights replace overview ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.clock.install({ time: new Date("2026-03-15T12:00:00Z") });
    await page.goto("/");
    const cloud = await mockCloud(page),
      s = emptyBilancio();
    s.assets = [newAccount("Test", "", "EUR", "", "")];
    s.movements = [
      ...["-10", "-10", "-20", "-20", "-200"].map((amount, i) => ({
        id: `e${i}`,
        amount,
        date: "2026-02-03",
        movementKind: "expense" as const,
        category: "Alimentari",
        description: `Spesa sintetica ${i}`,
      })),
      {
        id: "salary",
        amount: "1000",
        date: "2026-01-02",
        movementKind: "income" as const,
        category: "Stipendi e pensioni",
        description: "Stipendio sintetico",
      },
    ].map((m) => ({ ...m, assetId: s.assets[0].id, currency: "EUR" }));
    cloud.remote = s;
    await page.getByRole("button", { name: "Accedi o crea account" }).click();
    await signIn(page);
    await expect(page.locator(".cash-insights")).toHaveCount(0);
    await expect(page.locator(".movement-summary")).toBeVisible();
    const nav = page.getByRole("navigation");
    await expect(nav.getByRole("button")).toHaveCount(4);
    await nav.getByRole("button", { name: "Insights", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Insights", level: 1, exact: true }),
    ).toBeVisible();
    await expect(page.locator(".movement-summary")).toHaveCount(0);
    await expect(page.locator(".movement-insights")).toHaveCount(0);
    const panel = page.getByRole("region", { name: "Insights", exact: true });
    await expect(panel).toBeVisible();
    await expect(
      page.getByText("IL QUADRO GENERALE", { exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".overview-chart")).toHaveCount(0);
    await expect(panel).toContainText("Spesa");
    await expect(panel).toContainText("-260,00");
    await expect(panel).toContainText("Spesa sintetica 4");
    await expect(panel).toContainText("gennaio 2026");
    await expect(
      page.getByRole("button", { name: "Nuovo movimento", exact: true }),
    ).toHaveCount(0);
    await page.locator(".balance-controls > summary").click();
    await expect(
      page.getByRole("combobox", { name: "Periodo", exact: true }),
    ).toHaveValue("year");
    await expect(page.locator(".period-panel")).toContainText(
      "01/01/26 — 15/03/26",
    );
    await page
      .getByRole("combobox", { name: "Periodo", exact: true })
      .selectOption("custom");
    await page.getByLabel("Inizio periodo", { exact: true }).fill("2026-01-01");
    await page.getByLabel("Fine periodo", { exact: true }).fill("2026-02-28");
    await expect(panel).toContainText("gennaio 2026");
    await expect(panel).toContainText("febbraio 2026");
    const top = panel.locator("details").filter({
      has: page
        .locator("summary")
        .filter({ hasText: "Dettaglio categoria con più spesa" }),
    });
    await expect(top).not.toHaveAttribute("open", "");
    await top.locator("summary").click();
    await expect(top.locator(".insight-detail-rows > li")).toHaveCount(5);
    await expect(top).toContainText("Spesa sintetica 4");
    const best = panel.locator("details").filter({
      has: page
        .locator("summary")
        .filter({ hasText: "Dettaglio mese migliore" }),
    });
    await best.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(best).toHaveAttribute("open", "");
    await expect(best).toContainText("Stipendio sintetico");
    await expect(best).toContainText("+1000,00");
    await expect(best).toContainText("Nessuna uscita registrata");
    const worst = panel.locator("details").filter({
      has: page
        .locator("summary")
        .filter({ hasText: "Dettaglio mese peggiore" }),
    });
    await worst.locator("summary").click();
    await expect(worst).toContainText("febbraio 2026");
    await expect(worst).toContainText("-260,00");
    await expect(worst.locator(".insight-detail-rows > li")).toHaveCount(5);
    const formula = panel.locator("details").filter({
      has: page
        .locator("summary")
        .filter({ hasText: "Come si calcola la quota residua" }),
    });
    await formula.locator("summary").click();
    await expect(formula).toContainText("+740,00");
    await expect(formula.locator(".insight-detail-rows > li")).toHaveCount(6);
    const anomaly = panel.locator("details").filter({
      has: page
        .locator("summary")
        .filter({ hasText: "Dettaglio segnalazione del" }),
    });
    await anomaly.locator("summary").click();
    await expect(anomaly).toContainText("+60,00");
    await expect(anomaly).toContainText("10 volte la mediana");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/cash-insights-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Nascondi importi", exact: true })
      .click();
    await expect(panel).not.toContainText("Spesa sintetica 4");
    await expect(panel).not.toContainText("260,00");
    await expect(panel).toContainText("Descrizione nascosta");
    await expect(best).not.toContainText("Stipendio sintetico");
    await expect(anomaly).toContainText("Rapporto nascosto per privacy");
    await top.locator("summary").click();
    await expect(top).not.toHaveAttribute("open", "");
    await nav.getByRole("button", { name: "Dashboard", exact: true }).click();
    await expect(panel).toHaveCount(0);
    await expect(page.locator(".movement-summary")).toBeVisible();
    await expect(page.locator(".movement-insights")).toBeVisible();
    expect(cloud.writes).toBe(0);
  });
