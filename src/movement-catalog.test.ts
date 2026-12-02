import { it, expect } from "vitest";
import { movementCatalog } from "./movement-catalog";
it("includes default categories and preserves unique bank/legacy/custom categories", () => {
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
    catalog = movementCatalog(input);
  expect(catalog).toContain("Alimentari");
  expect(catalog).toContain("Etichetta storica");
  expect(catalog).toContain("Categoria personalizzata");
  expect(catalog.filter((c) => c === "Casa")).toHaveLength(1);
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
  expect(defaultMovementCategories).not.toContain("Tempo libero e varie");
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
      category: "Tempo libero e varie",
      movementKind: "expense",
      importId: "synthetic",
      bank: {
        operation: "Sintetico",
        details: "Test",
        account: "TEST",
        status: "CONTABILIZZATO",
        category: "Tempo libero e varie",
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
  s.customCategories = ["Tempo libero e varie"];
  s.rules = [
    {
      id: "r",
      contains: "test",
      category: "Tempo libero e varie",
      kind: "expense",
    },
  ];
  const original = structuredClone(s),
    next = consolidateCategory(s, "Tempo libero e varie", "Tempo libero");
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
  expect(next.customCategories).not.toContain("Tempo libero e varie");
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
