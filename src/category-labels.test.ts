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
    expect(bankCategory(label)).toBe("Mobilità");
  for (const label of [
    "Shopping",
    "Famiglia",
    "Abbonamenti",
    "Rimborsi",
    "Imposte e commissioni",
    "Qualcosa di nuovo",
  ])
    expect(bankCategory(label)).toBe("Da categorizzare");
  expect(new Set(canonicalCategories).size).toBe(canonicalCategories.length);
  expect(movementCatalog([])).toHaveLength(24);
  expect(
    movementCatalog([], ["Trasporti", "Auto"]).filter((c) => c === "Mobilità"),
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
    category: "Mobilità",
  });
  expect(next.rules).toEqual([{ ...store.rules[0], category: "Mobilità" }]);
  expect(next.customCategories).toEqual([]);
  expect(next.categoryCatalogVersion).toBe(2);
  next.customCategories = ["Scelta esplicita nuova"];
  expect(upgradeCategoryCatalog(next)).toBe(next);
});
