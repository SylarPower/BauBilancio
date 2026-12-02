import { expect, it } from "vitest";
import { canonicalCategory } from "./category-labels";
import { movementSummary } from "./movement-categories";
it("consolidates bank variants without losing custom categories", () => {
  for (const label of [
    "Tempo libero",
    "Tempo libero varie",
    "Tempo libero e varie",
    " TEMPO LIBERO / VARIE ",
  ])
    expect(canonicalCategory(label)).toBe("Tempo libero");
  for (const label of [
    "Stipendi e pensioni",
    "Stipendio e pensione",
    "Stipendi e pensione",
    "stipendio e pensioni",
  ])
    expect(canonicalCategory(label)).toBe("Stipendi e pensioni");
  expect(canonicalCategory(" Progetto personale ")).toBe("Progetto personale");
});
it("aggregates old aliases without mutating original bank labels", () => {
  const movements = ["Tempo libero", "Tempo libero varie"].map(
    (category, i) => ({
      id: String(i),
      assetId: "a",
      date: "2026-11-01",
      amount: "-10",
      currency: "EUR",
      description: "Sintetico",
      category,
      bank: {
        provider: "fideuram" as const,
        operation: "Sintetico",
        details: "",
        category,
        account: "a",
        status: "CONTABILIZZATO",
      },
    }),
  );
  const summary = movementSummary(movements);
  expect(summary.categories.map(([c, n]) => [c, n.toString()])).toEqual([
    ["Tempo libero", "20"],
  ]);
  expect(movements[1].bank.category).toBe("Tempo libero varie");
});

import { bankCategory, canonicalCategories } from "./category-labels";
import { movementCatalog, upgradeCategoryCatalog } from "./movement-catalog";
import { emptyBilancio, newAccount } from "./bilancio";
it("never recreates bank aliases or ambiguous categories in menus", () => {
  for (const label of [
    "Trasporti",
    "Trasporti, noleggi, taxi e parcheggi",
    "Auto",
    "MOBILITÀ",
  ])
    expect(bankCategory(label)).toBe("Trasporti");
  for (const label of ["Famiglia", "Rimborsi", "Qualcosa di nuovo"])
    expect(bankCategory(label)).toBe("Da categorizzare");
  expect(new Set(canonicalCategories).size).toBe(canonicalCategories.length);
  expect(movementCatalog([])).toHaveLength(19);
  expect(
    movementCatalog([], ["Trasporti", "Auto"]).filter((c) => c === "Trasporti"),
  ).toHaveLength(1);
});
it("upgrades only legacy catalogues without changing financial data or linked directions", () => {
  const store = emptyBilancio();
  delete store.categoryCatalogVersion;
  store.assets = [newAccount("Test", "", "EUR", "10", "2026-01-01")];
  store.customCategories = ["Trasporti", "Categoria vecchia"];
  store.movements = [
    {
      id: "x",
      assetId: store.assets[0].id,
      date: "2026-01-02",
      amount: "12",
      currency: "EUR",
      description: "Rimborso sintetico",
      category: "Trasporti, noleggi, taxi e parcheggi",
      categoryOrigin: "manual",
      movementKind: "expense",
    },
  ];
  store.rules = [
    { id: "r", contains: "Test", category: "Auto", kind: "expense" },
    { id: "s", contains: "Altro", category: "Famiglia", kind: "expense" },
  ];
  const copy = structuredClone(store),
    next = upgradeCategoryCatalog(store);
  expect(store).toEqual(copy);
  expect(next.assets).toEqual(store.assets);
  expect(next.movements[0]).toEqual({
    ...store.movements[0],
    category: "Trasporti",
  });
  expect(next.rules).toEqual([{ ...store.rules[0], category: "Trasporti" }]);
  expect(next.customCategories).toEqual([]);
  expect(next.categoryCatalogVersion).toBe(3);
  next.customCategories = ["Scelta esplicita nuova"];
  expect(upgradeCategoryCatalog(next)).toBe(next);
});

it("approved compact catalogue maps all retired labels and keeps investment/rental income separate", () => {
  const aliases: Record<string, string> = {
    Affitto: "Affitto o mutuo",
    Mutuo: "Affitto o mutuo",
    Abbigliamento: "Shopping",
    "Altri acquisti e servizi": "Altre uscite",
    "Bollette e connessioni": "Bollette e abbonamenti",
    Mobilità: "Trasporti",
    "Casa e manutenzione": "Casa",
    "Salute e cura personale": "Salute",
    "Viaggi e vacanze": "Viaggi",
    "Imposte e tasse": "Tasse e commissioni",
    "Commissioni bancarie": "Tasse e commissioni",
    Assicurazioni: "Altre uscite",
    "Affitti percepiti": "Interessi, dividendi e affitti ricevuti",
    "Interessi e dividendi": "Interessi, dividendi e affitti ricevuti",
  };
  for (const [from, to] of Object.entries(aliases))
    expect(bankCategory(from)).toBe(to);
  expect(bankCategory("Regali e donazioni", "10")).toBe("Altre entrate");
  expect(bankCategory("Regali e donazioni", "-10")).toBe("Altre uscite");
  expect(canonicalCategories).toEqual(
    [...canonicalCategories].sort((a, b) => a.localeCompare(b, "it")),
  );
});
it("upgrades v2 categories once without altering amounts, directions, account balances or bank labels", () => {
  const s = emptyBilancio();
  s.categoryCatalogVersion = 2;
  s.movements = [
    {
      id: "a",
      assetId: "x",
      date: "2026-01-02",
      currency: "EUR",
      description: "Test",
      amount: "10",
      movementKind: "expense",
      category: "Regali e donazioni",
      categoryOrigin: "manual",
    },
    {
      id: "b",
      assetId: "x",
      date: "2026-01-02",
      currency: "EUR",
      description: "Test",
      amount: "100",
      movementKind: "income",
      category: "Affitti percepiti",
    },
  ];
  s.rules = [{ id: "r", contains: "Test", category: "Mutuo", kind: "expense" }];
  s.customCategories = ["Affitto", "Mutuo", "Scelta personale"];
  const copy = structuredClone(s),
    next = upgradeCategoryCatalog(s);
  expect(s).toEqual(copy);
  expect(next.movements[0]).toEqual({
    ...s.movements[0],
    category: "Altre uscite",
  });
  expect(next.movements[1].category).toBe(
    "Interessi, dividendi e affitti ricevuti",
  );
  expect(next.rules?.[0].category).toBe("Affitto o mutuo");
  expect(next.customCategories).toEqual(["Scelta personale"]);
  expect(upgradeCategoryCatalog(next)).toBe(next);
});
