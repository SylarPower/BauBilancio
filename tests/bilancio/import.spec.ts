import { test, expect, type Page } from "@playwright/test";
import writeXlsxFile from "write-excel-file/node";
import { mockCloud, signIn } from "./cloud-helpers";
import { emptyBilancio, newAccount } from "../../src/bilancio";
async function workbook(invalid = false) {
  const rows = [
    [
      "Data",
      "Operazione",
      "Dettagli",
      "Conto o carta",
      "Contabilizzazione",
      "Categoria",
      "Valuta",
      "Importo",
    ],
    [
      "02/01/2025",
      "Pagamento test",
      "Dettaglio sintetico",
      "TEST",
      "CONTABILIZZATO",
      "Shopping",
      "EUR",
      "-10",
    ],
    [
      "03/01/2025",
      "Accredito test",
      "Esempio sintetico",
      "TEST",
      invalid ? "DA CONTABILIZZARE" : "CONTABILIZZATO",
      "Entrate",
      "EUR",
      "100",
    ],
  ];
  return writeXlsxFile(
    rows.map((row) => row.map((value) => ({ value, type: String }))),
    { sheet: "Lista Operazione" },
  ).toBuffer();
}
async function open(page: Page, replace = false, invalid = false) {
  await page.getByRole("button", { name: "Importa Excel Fideuram" }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: "sintetico.xlsx",
    mimeType:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await workbook(invalid),
  });
  await page
    .getByLabel("Conto di destinazione")
    .selectOption({ label: "Fideuram test" });
  if (replace) await page.getByLabel("Come importare").selectOption("replace");
  await page.getByRole("button", { name: "Verifica anteprima" }).click();
}
async function start(page: Page) {
  await page.goto("/");
  const cloud = await mockCloud(page),
    s = emptyBilancio();
  s.assets = [
    newAccount("Fideuram test", "", "EUR", "1000", "2025-01-01"),
    newAccount("Altro conto", "", "EUR", "200", "2025-01-01"),
  ];
  cloud.remote = s;
  await page.getByRole("button", { name: "Accedi o crea account" }).click();
  await signIn(page);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Movimenti", exact: true })
    .click();
  return cloud;
}
test("Excel import idempotent; explicit row and bulk conflicts preserve/overwrite manual amounts", async ({
  page,
}) => {
  const cloud = await start(page);
  await open(page);
  await page.getByRole("button", { name: "Conferma 2 movimenti" }).click();
  await expect(page.locator(".movement-row")).toHaveCount(2);
  await open(page);
  await expect(page.locator(".import-stats")).toContainText("2 invariati");
  await page.getByRole("button", { name: "Chiudi", exact: true }).click();
  await page
    .locator(".movement-row")
    .filter({ hasText: "Pagamento test" })
    .getByRole("button", { name: "Modifica movimento" })
    .click();
  await page.getByLabel("Importo con segno").fill("-15");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Salva", exact: true })
    .click();
  await open(page);
  await expect(
    page.getByRole("button", { name: "Conferma 1 movimenti" }),
  ).toBeDisabled();
  await page.getByLabel("Risoluzione riga 2").selectOption("keep");
  await page.getByRole("button", { name: "Conferma 1 movimenti" }).click();
  expect(
    cloud.document?.movements.find(
      (m) => m.bank?.operation === "Pagamento test",
    )?.amount,
  ).toBe("-15");
  await open(page);
  await page
    .getByRole("button", { name: "Usa Excel per tutti i conflitti" })
    .click();
  await page.getByRole("button", { name: "Conferma 1 movimenti" }).click();
  expect(
    cloud.document?.movements.find(
      (m) => m.bank?.operation === "Pagamento test",
    )?.amount,
  ).toBe("-10");
  expect(cloud.document?.movements).toHaveLength(2);
  await page
    .getByRole("navigation")
    .getByRole("button", { name: "Conti e categorie" })
    .click();
  await expect(page.locator(".bb-accounts")).toContainText("1090,00");
});
test("replace requires name and refuses partial workbook atomically", async ({
  page,
}) => {
  const cloud = await start(page);
  await open(page);
  await page.getByRole("button", { name: "Conferma 2 movimenti" }).click();
  const before = structuredClone(cloud.document);
  await open(page, true, true);
  await page
    .getByLabel("Scrivi il nome del conto per confermare")
    .fill("Fideuram test");
  await expect(
    page.getByRole("button", { name: "Conferma 1 movimenti" }),
  ).toBeDisabled();
  expect(cloud.document).toEqual(before);
  await page.getByRole("button", { name: "Chiudi", exact: true }).click();
  await open(page, true);
  await expect(
    page.getByRole("button", { name: "Conferma 2 movimenti" }),
  ).toBeDisabled();
  await page
    .getByLabel("Scrivi il nome del conto per confermare")
    .fill("Fideuram test");
  await page.getByRole("button", { name: "Conferma 2 movimenti" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(cloud.document?.movements).toHaveLength(2);
  expect(cloud.document?.assets).toEqual(before?.assets);
});
test("corrupt workbook and CSV do not create movements", async ({ page }) => {
  const cloud = await start(page);
  await page.getByRole("button", { name: "Importa Excel Fideuram" }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: "old.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    ".xlsx",
  );
  await page.locator("input[type=file]").setInputFiles({
    name: "bad.xlsx",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "Excel non valido",
  );
  expect(cloud.document?.movements).toHaveLength(0);
});

test("saved merchant correction learns on future Excel imports without generalizing personal-care labels", async ({
  page,
}) => {
  const cloud = await start(page);
  const upload = async (day: string, operation = "Studio Aurora sintetico") => {
    const rows = [
      [
        "Data",
        "Operazione",
        "Dettagli",
        "Conto o carta",
        "Contabilizzazione",
        "Categoria",
        "Valuta",
        "Importo",
      ],
      [
        day,
        operation,
        "Servizio sintetico",
        "TEST",
        "CONTABILIZZATO",
        "Cura della persona",
        "EUR",
        "-7",
      ],
    ];
    const buffer = await writeXlsxFile(
      rows.map((row) => row.map((value) => ({ value, type: String }))),
      { sheet: "Lista Operazione" },
    ).toBuffer();
    await page.getByRole("button", { name: "Importa Excel Fideuram" }).click();
    await page.locator("input[type=file]").setInputFiles({
      name: "sintetico.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer,
    });
    await page
      .getByLabel("Conto di destinazione")
      .selectOption({ label: "Fideuram test" });
    await page.getByRole("button", { name: "Verifica anteprima" }).click();
    const duplicates = page.getByRole("checkbox", {
      name: "Ho verificato i possibili duplicati: sono operazioni distinte. Includile.",
    });
    if (await duplicates.count()) await duplicates.check();
    await page.getByRole("button", { name: "Conferma 1 movimenti" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("banner")).toContainText("Salvato online");
  };
  await upload("02/01/2025");
  const row = page
    .locator(".movement-row")
    .filter({ hasText: "Studio Aurora sintetico" })
    .first();
  await expect(row.getByLabel("Categoria del movimento")).toHaveValue(
    "Da categorizzare",
  );
  await row.getByLabel("Categoria del movimento").selectOption("Shopping");
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  expect(cloud.document?.movements[0].classificationUpdatedAt).toBeTruthy();
  await upload("03/01/2025");
  expect(
    cloud.document?.movements.find((m) => m.date === "2025-01-03")?.category,
  ).toBe("Shopping");
  // A more recent deliberate correction supersedes the older choice.
  await page
    .locator(".movement-row")
    .filter({ hasText: "Studio Aurora sintetico" })
    .first()
    .getByLabel("Categoria del movimento")
    .selectOption("Salute");
  await page
    .getByRole("button", { name: "Salva modifiche", exact: true })
    .click();
  await upload("04/01/2025");
  expect(
    cloud.document?.movements.find((m) => m.date === "2025-01-04")?.category,
  ).toBe("Salute");
  await upload("05/01/2025", "Studio Diverso sintetico");
  expect(
    cloud.document?.movements.find((m) => m.date === "2025-01-05")?.category,
  ).toBe("Da categorizzare");
});
