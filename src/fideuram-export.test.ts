import { describe, expect, it } from "vitest";
import { emptyBilancio, newAccount } from "./bilancio";
import {
  buildFideuramExcelBlob,
  fideuramExportMaxRows,
  fideuramExportRows,
} from "./fideuram-export";
import { parseFideuram } from "./fideuram";
import type { Movement, Store } from "./model";

function fixture() {
  const store = emptyBilancio();
  const account = newAccount(
    "Conto principale",
    "",
    "EUR",
    "1000",
    "2025-01-01",
  );
  store.assets = [account];
  const bank: Movement = {
    id: "bank-1",
    assetId: account.id,
    date: "2025-02-10",
    amount: "-12.34",
    currency: "EUR",
    description:
      "Pagamento esempio\nDettaglio sintetico\nCategoria Fideuram: Acquisti",
    category: "Shopping",
    movementKind: "expense",
    categoryOrigin: "bank",
    bank: {
      provider: "fideuram",
      account: "Conto TEST",
      operation: "Pagamento esempio",
      details: "Dettaglio sintetico",
      category: "Acquisti",
      status: "CONTABILIZZATO",
    },
  };
  const manual: Movement = {
    id: "manual-1",
    assetId: account.id,
    date: "2025-02-09",
    amount: "100",
    currency: "EUR",
    description: "Stipendio esempio\nRata di febbraio",
    category: "Stipendi e pensioni",
    movementKind: "income",
    categoryOrigin: "manual",
  };
  return { store, account, bank, manual };
}

const parseExported = (store: Store, movements: Movement[]) => {
  const result = fideuramExportRows(store, movements);
  const rows = parseFideuram([
    { sheet: "Lista Operazione", data: result.rows },
  ]);
  return { result, rows };
};

describe("esportazione Excel Fideuram", () => {
  it("stesse colonne dell'import e round-trip senza errori per movimenti bancari e manuali", () => {
    const { store, bank, manual } = fixture();
    const { result, rows } = parseExported(store, [bank, manual]);
    expect(result.rows[0]).toEqual([
      "Data",
      "Operazione",
      "Dettagli",
      "Conto o carta",
      "Contabilizzazione",
      "Categoria",
      "Valuta",
      "Importo",
    ]);
    // Ordine cronologico crescente.
    expect(result.rows.slice(1).map((r) => r[0])).toEqual([
      "09/02/2025",
      "10/02/2025",
    ]);
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.error === "")).toBe(true);
    expect(rows[0]).toMatchObject({
      date: "2025-02-09",
      operation: "Stipendio esempio",
      details: "Rata di febbraio",
      account: "Conto principale",
      category: "Stipendi e pensioni",
      currency: "EUR",
      amount: "100",
      status: "CONTABILIZZATO",
    });
    expect(rows[1]).toMatchObject({
      date: "2025-02-10",
      operation: "Pagamento esempio",
      details: "Dettaglio sintetico",
      account: "Conto TEST",
      category: "Acquisti",
      currency: "EUR",
      amount: "-12.34",
    });
    expect(result.accounts).toEqual(
      expect.arrayContaining(["Conto principale", "Conto TEST"]),
    );
    expect(result.skipped).toEqual([]);
  });

  it("correzione manuale di categoria e descrizione prevale sui campi banca originali", () => {
    const { store, bank } = fixture();
    const corrected: Movement = {
      ...bank,
      manualEdited: true,
      categoryOrigin: "manual",
      category: "Alimentari",
      movementKind: "expense",
      description:
        "Supermercato\nScontrino corretto\nCategoria Fideuram: Acquisti",
    };
    const { result, rows } = parseExported(store, [corrected]);
    expect(result.exported).toBe(1);
    expect(rows[0]).toMatchObject({
      operation: "Supermercato",
      details: "Scontrino corretto",
      category: "Alimentari",
    });
  });

  it("esclude con motivo valuta non supportata, importo zero, data futura/invalida e conto mancante", () => {
    const { store, account, bank } = fixture();
    const base = { ...bank, bank: undefined, categoryOrigin: "bank" as const };
    const movements: Movement[] = [
      { ...base, id: "sek", currency: "SEK", amount: "-5" },
      { ...base, id: "zero", amount: "0" },
      { ...base, id: "future", date: "2999-01-01" },
      { ...base, id: "bad-date", date: "2025-02-31" },
      {
        ...base,
        id: "no-account",
        assetId: "inesistente",
        date: "2025-02-11",
      },
      { ...bank, id: "ok", date: "2025-02-12" },
    ];
    expect(account.id).toBeTruthy();
    const result = fideuramExportRows(store, movements);
    expect(result.exported).toBe(1);
    expect(result.skippedByReason).toMatchObject({
      "valuta non supportata dall’import Fideuram (SEK)": 1,
      "importo zero": 1,
      "data futura": 1,
      "data non valida": 1,
      "conto o carta mancanti": 1,
    });
    expect(parseFideuram([{ sheet: "x", data: result.rows }])[0].error).toBe(
      "",
    );
  });

  it("trasferimenti inclusi come categoria Trasferimenti, senza inventare collegamenti", () => {
    const { store, account, manual } = fixture();
    const transfer: Movement = {
      ...manual,
      id: "transfer-1",
      amount: "-200",
      description: "Trasferimento interno",
      category: "Trasferimenti",
      movementKind: "transfer",
      categoryOrigin: "manual",
      transferId: "pair-1",
    };
    void account;
    const { result, rows } = parseExported(store, [transfer]);
    expect(result.transfers).toBe(1);
    expect(rows[0]).toMatchObject({
      operation: "Trasferimento interno",
      category: "Trasferimenti",
      amount: "-200",
    });
  });

  it("tronca campi fuori limite invece di generare righe che l'import escluderebbe", () => {
    const { store, manual } = fixture();
    const long: Movement = {
      ...manual,
      description: `${"O".repeat(1500)}\n${"D".repeat(1500)}`,
    };
    const { rows } = parseExported(store, [long]);
    expect(rows[0].error).toBe("");
    expect(rows[0].operation.length).toBeLessThanOrEqual(1000);
    expect(
      `${rows[0].operation}\n${rows[0].details}\nCategoria Fideuram: ${rows[0].category}`
        .length,
    ).toBeLessThanOrEqual(2000);
  });

  it("limite righe: oltre il massimo dell'import la generazione si ferma", async () => {
    const rows = Array.from(
      // Intestazione + una riga oltre il massimo consentito.
      { length: fideuramExportMaxRows + 2 },
      (_, i) => [`${i}`],
    );
    await expect(buildFideuramExcelBlob(rows)).rejects.toThrow("massimo");
  });

  it("lista vuota: nessun movimento esportabile, nessun file inventato", () => {
    const { store } = fixture();
    const result = fideuramExportRows(store, []);
    expect(result.exported).toBe(0);
    expect(result.rows).toHaveLength(1);
  });
});
