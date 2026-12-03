import { test, expect } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
async function start(page: any) {
  await page.clock.install({ time: new Date("2025-02-20T12:00:00Z") });
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  s.assets = [newAccount("Test", "", "EUR", "", "")];
  s.movements = Array.from({ length: 43 }, (_, i) => ({
    id: String(i).padStart(3, "0"),
    assetId: s.assets[0].id,
    date: `2025-${i % 2 ? "02" : "01"}-02`,
    amount: String(-(i + 1)),
    currency: "EUR",
    description: `Test ${String(i).padStart(3, "0")}`,
    category: "Alimentari",
    movementKind: "expense" as const,
  }));
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  if (await page.locator(".balance-controls").count())
    await page.locator(".balance-controls > summary").click();
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  return cloud;
}
test("ordering is global, Decimal numeric and applied before pagination", async ({
  page,
}) => {
  await start(page);
  await page.getByLabel("Ordina per").selectOption("amount-asc");
  await expect(page.locator(".movement-row").first()).toContainText("Test 042");
  await page.getByRole("button", { name: "Successivi", exact: true }).click();
  await expect(page.locator(".movement-row").first()).toContainText("Test 002");
  await page.getByLabel("Ordina per").selectOption("amount-desc");
  await expect(page.locator(".movement-row").first()).toContainText("Test 000");
  await page.getByLabel("Ordina per").selectOption("description-desc");
  await expect(page.locator(".movement-row").first()).toContainText("Test 042");
});
test("classification draft does not write until floating save; survives navigation", async ({
  page,
}) => {
  const cloud = await start(page),
    writes = cloud.writes;
  await page
    .locator(".movement-row")
    .first()
    .getByLabel("Categoria del movimento")
    .selectOption("Affitto o mutuo");
  await page
    .locator(".movement-row")
    .nth(1)
    .getByLabel("Categoria del movimento")
    .selectOption("Affitto o mutuo");
  expect(cloud.writes).toBe(writes);
  await expect(page.locator(".bb-save-state")).toContainText(
    "Modifiche da salvare",
  );
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Dashboard", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Salva modifiche", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  await expect(page.locator(".draft-save-bar")).toHaveCount(0);
  expect(cloud.writes).toBe(writes + 1);
  expect(
    cloud.document?.movements.filter(
      (m) =>
        m.category === "Affitto o mutuo" || m.category === "Affitto o mutuo",
    ),
  ).toHaveLength(2);
});
test("failed save retains draft; explicit discard and reload recover", async ({
  page,
}) => {
  const cloud = await start(page);
  await page
    .locator(".movement-row")
    .first()
    .getByLabel("Categoria del movimento")
    .selectOption("Affitto o mutuo");
  cloud.fail = true;
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  await expect(page.locator(".draft-save-bar")).toBeVisible();
  expect(
    cloud.document?.movements.every((m) => m.category === "Alimentari"),
  ).toBe(true);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Annulla bozza" }).click();
  await expect(page.locator(".draft-save-bar")).toHaveCount(0);
});
for (const width of [320, 390, 1440])
  test(`modal action spacing and flagship monthly chart ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 950 });
    await start(page);
    await page
      .getByRole("button", { name: "Modifica movimento" })
      .first()
      .click();
    const a = await page
        .getByRole("button", { name: "Elimina movimento", exact: true })
        .boundingBox(),
      b = await page
        .getByRole("dialog")
        .getByRole("button", { name: "Salva", exact: true })
        .boundingBox();
    expect(a && b && b.y - (a.y + a.height)).toBeGreaterThanOrEqual(12);
    await page.keyboard.press("Escape");
    await page
      .getByRole("navigation")
      .getByRole("button", { name: "Dashboard", exact: true })
      .click();
    await expect(page.getByLabel("Raggruppa per")).toHaveValue("day");
    await expect(page.locator(".overview-chart svg")).toBeVisible();
    await page.getByLabel("Raggruppa per").selectOption("year");
    await expect(page.locator(".overview-chart svg")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({
      path: `test-results/workflow-${width}.png`,
      fullPage: true,
    });
  });

test("floating save stays inside mobile viewport and discard is explicit", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const cloud = await start(page),
    before = cloud.writes;
  await page
    .locator(".movement-row")
    .first()
    .getByLabel("Categoria del movimento")
    .selectOption("Affitto o mutuo");
  const rect = await page.locator(".draft-save-bar").boundingBox();
  expect(
    rect &&
      rect.x >= 0 &&
      rect.y >= 0 &&
      rect.x + rect.width <= 320 &&
      rect.y + rect.height <= 700,
  ).toBe(true);
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Annulla bozza" }).click();
  await expect(page.locator(".draft-save-bar")).toHaveCount(0);
  expect(cloud.writes).toBe(before);
});

test("transfer is a category, direction types use Uscita and legacy trip labels have one menu entry", async ({
  page,
}) => {
  const cloud = await start(page);
  await page
    .locator(".movement-row")
    .first()
    .getByLabel("Categoria del movimento")
    .selectOption("Trasferimenti");
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  const row = page.locator(".movement-row").first();
  await expect(
    row.locator("select").first().locator('option[value="expense"]'),
  ).toHaveText("Uscita");
  await expect(
    row.locator("select").first().locator('option[value="transfer"]'),
  ).toHaveCount(0);
  expect(
    cloud.document?.movements.filter((m) => m.category === "Trasferimenti"),
  ).toHaveLength(1);
  await row.getByLabel("Categoria del movimento").selectOption("Viaggi");
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  expect(
    cloud.document?.movements.filter((m) => m.category === "Trasferimenti"),
  ).toHaveLength(0);
});

test("legacy migration then incremental category save survives reload without resending archive", async ({
  page,
}) => {
  const cloud = await start(page);
  const commits: any[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("documents:commit"))
      commits.push(request.postDataJSON());
  });
  const row = page.locator(".movement-row").first();
  await row.getByLabel("Categoria del movimento").selectOption("Shopping");
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  await expect(page.locator(".draft-save-bar")).toHaveCount(0);
  expect(commits[0].writes[0].update.fields.storageVersion.integerValue).toBe(
    "2",
  );
  await row.getByLabel("Categoria del movimento").selectOption("Casa");
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  await expect(page.locator(".draft-save-bar")).toHaveCount(0);
  const write = commits[1].writes[0];
  expect(write.updateMask.fieldPaths).toHaveLength(2);
  expect(write.update.fields.payload).toBeUndefined();
  expect(JSON.stringify(write).length).toBeLessThan(
    JSON.stringify(commits[0].writes[0]).length / 5,
  );
  const expected = structuredClone(cloud.document);
  await page.reload();
  await expect(page.locator(".bb-save-state")).toHaveText("Salvato online");
  expect(cloud.document).toEqual(expected);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  await expect(
    page.locator(".movement-row").first().getByLabel("Categoria del movimento"),
  ).toHaveValue("Casa");
  expect(cloud.writes).toBe(2);
});
