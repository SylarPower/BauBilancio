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
    const panel = page.getByRole("region", { name: "Insights", exact: true });
    await expect(panel).toBeVisible();
    await expect(
      page.getByText("IL QUADRO GENERALE", { exact: true }),
    ).toHaveCount(0);
    await expect(page.locator(".overview-chart")).toHaveCount(0);
    await expect(panel).toContainText("Spesa");
    await expect(panel).toContainText("-260,00");
    await expect(panel).toContainText("Spesa sintetica 4");
    await expect(panel).toContainText("Servono almeno due mesi completi");
    await page.locator(".balance-controls > summary").click();
    await page
      .getByRole("combobox", { name: "Periodo", exact: true })
      .selectOption("custom");
    await page.getByLabel("Inizio periodo", { exact: true }).fill("2026-01-01");
    await page.getByLabel("Fine periodo", { exact: true }).fill("2026-02-28");
    await expect(panel).toContainText("gennaio 2026");
    await expect(panel).toContainText("febbraio 2026");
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
    expect(cloud.writes).toBe(0);
  });
