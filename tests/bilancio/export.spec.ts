import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
import { fingerprint } from "../../src/model";

test("esporta la lista filtrata in Excel Fideuram e il file è reimportabile", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const cloud = await mockCloud(page);
  const s = emptyBilancio();
  const account = newAccount("Fideuram test", "", "EUR", "1000", "2025-01-01");
  s.assets = [account];
  // ID come quello assegnato dall'importazione Fideuram: impronta dei campi.
  const bankId = await fingerprint(
    "fideuram-v1|" +
      JSON.stringify([
        account.id,
        "test",
        "2025-01-02",
        "-10",
        "EUR",
        "pagamento test",
        "dettaglio sintetico",
      ]) +
      "|0",
  );
  s.movements = [
    {
      id: bankId,
      assetId: account.id,
      date: "2025-01-02",
      amount: "-10",
      currency: "EUR",
      description:
        "Pagamento test\nDettaglio sintetico\nCategoria Fideuram: Shopping",
      category: "Shopping",
      movementKind: "expense",
      categoryOrigin: "bank",
      bank: {
        provider: "fideuram",
        account: "TEST",
        operation: "Pagamento test",
        details: "Dettaglio sintetico",
        category: "Shopping",
        status: "CONTABILIZZATO",
      },
    },
    {
      id: "manual-1",
      assetId: account.id,
      date: "2025-01-03",
      amount: "100",
      currency: "EUR",
      description: "Accredito test",
      category: "Altre entrate",
      movementKind: "income",
      categoryOrigin: "manual",
    },
  ];
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  await expect(page.locator(".movement-row")).toHaveCount(2);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Esporta Excel Fideuram" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^bauBilancio-movimenti-eur-\d{4}-\d{2}-\d{2}\.xlsx$/,
  );
  await expect(
    page.getByText(/Excel Fideuram creato con 2 movimenti/),
  ).toBeVisible();
  await expect(
    page.getByText(/ripeti l’importazione per ciascun “Conto o carta”/),
  ).toBeVisible();

  const xlsxPath = testInfo.outputPath("esportati.xlsx");
  await download.saveAs(xlsxPath);
  const bytes = readFileSync(xlsxPath);
  expect(bytes.length).toBeGreaterThan(0);
  // Firma ZIP di un workbook .xlsx reale, non un testo rinominato.
  expect(bytes.subarray(0, 2).toString()).toBe("PK");

  // Lo stesso import di questa app accetta il file: la riga bancaria,
  // con conto/dettagli originali, risulta già presente e invariata.
  await page.getByRole("button", { name: "Importa Excel Fideuram" }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: download.suggestedFilename(),
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: bytes,
  });
  await expect(page.getByText(/2 righe lette/)).toBeVisible();
  await page
    .getByLabel("Conto o carta nel file")
    .selectOption({ label: "TEST" });
  await page
    .getByLabel("Conto di destinazione")
    .selectOption({ label: "Fideuram test" });
  await page.getByRole("button", { name: "Verifica anteprima" }).click();
  await expect(page.locator(".import-stats")).toContainText("1 invariati");
  await expect(page.locator(".import-stats")).toContainText("0 escluse");
  await page.getByRole("button", { name: "Indietro" }).click();

  // Anche la riga manuale (conto = nome del conto) è leggibile:
  // verso lo stesso archivio risulta solo un possibile duplicato da confermare.
  await page
    .getByLabel("Conto o carta nel file")
    .selectOption({ label: "Fideuram test" });
  await page.getByRole("button", { name: "Verifica anteprima" }).click();
  await expect(page.locator(".import-stats")).toContainText("0 escluse");
  await expect(page.locator(".import-stats")).toContainText("1 da confermare");
});
