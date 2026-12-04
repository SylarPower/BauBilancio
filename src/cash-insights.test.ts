import { it, expect } from "vitest";
import { cashInsights } from "./cash-insights";
import type { Movement } from "./model";
const row = (
  id: string,
  amount: string,
  date: string,
  kind: Movement["movementKind"] = "expense",
  category = "Alimentari",
): Movement => ({
  id,
  amount,
  date,
  movementKind: kind,
  category,
  assetId: "a",
  currency: "EUR",
  description: id,
});
it("compares cashflow, excludes transfers, deducts refunds and excludes partial months", () => {
  const rows = [
    row("a", "-100", "2026-01-02"),
    row("b", "20", "2026-01-03"),
    row("c", "1000", "2026-01-04", "income", "Stipendi e pensioni"),
    row("d", "-200", "2026-02-03"),
    row("e", "100", "2026-02-04", "income"),
    row("f", "99999", "2026-02-05", "transfer", "Trasferimenti"),
    row("g", "-999", "2026-03-01"),
  ];
  const s = cashInsights(rows, "2026-01-01", "2026-03-15");
  expect(s.ranked.map((m) => m.month)).toEqual(["2026-02", "2026-01"]);
  expect(s.ranked[1].cashflow.toString()).toBe("920");
  expect(s.ranked[0].cashflow.toString()).toBe("-100");
  expect(s.top![1].toString()).toBe("1279");
  expect(s.count).toBe(6);
});
it("detects unusually large debit amounts only with enough observations", () => {
  const rows = ["-10", "-10", "-20", "-20", "-200"].map((amount, i) =>
    row(String(i), amount, "2026-02-02"),
  );
  expect(
    cashInsights(rows, "2026-02-01", "2026-02-28").anomalies.map(
      (m) => m.amount,
    ),
  ).toEqual(["-200"]);
  expect(
    cashInsights(rows.slice(1), "2026-02-01", "2026-02-28").anomalies,
  ).toEqual([]);
});
it("does not invent empty months or a positive expense after refunds", () => {
  const s = cashInsights(
    [row("refund", "50", "2026-02-02")],
    "2025-01-01",
    "2026-02-28",
  );
  expect(s.months).toHaveLength(1);
  expect(s.top).toBeUndefined();
  expect(cashInsights([], "2026-02-01", "2026-02-28").ranked).toEqual([]);
});
