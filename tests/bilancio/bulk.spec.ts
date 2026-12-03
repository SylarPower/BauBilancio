import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import {
  emptyBilancio,
  newAccount,
  internalTransfer,
} from "../../src/bilancio";
async function setup(page: any) {
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  s.assets = [
    newAccount("Conto", "", "EUR", "", ""),
    newAccount("Altro", "", "EUR", "", ""),
  ];
  s.movements = [
    ["a", "-100"],
    ["b", "-20"],
    ["c", "20"],
  ].map(([id, amount]) => ({
    id,
    amount,
    assetId: s.assets[0].id,
    currency: "EUR",
    date: "2025-01-02",
    description: "Test " + id,
    movementKind: "review",
    category: "Da categorizzare",
    importId: "synthetic",
  }));
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  return cloud;
}
test("signed inclusive amount range, invalid range and reset", async ({
  page,
}) => {
  await setup(page);
  await page.locator(".movement-filter-panel summary").click();
  await page.getByLabel("Importo minimo", { exact: true }).fill("-100,00");
  await page.getByLabel("Importo massimo", { exact: true }).fill("-20");
  await expect(page.locator(".movement-row")).toHaveCount(2);
  await page.getByLabel("Importo massimo", { exact: true }).fill("-101");
  await expect(page.getByRole("alert")).toContainText("minimo");
  await expect(page.locator(".movement-row")).toHaveCount(0);
  await page.getByLabel("Importo minimo", { exact: true }).fill("abc");
  await expect(page.getByRole("alert")).toContainText("validi");
  await page.getByRole("button", { name: "Azzera filtri" }).click();
  await expect(page.locator(".movement-row")).toHaveCount(3);
});
test("review shortcut clears narrowing filters; direct bulk save changes only selected and protects reimports", async ({
  page,
}) => {
  const cloud = await setup(page);
  await expect(page.locator(".review-banner")).toContainText(
    "3 da categorizzare",
  );
  await page.getByRole("button", { name: "Mostra da categorizzare" }).click();
  await expect(page.locator(".review-badge")).toHaveCount(3);
  await expect(page.locator('option[value="review"]')).toHaveCount(0);
  await page.locator(".movement-filter-panel > summary").click();
  await expect(
    page
      .locator(".movement-filter-panel")
      .getByRole("combobox", { name: "Tipo", exact: true }),
  ).toHaveValue("");
  await expect(
    page
      .locator(".movement-filter-panel")
      .getByRole("combobox", { name: "Categoria", exact: true }),
  ).toHaveValue("Da categorizzare");
  await expect(page.locator("body")).not.toContainText("Da verificare");
  await page.getByLabel("Seleziona movimento Test a", { exact: true }).check();
  await page.getByLabel("Seleziona movimento Test b", { exact: true }).check();
  await page.getByLabel("Tipo per selezionati").selectOption("expense");
  await page.getByLabel("Categoria per selezionati").selectOption("Casa");
  const writes = cloud.writes;
  await expect(
    page.getByRole("button", { name: "Anteprima modifiche", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Applica modifiche", exact: true })
    .click();
  await expect(page.getByLabel("Categoria per selezionati")).toHaveCount(0);
  expect(cloud.writes).toBe(writes + 1);
  await expect(page.locator(".movement-row")).toHaveCount(1);
  expect(
    cloud.document?.movements.filter((m) => m.movementKind === "expense"),
  ).toHaveLength(2);
  expect(
    cloud.document?.movements.find((m) => m.id === "a")?.manualEdited,
  ).toBe(true);
  expect(
    cloud.document?.movements.find((m) => m.id === "c")?.movementKind,
  ).toBe("income");
  expect(cloud.document?.movements.map((m) => m.amount)).toEqual([
    "-100",
    "-20",
    "20",
  ]);
});
test("failed bulk write does not report success or alter loaded data", async ({
  page,
}) => {
  const cloud = await setup(page);
  await page.getByLabel("Seleziona questa pagina", { exact: false }).check();
  await page.getByLabel("Tipo per selezionati").selectOption("expense");
  cloud.fail = true;
  await page.getByRole("button", { name: "Applica modifiche" }).click();

  await expect(page.getByRole("alert").last()).toContainText("Conflitto");
  await expect(page.locator(".bulk-floating")).toBeVisible();
  await expect(page.getByLabel("Tipo per selezionati")).toHaveValue("expense");
  await expect(
    page.getByLabel("Seleziona movimento Test a", { exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("button", { name: "Applica modifiche", exact: true }),
  ).toBeDisabled();
  expect(
    cloud.document?.movements.every((m) => m.movementKind === "review"),
  ).toBe(true);
});

test("linked transfers retain type in bulk, compact mobile controls do not overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  s.assets = [
    newAccount("Uno", "", "EUR", "", ""),
    newAccount("Due", "", "EUR", "", ""),
  ];
  cloud.remote = internalTransfer(
    s,
    s.assets[0].id,
    s.assets[1].id,
    "10",
    "2025-01-02",
  );
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  await page.getByLabel("Seleziona questa pagina", { exact: false }).check();
  await page.getByLabel("Tipo per selezionati").selectOption("expense");
  await page.getByLabel("Categoria per selezionati").selectOption("Casa");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Applica modifiche" }).click();

  await expect(page.getByLabel("Tipo per selezionati")).toHaveCount(0);
  expect(
    cloud.document?.movements.every(
      (m) => m.movementKind === "transfer" && m.category === "Trasferimenti",
    ),
  ).toBe(true);
});

for (const width of [320, 1440])
  test(`uncategorized rows stay until save, banner hides at zero, floating reset ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    const cloud = await setup(page);
    await page.getByRole("button", { name: "Mostra da categorizzare" }).click();
    const reset = page.getByRole("button", {
      name: "Tutti i movimenti",
      exact: true,
    });
    await expect(reset).toBeInViewport();
    for (let i = 0; i < 3; i++) {
      await page
        .locator(".movement-row")
        .nth(i)
        .getByLabel("Categoria del movimento")
        .selectOption("Shopping");
      await expect(page.locator(".movement-row")).toHaveCount(3);
    }
    await expect(page.locator(".review-banner")).toContainText(
      "3 da categorizzare",
    );
    await expect(reset).toBeInViewport();
    expect(cloud.writes).toBe(0);
    const dock = page.locator(".workspace-floating-actions");
    expect(
      await dock.evaluate(
        (el) =>
          el.getBoundingClientRect().top >= 0 &&
          el.getBoundingClientRect().right <= innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("button", { name: "Salva modifiche", exact: true })
      .click();
    await expect(page.locator(".draft-save-bar")).toHaveCount(0);
    await expect(page.locator(".movement-row")).toHaveCount(0);
    await expect(page.locator(".review-banner")).toHaveCount(0);
    await expect(reset).toBeInViewport();
    await reset.click();
    await expect(page.locator(".movement-row")).toHaveCount(3);
    await expect(page.locator(".review-banner")).toHaveCount(0);
    expect(cloud.writes).toBe(1);
  });

test("search on category uses saved rows until commit, cancel restores edited values", async ({
  page,
}) => {
  const cloud = await setup(page);
  await page.locator(".movement-filter-panel > summary").click();
  await page.getByRole("textbox", { name: "Cerca" }).fill("Da categorizzare");
  await page
    .locator(".movement-row")
    .first()
    .getByLabel("Categoria del movimento")
    .selectOption("Casa");
  await expect(page.locator(".movement-row")).toHaveCount(3);
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Annulla bozza", exact: true })
    .click();
  await expect(page.locator(".movement-row")).toHaveCount(3);
  await expect(
    page.locator(".movement-row").first().getByLabel("Categoria del movimento"),
  ).toHaveValue("Da categorizzare");
  expect(cloud.writes).toBe(0);
});

for (const width of [320, 1440])
  test(`bulk controls float, cancel never writes and apply persists once ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    const cloud = await setup(page);
    await expect(page.locator(".bulk-floating")).toHaveCount(0);
    await page
      .getByLabel("Seleziona movimento Test a", { exact: true })
      .check();
    const panel = page.getByRole("group", {
      name: "Modifica movimenti selezionati",
      exact: true,
    });
    await expect(panel).toBeVisible();
    await expect(
      page.locator("#workspace-floating-actions .bulk-floating"),
    ).toHaveCount(1);
    await expect(
      panel.getByRole("button", { name: "Applica modifiche", exact: true }),
    ).toBeDisabled();
    await page.getByLabel("Categoria per selezionati").selectOption("Casa");
    const box = await panel.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(800);
    await page.screenshot({
      path: `test-results/bulk-floating-${width}.png`,
      fullPage: true,
    });
    await panel
      .getByRole("button", { name: "Annulla selezione", exact: true })
      .click();
    await expect(panel).toHaveCount(0);
    expect(cloud.writes).toBe(0);
    await page
      .getByLabel("Seleziona movimento Test a", { exact: true })
      .check();
    await page.getByLabel("Categoria per selezionati").selectOption("Shopping");
    await panel
      .getByRole("button", { name: "Applica modifiche", exact: true })
      .click();
    await expect(panel).toHaveCount(0);
    expect(cloud.writes).toBe(1);
    expect(cloud.document!.movements.find((m) => m.id === "a")!.category).toBe(
      "Shopping",
    );
    expect(cloud.document!.movements.find((m) => m.id === "b")!.category).toBe(
      "Da categorizzare",
    );
    await expect(page.locator(".draft-save-bar")).toHaveCount(0);
    await page.reload();
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Movimenti", exact: true })
      .click();
    await expect(
      page
        .locator(".movement-row")
        .filter({ hasText: "Test a" })
        .getByLabel("Categoria del movimento"),
    ).toHaveValue("Shopping");
  });

test("applying selected rows does not save unrelated inline drafts", async ({
  page,
}) => {
  const cloud = await setup(page);
  const a = page.locator(".movement-row").filter({ hasText: "Test a" });
  await a.getByLabel("Categoria del movimento").selectOption("Casa");
  await expect(page.locator(".draft-save-bar")).toBeVisible();
  await page.getByLabel("Seleziona movimento Test b", { exact: true }).check();
  await page.getByLabel("Categoria per selezionati").selectOption("Shopping");
  await page
    .getByRole("button", { name: "Applica modifiche", exact: true })
    .click();
  await expect(page.locator(".bulk-floating")).toHaveCount(0);
  expect(cloud.document!.movements.find((m) => m.id === "a")!.category).toBe(
    "Da categorizzare",
  );
  expect(cloud.document!.movements.find((m) => m.id === "b")!.category).toBe(
    "Shopping",
  );
  await expect(a.getByLabel("Categoria del movimento")).toHaveValue("Casa");
  await expect(page.locator(".draft-save-bar")).toBeVisible();
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  await expect(page.locator(".draft-save-bar")).toHaveCount(0);
  expect(cloud.document!.movements.find((m) => m.id === "a")!.category).toBe(
    "Casa",
  );
  expect(cloud.writes).toBe(2);
});
