import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
async function setup(page: any) {
  await page.clock.install({ time: new Date("2026-03-15T12:00:00Z") });
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  s.assets = [newAccount("Test", "", "EUR", "1000", "2025-01-01")];
  s.movements = [
    {
      id: "a",
      amount: "-40",
      description: "Supermercato sintetico",
      category: "Alimentari",
      movementKind: "expense" as const,
    },
    {
      id: "b",
      amount: "10",
      description: "Rimborso spesa sintetico",
      category: "Alimentari",
      movementKind: "expense" as const,
    },
    {
      id: "c",
      amount: "-25",
      description: "Attività sportiva sintetica",
      category: "Tempo libero",
      movementKind: "expense" as const,
    },
    {
      id: "d",
      amount: "1000",
      description: "Retribuzione sintetica",
      category: "Stipendi e pensioni",
      movementKind: "income" as const,
    },
    {
      id: "e",
      amount: "-100",
      description: "Storno retribuzione sintetico",
      category: "Stipendi e pensioni",
      movementKind: "income" as const,
    },
    {
      id: "f",
      amount: "200",
      description: "Trasferimento sintetico",
      category: "Trasferimenti",
      movementKind: "transfer" as const,
    },
  ].map((m) => ({
    ...m,
    assetId: s.assets[0].id,
    date: "2026-02-05",
    currency: "EUR",
  }));
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  return cloud;
}
for (const width of [320, 1440])
  test(`bars, inline movements, income and calendar months ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    const cloud = await setup(page),
      panel = page.locator(".movement-insights");
    await expect(
      panel.getByRole("button", { name: "Barre", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(panel.locator(".movement-ring")).toHaveCount(0);
    await expect(panel.locator(".category-track")).toHaveCount(2);
    await panel.getByRole("button", { name: /Spesa/ }).click();
    const details = panel.getByRole("list", {
      name: "Movimenti Spesa",
      exact: true,
    });
    await expect(details.locator("li")).toHaveCount(2);
    await expect(details).toContainText("Supermercato sintetico");
    await expect(details).toContainText("+10,00");
    await expect(
      panel.getByRole("button", { name: /Sport e tempo libero/ }),
    ).toBeVisible();
    await page.screenshot({
      path: `test-results/category-expanded-${width}.png`,
      fullPage: true,
    });
    await panel.getByRole("button", { name: "Entrate", exact: true }).click();
    await expect(details).toHaveCount(0);
    await expect(panel.getByRole("button", { name: /Stipendi/ })).toContainText(
      "+900,00",
    );
    await expect(panel).not.toContainText("Trasferimento sintetico");
    await panel.getByRole("button", { name: /Stipendi/ }).click();
    await expect(
      panel
        .getByRole("list", { name: "Movimenti Stipendi", exact: true })
        .locator("li"),
    ).toHaveCount(2);
    await panel.getByRole("button", { name: "Anello", exact: true }).click();
    await expect(panel.locator(".movement-ring")).toContainText(
      "ENTRATE NETTE",
    );
    await expect(panel.locator(".movement-ring")).toContainText("+900,00");
    await page
      .getByRole("button", { name: "Nascondi importi", exact: true })
      .click();
    await expect(panel.locator(".category-movement-details")).toContainText(
      "Descrizione nascosta",
    );
    await expect(panel.locator(".category-movement-details")).not.toContainText(
      "Retribuzione sintetica",
    );
    await page.locator(".balance-controls > summary").click();
    await page.getByLabel("Mese", { exact: true }).fill("2024-02");
    await expect(page.locator(".movement-summary")).toContainText(
      "01/02/24 — 29/02/24",
    );
    await expect(page.locator(".movement-summary")).toContainText(
      "01/01/24 — 31/01/24",
    );
    await page.getByLabel("Mese", { exact: true }).fill("2026-01");
    await page
      .getByRole("button", { name: "Mese precedente nel calendario" })
      .click();
    await expect(page.getByLabel("Mese", { exact: true })).toHaveValue(
      "2025-12",
    );
    await page
      .getByRole("button", { name: "Mese successivo nel calendario" })
      .click();
    await expect(page.getByLabel("Mese", { exact: true })).toHaveValue(
      "2026-01",
    );
    expect(cloud.writes).toBe(0);
  });
test("compact selection, no redundant draft notice, unknown category cannot be assigned and rule grid gaps", async ({
  page,
}) => {
  await setup(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  const row = page.locator(".movement-row").first();
  await expect(row.locator(".movement-select")).not.toContainText("Seleziona");
  await expect(
    row
      .getByLabel("Categoria del movimento")
      .locator('option[value="Da categorizzare"]'),
  ).toBeDisabled();
  await row.getByRole("checkbox").check();
  await expect(
    page
      .getByLabel("Categoria per selezionati")
      .locator('option[value="Da categorizzare"]'),
  ).toBeDisabled();
  await row.getByLabel("Categoria del movimento").selectOption("Shopping");
  await expect(page.locator(".draft-save-bar")).toBeVisible();
  await expect(page.locator(".feedback-toast")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Annulla bozza", exact: true })
    .click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Conti e categorie", exact: true })
    .click();
  const grid = page.locator(".bb-form-grid");
  await expect(grid).toHaveCSS("row-gap", "20px");
  await expect(grid).toHaveCSS("column-gap", "16px");
  await expect(
    page
      .getByLabel("Categoria della regola")
      .locator('option[value="Da categorizzare"]'),
  ).toBeDisabled();
});
