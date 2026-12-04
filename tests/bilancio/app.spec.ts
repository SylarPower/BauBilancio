import { demoBilancio } from "../../src/bilancio";
import { test, expect, type Page } from "@playwright/test";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
import { demo, today } from "../../src/model";
async function login(page: Page, legacy = false) {
  await page.goto("/");
  const cloud = await mockCloud(page);
  if (legacy) cloud.remote = demo();
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  if (await page.locator(".balance-controls").count())
    await page.locator(".balance-controls > summary").click();
  return cloud;
}
async function go(page: Page, name: string) {
  await page
    .getByRole("navigation")
    .getByRole("button", { name, exact: true })
    .click();
}
async function addAccount(page: Page, name: string, opening = "1000") {
  await go(page, "Conti e categorie");
  await page
    .getByRole("button", { name: "Aggiungi conto", exact: true })
    .click();
  await page.getByLabel("Nome conto", { exact: true }).fill(name);
  await page
    .getByLabel("Saldo iniziale (facoltativo)", { exact: true })
    .fill(opening);
  await page
    .getByLabel("Data del saldo iniziale", { exact: true })
    .fill("2025-01-01");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
async function addMovement(
  page: Page,
  description = "Test spesa",
  value = "-12.30",
) {
  await go(page, "Movimenti");
  await page
    .getByRole("button", { name: "Nuovo movimento", exact: true })
    .click();
  await page.getByLabel("Data", { exact: true }).fill("2025-01-02");
  await page.getByLabel("Importo con segno", { exact: true }).fill(value);
  await page.getByLabel("Descrizione", { exact: true }).fill(description);
  await page
    .getByRole("dialog")
    .getByRole("combobox", { name: "Categoria", exact: true })
    .selectOption("Alimentari");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
test("new private archive, end-of-day balance, CRUD, reload and no browser financial persistence", async ({
  page,
}) => {
  const cloud = await login(page);
  expect(cloud.document?.bilancioVersion).toBe(1);
  expect(cloud.document?.assets).toHaveLength(0);
  await addAccount(page, "Fideuram test");
  await addMovement(page);
  await go(page, "Conti e categorie");
  await expect(page.locator(".bb-accounts")).toContainText("987,70");
  await go(page, "Movimenti");
  await expect(page.locator(".movement-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Modifica movimento" }).click();
  await page.getByLabel("Importo con segno").fill("-20");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await go(page, "Conti e categorie");
  await expect(page.locator(".bb-accounts")).toContainText("980,00");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Il tuo bilancio, in chiaro." }),
  ).toBeVisible();
  await go(page, "Movimenti");
  await expect(page.locator(".movement-row")).toContainText("Test spesa");
  await page.getByRole("button", { name: "Modifica movimento" }).click();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Elimina movimento", exact: true })
    .click();
  await expect(page.locator(".movement-row")).toHaveCount(0);
  expect(cloud.document?.movements).toHaveLength(0);
  const persisted = await page.evaluate(() =>
    JSON.stringify({ ...localStorage }),
  );
  expect(persisted).not.toContain("Fideuram test");
  expect(persisted).not.toContain("test-token");
});
test("legacy cleanup is explicit, keeps auth, verifies empty document and never auto-deletes", async ({
  page,
}) => {
  const cloud = await login(page, true);
  expect(cloud.writes).toBe(0);
  await expect(
    page.getByRole("heading", { name: "Da bauPatrimonio a bauBilancio" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Svuota vecchio archivio finanziario" })
    .click();
  await expect(
    page.getByRole("button", { name: "Elimina dati finanziari e verifica" }),
  ).toBeDisabled();
  await page.getByLabel("Scrivi ELIMINA").fill("ELIMINA");
  await page
    .getByRole("button", { name: "Elimina dati finanziari e verifica" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Il tuo bilancio, in chiaro." }),
  ).toBeVisible();
  expect(cloud.document?.assets).toHaveLength(0);
  expect(cloud.document?.movements).toHaveLength(0);
  expect(cloud.document?.imports).toHaveLength(0);
  expect(cloud.document?.bilancioVersion).toBe(1);
  expect(cloud.reads).toBeGreaterThan(1);
  await expect(
    page.getByRole("status").filter({ hasText: "Salvato online" }),
  ).toBeVisible();
});
test("conflict blocks edits and never reports a failed write as saved", async ({
  page,
}) => {
  const cloud = await login(page);
  cloud.fail = true;
  await go(page, "Conti e categorie");
  await page
    .getByRole("button", { name: "Aggiungi conto", exact: true })
    .click();
  await page.getByLabel("Nome conto").fill("Non salvato");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await expect(
    page.getByRole("dialog").getByRole("alert").first(),
  ).toContainText("Conflitto");
  expect(cloud.document?.assets).toHaveLength(0);
  await expect(page.locator(".bb-save-state")).toHaveText("Non salvato");
  cloud.fail = false;
  await page
    .getByRole("button", { name: "Ricarica dati online e chiudi" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".bb-save-state")).toHaveText("Salvato online");
});
test("rules require historical preview and preserve manual categories", async ({
  page,
}) => {
  await login(page);
  await addAccount(page, "Conto");
  await addMovement(page, "Farmacia esempio");
  await go(page, "Conti e categorie");
  await page.getByLabel("Descrizione contiene").fill("farmacia");
  await page.getByLabel("Categoria della regola").selectOption("Salute");
  await page.getByLabel("Tipo della regola").selectOption("expense");
  await page
    .getByRole("heading", { name: "Regole automatiche" })
    .locator("..")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Anteprima applicazione allo storico" })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Anteprima, nessuna modifica ancora salvata",
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Conferma applicazione allo storico" })
    .click();
  await go(page, "Movimenti");
  await expect(
    page.locator(".movement-row").getByLabel("Categoria del movimento"),
  ).toHaveValue("Alimentari");
});
for (const width of [320, 390, 768, 1440])
  for (const theme of ["light", "amoled"])
    test(`layout, insight, privacy and focus ${width} ${theme}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 950 });
      await page.goto("/");
      await page.evaluate((t) => localStorage.setItem("bau-theme", t), theme);
      await page.reload();
      const cloud = await mockCloud(page);
      cloud.remote = demoBilancio();
      await page.getByRole("button", { name: "Accedi o crea account" }).click();
      await signIn(page);
      if (await page.locator(".balance-controls").count())
        await page.locator(".balance-controls > summary").click();
      for (const name of ["Dashboard", "Movimenti", "Conti e categorie"]) {
        await go(page, name);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        const geometry = await page
          .locator(".content-card:visible")
          .evaluateAll((cards) =>
            cards.map((el) => {
              const b = el.getBoundingClientRect();
              return [...el.children]
                .filter(
                  (c) =>
                    c.getBoundingClientRect().width > 0 &&
                    getComputedStyle(c).display !== "none",
                )
                .every((c) => {
                  const r = c.getBoundingClientRect();
                  return r.left >= b.left + 15 && r.right <= b.right - 15;
                });
            }),
          );
        expect(geometry.every(Boolean)).toBe(true);
      }
      await go(page, "Dashboard");
      await page.locator(".balance-controls > summary").click();
      await page
        .getByRole("combobox", { name: "Periodo", exact: true })
        .selectOption("month");
      await page.getByRole("button", { name: "Anello", exact: true }).click();
      await expect(page.locator(".movement-ring")).toBeVisible();
      await page.getByRole("button", { name: "Nascondi importi" }).click();
      await expect(page.locator(".movement-ring")).toHaveCount(0);
      await expect(page.locator(".monthly-chart")).toHaveCount(0);
      await page.getByRole("button", { name: "Mostra importi" }).click();
      if (theme === "light" && [390, 1440].includes(width))
        await page.screenshot({
          path: `test-results/bilancio-${width}.png`,
          fullPage: true,
        });
      await page.getByRole("button", { name: "Nuovo movimento" }).click();
      await page.keyboard.press("Tab");
      expect(
        await page
          .getByRole("dialog")
          .evaluate((el) => el.contains(document.activeElement)),
      ).toBe(true);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
test("linked internal transfer affects balances but not expenses and deletes as pair", async ({
  page,
}) => {
  const cloud = await login(page);
  await addAccount(page, "Uno");
  await addAccount(page, "Due", "200");
  await page
    .getByRole("button", { name: "Trasferimento tra due conti" })
    .click();
  await page.getByLabel("Importo positivo").fill("50");
  await page.getByLabel("Data", { exact: true }).fill("2025-01-02");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  expect(cloud.document?.movements).toHaveLength(2);
  await expect(page.locator(".bb-accounts")).toContainText("950,00");
  await expect(page.locator(".bb-accounts")).toContainText("250,00");
  await go(page, "Dashboard");
  await expect(page.locator(".movement-metrics")).toContainText("0,00");
  await go(page, "Movimenti");
  await page
    .getByRole("button", { name: "Modifica movimento" })
    .first()
    .click();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Elimina trasferimento", exact: true })
    .click();
  await expect(page.locator(".movement-row")).toHaveCount(0);
});
