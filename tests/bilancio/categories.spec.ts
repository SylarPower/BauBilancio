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
  await expect(
    page.getByRole("button", { name: "Nuovo movimento", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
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
  expect(labels).toHaveLength(17);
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
  await expect(row).toContainText("Sport e tempo libero");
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

for (const width of [320, 1440])
  test(`edit default category name and description without losing identity ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const cloud = await start(page);
    await page.getByLabel("Cerca categoria").fill("prodotti quotidiani");
    let item = page.locator(".category-manager-list li");
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("Spesa");
    await item
      .getByRole("button", { name: "Modifica categoria", exact: true })
      .click();
    await page
      .getByLabel("Nome categoria", { exact: true })
      .fill("Spesa di casa");
    await page
      .getByRole("textbox", { name: "Descrizione categoria", exact: true })
      .fill("Cibo e prodotti quotidiani");
    await page
      .getByRole("button", { name: "Salva categoria", exact: true })
      .click();
    await expect(
      page.getByRole("form", { name: "Modifica categoria", exact: true }),
    ).toHaveCount(0);
    await expect(item).toContainText("Spesa di casa");
    expect(cloud.document!.categoryPresentation!.Alimentari).toEqual({
      name: "Spesa di casa",
      description: "Cibo e prodotti quotidiani",
    });
    expect(cloud.document!.movements[0]).toMatchObject({
      amount: "-10",
      category: "Svago storico",
    });
    await page.reload();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Movimenti", exact: true })
      .click();
    const options = page
      .locator(".movement-row")
      .first()
      .getByLabel("Categoria del movimento");
    await expect(options.locator('option[value="Alimentari"]')).toHaveText(
      "Spesa di casa",
    );
    await expect(options.locator('option[value="Istruzione"]')).toHaveCount(0);
    await expect(options.locator('option[value="Altre entrate"]')).toHaveCount(
      0,
    );
    await options.selectOption("Alimentari");
    await page
      .getByRole("button", { name: "Salva modifiche", exact: true })
      .click();
    await expect(page.locator(".draft-save-bar")).toHaveCount(0);
    expect(cloud.document!.movements[0]).toMatchObject({
      amount: "-10",
      category: "Alimentari",
    });
    await page.screenshot({
      path: `test-results/edited-category-${width}.png`,
      fullPage: true,
    });
  });

test("refund sign remains an indication without blocking alert; opposite categories are excluded", async ({
  page,
}) => {
  const cloud = await start(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  const row = page.locator(".movement-row").first();
  let dialogs = 0;
  page.on("dialog", async (dialog) => {
    dialogs++;
    await dialog.dismiss();
  });
  await row
    .getByRole("combobox", { name: "Tipo", exact: true })
    .selectOption("income");
  await expect(
    row.getByRole("combobox", { name: "Tipo", exact: true }),
  ).toHaveValue("income");
  expect(dialogs).toBe(0);
  await expect(
    row
      .getByLabel("Categoria del movimento")
      .locator('option[value="Altre uscite"]'),
  ).toHaveCount(0);
  await row
    .getByRole("combobox", { name: "Tipo", exact: true })
    .selectOption("expense");
  expect(dialogs).toBe(0);
  await expect(
    row
      .getByLabel("Categoria del movimento")
      .locator('option[value="Altre entrate"]'),
  ).toHaveCount(0);
  expect(cloud.writes).toBe(0);
});

test("short date fields display and save ISO dates, invalid dates cannot be submitted", async ({
  page,
}) => {
  const cloud = await start(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  await page
    .locator(".movement-row")
    .first()
    .getByRole("button", { name: "Modifica movimento", exact: true })
    .click();
  const date = page.getByLabel("Data", { exact: true });
  await expect(date).toHaveValue("01/01/25");
  await date.fill("30/02/25");
  const writes = cloud.writes;
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  expect(cloud.writes).toBe(writes);
  await expect(page.getByRole("dialog")).toBeVisible();
  await date.fill("28/02/25");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(cloud.document!.movements[0].date).toBe("2025-02-28");
  await expect(page.locator(".movement-row").first()).toContainText("28/02/25");
});

for (const width of [320, 1440])
  test(`category editor spacing and automatic suggestions default ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    const cloud = await start(page);

    const fields = page.locator(".editor-fields").filter({
      has: page.getByRole("textbox", {
        name: "Nuova categoria",
        exact: true,
      }),
    });
    const label = await fields.locator(":scope > label").boundingBox(),
      button = await fields
        .getByRole("button", { name: "Salva", exact: true })
        .boundingBox();
    expect(button!.y - (label!.y + label!.height)).toBeGreaterThanOrEqual(19);
    expect(button!.x + button!.width).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: `test-results/category-editor-spacing-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Movimenti", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Nuovo movimento", exact: true })
      .click();
    const automatic = page.getByRole("checkbox", {
      name: "Suggerisci tipo e categoria dalle regole e dalle mie correzioni",
      exact: true,
    });
    await expect(automatic).toBeChecked();
    await automatic.uncheck();
    await expect(automatic).not.toBeChecked();
    await automatic.check();
    await page
      .getByLabel("Descrizione", { exact: true })
      .fill("Cinema nuovo sintetico");
    await page.getByLabel("Importo con segno", { exact: true }).fill("-15");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Salva", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(
      cloud.document!.movements.find(
        (m) => m.description === "Cinema nuovo sintetico",
      ),
    ).toMatchObject({ category: "Svago storico", movementKind: "expense" });
  });

test("default automatic suggestions preserve explicitly chosen category", async ({
  page,
}) => {
  const cloud = await start(page);
  await expect(
    page.getByRole("button", { name: "Nuovo movimento", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Nuovo movimento", exact: true })
    .click();
  await page.getByLabel("Importo con segno").fill("-15");
  await page
    .getByLabel("Descrizione", { exact: true })
    .fill("Cinema manuale sintetico");
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("combobox", { name: "Categoria", exact: true })
    .selectOption("Shopping");
  await expect(dialog.getByRole("checkbox")).toBeChecked();
  await dialog.getByRole("button", { name: "Salva", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(
    cloud.document!.movements.find(
      (m) => m.description === "Cinema manuale sintetico",
    ),
  ).toMatchObject({
    category: "Shopping",
    movementKind: "expense",
    categoryOrigin: "manual",
  });
});
