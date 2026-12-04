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

for (const width of [320, 1440])
  test(`daily grouping expands expense and income with privacy ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const cloud = await setup(page),
      panel = page.locator(".movement-insights");
    await expect(
      panel.getByRole("button", { name: "Per categoria", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await panel.getByRole("button", { name: /Spesa/ }).click();
    await panel.getByRole("button", { name: "Per data", exact: true }).click();
    await expect(page.locator(".active-category")).toHaveCount(0);
    const day = panel.locator(".category-chart-list > li > button");
    await expect(day).toHaveCount(1);
    await expect(day).toContainText("05/02/26");
    await expect(day).toContainText("-55,00");
    await day.click();
    let details = panel.getByRole("list", {
      name: "Movimenti 05/02/26",
      exact: true,
    });
    await expect(details.locator("li")).toHaveCount(3);
    await expect(details).toContainText("Sport e tempo libero");
    await expect(details).toContainText("+10,00");
    await day.click();
    await expect(details).toHaveCount(0);
    await day.focus();
    await page.keyboard.press("Enter");
    await expect(details).toBeVisible();
    await panel.getByRole("button", { name: "Anello", exact: true }).click();
    await expect(panel.locator(".movement-ring")).toContainText("-55,00");
    await panel.getByRole("button", { name: "Entrate", exact: true }).click();
    await expect(details).toHaveCount(0);
    await expect(day).toContainText("+900,00");
    await day.click();
    await expect(details.locator("li")).toHaveCount(2);
    await expect(details).toContainText("-100,00");
    await expect(details).not.toContainText("Trasferimento sintetico");
    await page.screenshot({
      path: `test-results/daily-expanded-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Nascondi importi", exact: true })
      .click();
    await expect(details).toContainText("Descrizione nascosta");
    await expect(details).not.toContainText("Retribuzione sintetica");
    await expect(details).not.toContainText("900,00");
    await panel
      .getByRole("button", { name: "Per categoria", exact: true })
      .click();
    await expect(details).toHaveCount(0);
    await expect(panel.getByRole("button", { name: /Stipendi/ })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(cloud.writes).toBe(0);
  });

test("daily groups are newest first and honor the selected month", async ({
  page,
}) => {
  const cloud = await setup(page),
    s = structuredClone(cloud.document!);
  s.movements.push({
    ...s.movements[0],
    id: "later",
    date: "2026-02-20",
    amount: "-15",
    description: "Spesa successiva",
  });
  s.movements.push({
    ...s.movements[0],
    id: "outside",
    date: "2026-01-20",
    amount: "-999",
    description: "Fuori periodo",
  });
  cloud.remote = s;
  await page.reload();
  const panel = page.locator(".movement-insights");
  await panel.getByRole("button", { name: "Per data", exact: true }).click();
  const days = panel.locator(".category-chart-list > li > button");
  await expect(days).toHaveCount(2);
  await expect(days.first()).toContainText("20/02/26");
  await expect(days.last()).toContainText("05/02/26");
  await days.first().click();
  await expect(
    panel
      .getByRole("list", { name: "Movimenti 20/02/26", exact: true })
      .locator("li"),
  ).toHaveCount(1);
  await expect(panel).not.toContainText("Fuori periodo");
  await panel
    .getByRole("combobox", { name: "Ordina giorni", exact: true })
    .selectOption("date-asc");
  await expect(days.first()).toContainText("05/02/26");
  await panel
    .getByRole("combobox", { name: "Ordina giorni", exact: true })
    .selectOption("amount-desc");
  await expect(days.first()).toContainText("-55,00");
  await panel
    .getByRole("combobox", { name: "Ordina giorni", exact: true })
    .selectOption("amount-asc");
  await expect(days.first()).toContainText("-15,00");
  await expect(
    panel.getByRole("list", { name: "Movimenti 20/02/26", exact: true }),
  ).toBeVisible();
  await expect(panel).toContainText("Per valore assoluto");
  expect(cloud.writes).toBe(0);
});
