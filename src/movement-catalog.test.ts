import { it, expect } from "vitest";
import { movementCatalog } from "./movement-catalog";
it("only defaults and explicitly registered custom categories enter menus", () => {
  const base = {
    id: "x",
    assetId: "test",
    date: "2025-01-01",
    amount: "-1",
    currency: "EUR",
    description: "Categoria Fideuram: Etichetta storica",
  };
  const input = [
    base,
    { ...base, id: "y", category: "Categoria personalizzata" },
    { ...base, id: "z", category: "Casa" },
  ];
  const copy = structuredClone(input),
    catalog = movementCatalog(input, ["Categoria personalizzata"]);
  expect(catalog).toContain("Alimentari");
  expect(catalog).not.toContain("Etichetta storica");
  expect(catalog).toContain("Categoria personalizzata");
  expect(catalog.filter((c) => c === "Casa e manutenzione")).toHaveLength(1);
  expect(input).toEqual(copy);
});

import {
  consolidateCategory,
  defaultMovementCategories,
} from "./movement-catalog";
import { emptyBilancio, newAccount } from "./bilancio";
import { signExplanation, movementSummary } from "./movement-categories";
it("separates rent mortgage and maintenance without discarding historical labels", () => {
  expect(defaultMovementCategories).toEqual(
    expect.arrayContaining([
      "Affitto",
      "Mutuo",
      "Casa e manutenzione",
      "Affitti percepiti",
      "Tempo libero",
    ]),
  );
  expect(defaultMovementCategories).not.toContain("Casa");
  expect(defaultMovementCategories).not.toContain("Svago storico");
});
it("explicit consolidation preserves raw bank metadata, signs and untouched records and updates rules", () => {
  const s = emptyBilancio();
  s.assets = [newAccount("Test", "", "EUR", "", "")];
  s.movements = [
    {
      id: "x",
      assetId: s.assets[0].id,
      date: "2025-01-01",
      amount: "-12",
      currency: "EUR",
      description: "Sintetico",
      category: "Svago storico",
      movementKind: "expense",
      importId: "synthetic",
      bank: {
        operation: "Sintetico",
        details: "Test",
        account: "TEST",
        status: "CONTABILIZZATO",
        category: "Svago storico",
        provider: "fideuram",
      },
    },
    {
      id: "y",
      assetId: s.assets[0].id,
      date: "2025-01-02",
      amount: "-15",
      currency: "EUR",
      description: "Altro sintetico",
      category: "Mutuo",
      movementKind: "expense",
    },
  ];
  s.customCategories = ["Svago storico"];
  s.rules = [
    {
      id: "r",
      contains: "test",
      category: "Svago storico",
      kind: "expense",
    },
  ];
  const original = structuredClone(s),
    next = consolidateCategory(s, "Svago storico", "Tempo libero");
  expect(s).toEqual(original);
  expect(next.movements[0].bank).toEqual(s.movements[0].bank);
  expect(next.movements[0]).toMatchObject({
    category: "Tempo libero",
    amount: "-12",
    movementKind: "expense",
    manualEdited: true,
    categoryOrigin: "manual",
  });
  expect(next.movements[1]).toEqual(s.movements[1]);
  expect(next.rules?.[0].category).toBe("Tempo libero");
  expect(next.customCategories).not.toContain("Svago storico");
  expect(() => consolidateCategory(s, "Mutuo", "Mutuo")).toThrow();
});
it("opposite signs are explained as reversals and net totals remain correct", () => {
  expect(signExplanation("expense", "25")).toContain("Rimborso");
  expect(signExplanation("income", "-10")).toContain("Storno");
  expect(signExplanation("expense", "-25")).toBe("");
  expect(signExplanation("income", "10")).toBe("");
  const base = {
    assetId: "a",
    currency: "EUR",
    date: "2025-01-01",
    description: "Sintetico",
  };
  const summary = movementSummary([
    { ...base, id: "1", amount: "-100", movementKind: "expense" },
    { ...base, id: "2", amount: "25", movementKind: "expense" },
    { ...base, id: "3", amount: "300", movementKind: "income" },
    { ...base, id: "4", amount: "-10", movementKind: "income" },
  ]);
  expect(summary.expense.toString()).toBe("75");
  expect(summary.income.toString()).toBe("290");
  expect(summary.balance.toString()).toBe("215");
});

import { canonicalCategory } from "./category-labels";
import {
  categoryOf,
  kindOf,
  directionOf,
  editClassification,
} from "./movement-categories";
it("known aliases share one identity in menus and totals without mutating bank labels", () => {
  const m = {
    id: "x",
    assetId: "a",
    date: "2025-01-01",
    amount: "-25",
    currency: "EUR",
    description: "Test",
    category: "Viaggi e vacanze",
    movementKind: "expense" as const,
  };
  expect(canonicalCategory("  VIAGGI E VACANZE ")).toBe("Viaggi e vacanze");
  expect(canonicalCategory("Tempo libero e varie")).toBe("Tempo libero");
  expect(
    movementCatalog([m, { ...m, id: "y", category: "Viaggi" }]).filter((c) =>
      c.startsWith("Viaggi"),
    ),
  ).toEqual(["Viaggi e vacanze"]);
  expect(categoryOf(m)).toBe("Viaggi e vacanze");
  expect(m.category).toBe("Viaggi e vacanze");
  expect(
    movementSummary([
      m,
      { ...m, id: "y", category: "Viaggi" },
    ]).categories[0][1].toString(),
  ).toBe("50");
});
it("transfer category excludes flows independently of income/expense direction, and can be reclassified", () => {
  const m = {
    id: "x",
    assetId: "a",
    date: "2025-01-01",
    amount: "-25",
    currency: "EUR",
    description: "Test",
    category: "Trasferimenti",
    movementKind: "expense" as const,
  };
  expect(kindOf(m)).toBe("transfer");
  expect(directionOf(m)).toBe("expense");
  expect(movementSummary([m]).expense.toString()).toBe("0");
  const legacy = { ...m, category: "Altro", movementKind: "transfer" as const };
  expect(categoryOf(legacy)).toBe("Trasferimenti");
  const edited = editClassification(legacy, { category: "Viaggi" });
  expect(kindOf(edited)).toBe("expense");
  expect(categoryOf(edited)).toBe("Viaggi e vacanze");
  const linked = editClassification(
    { ...legacy, transferId: "pair" },
    { category: "Viaggi", movementKind: "expense" },
  );
  expect(categoryOf(linked)).toBe("Trasferimenti");
  expect(linked.movementKind).toBe("transfer");
});
