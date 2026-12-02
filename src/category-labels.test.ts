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
