import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
async function start(page: any) {
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  s.assets = [newAccount("Test", "", "EUR", "", "")];
  s.movements = [
    {
      id: "x",
      assetId: s.assets[0].id,
      date: "2025-01-01",
      amount: "-10",
      currency: "EUR",
      description: "Cinema sintetico",
      category: "Svago storico",
      movementKind: "expense",
      importId: "synthetic",
    },
  ];
  s.rules = [
    {
      id: "r",
      contains: "cinema",
      category: "Svago storico",
      kind: "expense",
    },
  ];
  s.customCategories = ["Svago storico"];
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Conti e categorie", exact: true })
    .click();
  return cloud;
}
test("category consolidation requires preview then confirmation, old labels not changed on open", async ({
  page,
}) => {
  const cloud = await start(page);
  await page
    .getByText("Riordina categorie duplicate o storiche", { exact: true })
    .click();
  await page.getByLabel("Categoria da accorpare").selectOption("Svago storico");
  await page
    .getByLabel("Categoria di destinazione")
    .selectOption("Tempo libero");
  const before = cloud.writes;
  await page.getByRole("button", { name: "Anteprima accorpamento" }).click();
  expect(cloud.writes).toBe(before);
  await expect(
    page.getByRole("region", { name: "Anteprima accorpamento" }),
  ).toContainText("1 movimenti e 1 regole");
  await page.getByRole("button", { name: "Conferma accorpamento" }).click();
  await expect(
    page.getByRole("region", { name: "Anteprima accorpamento" }),
  ).toHaveCount(0);
  expect(cloud.document?.movements[0]).toMatchObject({
    category: "Tempo libero",
    amount: "-10",
    manualEdited: true,
  });
  expect(cloud.document?.rules?.[0].category).toBe("Tempo libero");
  await expect(
    page
      .getByLabel("Categoria da accorpare")
      .locator("option", { hasText: "Svago storico" }),
  ).toHaveCount(0);
  await page.getByText("Quale categoria scegliere?", { exact: true }).click();
  await expect(page.locator(".category-help")).toContainText(
    "intera rata del mutuo",
  );
});
test("positive expense and negative income clearly explained without changing signed cash amounts", async ({
  page,
}) => {
  const cloud = await start(page);
  await page
    .getByRole("button", { name: "Nuovo movimento", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await page.getByLabel("Importo con segno").fill("25");
  await expect(
    dialog.getByRole("combobox", { name: "Tipo", exact: true }),
  ).toHaveValue("income");
  await dialog
    .getByRole("combobox", { name: "Tipo", exact: true })
    .selectOption("expense");
  await expect(dialog.getByRole("status")).toContainText("Rimborso di uscita");
  await page
    .getByLabel("Descrizione", { exact: true })
    .fill("Rimborso sintetico");
  await dialog.getByRole("button", { name: "Salva", exact: true }).click();
  expect(
    cloud.document?.movements.find(
      (m) => m.description === "Rimborso sintetico",
    ),
  ).toMatchObject({ amount: "25", movementKind: "expense" });
  await page
    .getByRole("button", { name: "Nuovo movimento", exact: true })
    .click();
  await page.getByLabel("Importo con segno").fill("-10");
  await dialog
    .getByRole("combobox", { name: "Tipo", exact: true })
    .selectOption("income");
  await expect(dialog.getByRole("status")).toContainText("Storno di entrata");
  await page
    .getByLabel("Descrizione", { exact: true })
    .fill("Storno sintetico");
  await dialog.getByRole("button", { name: "Salva", exact: true }).click();
  expect(
    cloud.document?.movements.find((m) => m.description === "Storno sintetico"),
  ).toMatchObject({ amount: "-10", movementKind: "income" });
});

test("approved legacy catalogue upgrade keeps cash and raw labels, no write on login; persists on explicit save", async ({
  page,
}) => {
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  delete s.categoryCatalogVersion;
  s.assets = [newAccount("Test", "", "EUR", "100", "2026-01-01")];
  s.customCategories = [
    "Trasporti",
    "Trasporti, noleggi, taxi e parcheggi",
    "Shopping",
  ];
  s.movements = [
    {
      id: "x",
      assetId: s.assets[0].id,
      date: "2026-01-02",
      amount: "-12",
      currency: "EUR",
      description: "Sintetico",
      category: "Trasporti, noleggi, taxi e parcheggi",
      movementKind: "expense",
      bank: {
        provider: "fideuram",
        category: "Trasporti, noleggi, taxi e parcheggi",
        operation: "Sintetico",
        details: "",
        status: "CONTABILIZZATO",
        account: "Test",
      },
    },
  ];
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  expect(cloud.writes).toBe(0);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  const category = page.getByLabel("Categoria del movimento");
  await expect(category).toHaveValue("Trasporti");
  const labels = await category.locator("option").allTextContents();
  expect(labels).toHaveLength(19);
  expect(labels).not.toContain("Mobilità");
  expect(labels).toContain("Shopping");
  await category.selectOption("Alimentari");
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  expect(cloud.document?.categoryCatalogVersion).toBe(3);
  expect(cloud.document?.customCategories).toEqual([]);
  expect(cloud.document?.movements[0]).toMatchObject({
    amount: "-12",
    bank: { category: "Trasporti, noleggi, taxi e parcheggi" },
  });
  expect(cloud.document?.assets).toEqual(s.assets);
});

for (const width of [320, 1440])
  test(`category search, usage counts and safe removal ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const cloud = await start(page);
    await page.getByLabel("Cerca categoria").fill("Svago storico");
    const item = page.locator(".category-manager-list li");
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("1 movimenti");
    await expect(item).toContainText("1 regole");
    await page.screenshot({
      path: `test-results/category-manager-${width}.png`,
      fullPage: true,
    });
    await expect(
      item.getByRole("button", { name: "Rimuovi categoria", exact: true }),
    ).toBeDisabled();
    await page.getByLabel("Cerca categoria").fill("Nessun risultato sintetico");
    await expect(item).toHaveCount(0);
    await page.getByLabel("Cerca categoria").fill("");
    await page
      .getByRole("textbox", { name: "Nuova categoria", exact: true })
      .fill("Categoria temporanea");
    const form = page
      .getByRole("textbox", { name: "Nuova categoria", exact: true })
      .locator("xpath=ancestor::form");
    await form.getByRole("button", { name: "Salva", exact: true }).click();
    await page.getByLabel("Cerca categoria").fill("Categoria temporanea");
    await expect(item).toHaveCount(1);
    await item
      .getByRole("button", { name: "Rimuovi categoria", exact: true })
      .click();
    const writes = cloud.writes;
    await page
      .getByRole("button", {
        name: "Conferma rimozione categoria",
        exact: true,
      })
      .click();
    await expect(item).toHaveCount(0);
    expect(cloud.writes).toBe(writes + 1);
    expect(cloud.document!.movements[0].amount).toBe("-10");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

test("rules can be searched edited without duplicates and removed only after confirmation", async ({
  page,
}) => {
  const cloud = await start(page);
  await page.getByLabel("Cerca regola").fill("cinema");
  const row = page.locator(".bb-rule");
  await expect(row).toHaveCount(1);
  await row
    .getByRole("button", { name: "Modifica regola", exact: true })
    .click();
  await expect(
    page.getByLabel("Descrizione contiene", { exact: true }),
  ).toHaveValue("cinema");
  await page.getByLabel("Categoria della regola").selectOption("Tempo libero");
  await page
    .getByLabel("Descrizione contiene")
    .locator("xpath=ancestor::form")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await expect(row).toContainText("Tempo libero");
  await row.screenshot({ path: "test-results/rule-manager.png" });
  expect(cloud.document!.rules).toHaveLength(1);
  expect(cloud.document!.rules![0].id).toBe("r");
  expect(cloud.document!.movements[0].category).toBe("Svago storico");
  await page.getByLabel("Descrizione contiene").fill("CINEMA");
  await page.getByLabel("Categoria della regola").selectOption("Tempo libero");
  await page.getByLabel("Tipo della regola").selectOption("expense");
  await page
    .getByLabel("Descrizione contiene")
    .locator("xpath=ancestor::form")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Esiste già una regola");
  const writes = cloud.writes;
  await row
    .getByRole("button", { name: "Rimuovi regola", exact: true })
    .click();
  expect(cloud.writes).toBe(writes);
  await row
    .getByRole("button", { name: "Annulla rimozione", exact: true })
    .click();
  expect(cloud.document!.rules).toHaveLength(1);
  await row
    .getByRole("button", { name: "Rimuovi regola", exact: true })
    .click();
  await row
    .getByRole("button", { name: "Conferma rimozione regola", exact: true })
    .click();
  await expect(row).toHaveCount(0);
  expect(cloud.document!.rules).toHaveLength(0);
  expect(cloud.document!.movements).toHaveLength(1);
});
