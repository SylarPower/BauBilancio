import { it, expect } from "vitest";
import {
  emptyBilancio,
  newAccount,
  accountBalance,
  internalTransfer,
  classify,
} from "./bilancio";
import { isStore } from "./validation";
import { applyFideuram, previewFideuram, type BankRow } from "./fideuram";
import type { Movement } from "./model";
function fixture() {
  const s = emptyBilancio();
  s.assets = [
    newAccount("Uno", "Fideuram", "EUR", "1000", "2025-01-10"),
    newAccount("Due", "Trade Republic", "EUR", "200", "2025-01-10"),
  ];
  return s;
}
function m(assetId: string, date: string, amount: string): Movement {
  return {
    id: crypto.randomUUID(),
    assetId,
    date,
    amount,
    currency: "EUR",
    description: "Esempio",
    movementKind: "expense",
  };
}
it("balance includes only dates strictly after end-of-day opening and uses Decimal", () => {
  const s = fixture(),
    a = s.assets[0];
  s.movements = [
    m(a.id, "2025-01-09", "999"),
    m(a.id, "2025-01-10", "100"),
    m(a.id, "2025-01-11", "-10.10"),
    m(a.id, "2025-01-12", "0.20"),
  ];
  expect(accountBalance(s, a, "2025-01-12")?.toString()).toBe("990.1");
  expect(accountBalance(s, a, "2025-01-09")).toBeNull();
  delete a.details.openingAmount;
  expect(accountBalance(s, a)).toBeNull();
});
it("accepts negative openings; rejects invalid opening date or nonfinite number", () => {
  expect(
    newAccount("x", "", "EUR", "-10", "2025-01-01").details.openingAmount,
  ).toBe("-10");
  expect(() => newAccount("x", "", "EUR", "1", "2025-02-30")).toThrow();
  expect(() => newAccount("x", "", "EUR", "NaN", "2025-01-01")).toThrow();
});
it("new schema and transfer pair are valid; broken pairs or currencies are rejected", () => {
  const s = fixture(),
    next = internalTransfer(
      s,
      s.assets[0].id,
      s.assets[1].id,
      "50",
      "2025-01-11",
    );
  expect(isStore(next)).toBe(true);
  expect(accountBalance(next, next.assets[0])?.toString()).toBe("950");
  expect(accountBalance(next, next.assets[1])?.toString()).toBe("250");
  expect(s.movements).toHaveLength(0);
  next.movements.pop();
  expect(isStore(next)).toBe(false);
});
it("different-currency transfer rejected; no conversion invented", () => {
  const s = fixture();
  s.assets[1].details.currency = "USD";
  expect(() =>
    internalTransfer(s, s.assets[0].id, s.assets[1].id, "50", "2025-01-11"),
  ).toThrow("valuta");
});
it("rules scope by account and abstain on contradiction", () => {
  const s = fixture(),
    movement = m(s.assets[0].id, "2025-01-11", "-12");
  movement.description = "FARMACIA CITTÀ";
  s.rules = [
    {
      id: "r",
      contains: "farmacia citta",
      category: "Salute",
      kind: "expense",
      accountId: s.assets[0].id,
    },
  ];
  expect(classify(s, movement).category).toBe("Salute");
  s.rules.push({
    id: "r2",
    contains: "farmacia",
    category: "Altro",
    kind: "expense",
  });
  expect(classify(s, movement).movementKind).toBe("expense");
});
const row: BankRow = {
  row: 1,
  date: "2025-01-11",
  amount: "-12",
  currency: "EUR",
  operation: "Acquisto test",
  details: "Esempio sintetico",
  account: "TEST",
  status: "CONTABILIZZATO",
  category: "Shopping",
  error: "",
};
it("manual bank edits require explicit per-row choice, keep or overwrite, also in replacement", async () => {
  const s = fixture(),
    a = s.assets[0];
  const p = await previewFideuram([row], "TEST", a.id, s);
  const imported = applyFideuram(s, p, a.id, "merge", false, "one");
  const edited = imported.movements[0];
  edited.amount = "-14";
  edited.description = "Manuale";
  edited.manualEdited = true;
  edited.categoryOrigin = "manual";
  edited.category = "Altro";
  const p2 = await previewFideuram([row], "TEST", a.id, imported);
  expect(p2[0].action).toBe("conflict");
  expect(() =>
    applyFideuram(imported, p2, a.id, "merge", false, "two"),
  ).toThrow("conflitto");
  const keep = applyFideuram(imported, p2, a.id, "merge", false, "two", {
    [p2[0].id]: "keep",
  });
  expect(keep.movements[0].amount).toBe("-14");
  const overwrite = applyFideuram(imported, p2, a.id, "merge", false, "two", {
    [p2[0].id]: "overwrite",
  });
  expect(overwrite.movements[0].amount).toBe("-12");
  expect(overwrite.movements[0].manualEdited).toBe(false);
  expect(overwrite.movements).toHaveLength(1);
  const replaced = applyFideuram(imported, p2, a.id, "replace", false, "two", {
    [p2[0].id]: "keep",
  });
  expect(replaced.movements[0].description).toBe("Manuale");
  expect(isStore(replaced)).toBe(true);
});
it("replace refuses linked transfers rather than corrupting other accounts", async () => {
  const s = fixture(),
    linked = internalTransfer(
      s,
      s.assets[0].id,
      s.assets[1].id,
      "10",
      "2025-01-11",
    );
  const p = await previewFideuram(
    [row],
    "TEST",
    s.assets[0].id,
    linked,
    "replace",
  );
  expect(() =>
    applyFideuram(linked, p, s.assets[0].id, "replace", false, "test"),
  ).toThrow("collegati");
});
it("wrong currency excluded from destination account", async () => {
  const s = fixture();
  const p = await previewFideuram(
    [{ ...row, currency: "USD" }],
    "TEST",
    s.assets[0].id,
    s,
  );
  expect(p[0].error).toContain("Valuta");
});
it("rules also classify new imported rows without changing amount or balance baseline", async () => {
  const s = fixture();
  s.rules = [
    {
      id: "r",
      contains: "esempio sintetico",
      category: "Casa",
      kind: "expense",
    },
  ];
  const p = await previewFideuram([row], "TEST", s.assets[0].id, s);
  const next = applyFideuram(s, p, s.assets[0].id, "merge", false, "test");
  expect(next.movements[0].category).toBe("Casa");
  expect(next.assets).toEqual(s.assets);
});

import { periodAccountBalance } from "./bilancio";
it("period balance includes opening and all signed movements through end date independent of categories and period start", () => {
  const s = fixture();
  s.movements = [
    m(s.assets[0].id, "2025-01-11", "-10.10"),
    m(s.assets[0].id, "2025-01-12", "0.20"),
    m(s.assets[0].id, "2025-02-01", "999"),
  ];
  expect(
    periodAccountBalance(
      s,
      "2025-01-12",
      "EUR",
      s.assets[0].id,
    ).value?.toString(),
  ).toBe("990.1");
  expect(periodAccountBalance(s, "2025-01-12", "EUR").value?.toString()).toBe(
    "1190.1",
  );
  expect(periodAccountBalance(s, "2025-01-09", "EUR").value).toBeNull();
  expect(periodAccountBalance(s, "2025-01-12", "USD").value).toBeNull();
});
it("period balance never reports a misleading partial total when any selected account has no opening balance", () => {
  const s = fixture();
  delete s.assets[1].details.openingAmount;
  expect(periodAccountBalance(s, "2025-01-12", "EUR")).toMatchObject({
    accounts: 2,
    missing: 1,
    value: null,
  });
  expect(
    periodAccountBalance(
      s,
      "2025-01-12",
      "EUR",
      s.assets[0].id,
    ).value?.toString(),
  ).toBe("1000");
});
it("period balance includes transfers for each account and cancels internal transfer in all-account total", () => {
  const s = fixture(),
    next = internalTransfer(
      s,
      s.assets[0].id,
      s.assets[1].id,
      "50",
      "2025-01-11",
    );
  expect(
    periodAccountBalance(
      next,
      "2025-01-12",
      "EUR",
      s.assets[0].id,
    ).value?.toString(),
  ).toBe("950");
  expect(
    periodAccountBalance(next, "2025-01-12", "EUR").value?.toString(),
  ).toBe("1200");
});
