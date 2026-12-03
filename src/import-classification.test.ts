import { it, expect } from "vitest";
import { bankCategory } from "./category-labels";
import {
  suggestClassification,
  editClassification,
  standardClassification,
} from "./movement-categories";
import { classify, emptyBilancio } from "./bilancio";
import type { Movement } from "./model";
const base: Movement = {
  id: "a",
  assetId: "test",
  date: "2026-01-01",
  amount: "-7",
  currency: "EUR",
  description: "Studio Aurora sintetico",
  category: "Salute",
  categoryOrigin: "manual",
  movementKind: "expense",
};
it.each([
  ["Generi alimentari e supermercato", "Alimentari"],
  ["Abbigliamento e accessori", "Shopping"],
  ["Carburanti", "Trasporti"],
  ["Pedaggi e Telepass", "Trasporti"],
  ["Treno, aereo, nave", "Trasporti"],
  ["Cellulare", "Bollette e abbonamenti"],
  ["Cliniche", "Salute"],
  ["Spese mediche", "Salute"],
  ["Farmacia", "Salute"],
  ["Casa varie", "Casa"],
  ["Manutenzione casa ", "Casa"],
  ["Spettacoli e musei", "Tempo libero"],
  ["Divertimenti e locali", "Tempo libero"],
  ["Imposte sul reddito e tasse varie", "Tasse e commissioni"],
  ["Imposte, bolli e commissioni", "Tasse e commissioni"],
  ["Pagamento affitti", "Affitto o mutuo"],
  ["Regali ricevuti", "Altre entrate"],
  ["Prelievi", "Altre uscite"],
  ["Corsi e sport", "Tempo libero"],
  ["Associazioni", "Tempo libero"],
])("maps %s into %s without adding catalogue entries", (from, to) => {
  expect(bankCategory(from, "-7")).toBe(to);
});
it.each([
  "Cura della persona",
  "Tabaccai e simili",
  "Domiciliazioni e Utenze",
  "Addebiti vari",
  "Bonifici ricevuti",
  "Bonifici in uscita",
  "Rimborsi spese e storni",
  "Disinvestimenti, BDR e Salvadanaio",
])("keeps ambiguous %s uncategorized", (label) => {
  expect(standardClassification("Operazione sintetica", label, "-7")).toEqual({
    category: "Da categorizzare",
    movementKind: "expense",
  });
});
it("uses public merchant clues instead of misleading bank labels", () => {
  for (const merchant of [
    "Amazon",
    "AMZN",
    "AliExpress",
    "Temu",
    "Wallapop",
    "Zalando",
    "Primark",
  ])
    expect(
      standardClassification(merchant + " esempio", "Tempo libero varie", "-7")
        .category,
    ).toBe("Shopping");
  for (const merchant of ["Agoda", "Booking", "Navan", "Klook"])
    expect(
      standardClassification(
        merchant + " esempio",
        "TV, Internet, telefono",
        "-7",
      ).category,
    ).toBe("Viaggi");
  expect(
    standardClassification("Panificio esempio", "Manutenzione casa", "-7")
      .category,
  ).toBe("Alimentari");
  for (const merchant of ["BBVA", "Revolut"])
    expect(
      standardClassification(merchant + " esempio", "Addebiti vari", "-7")
        .movementKind,
    ).toBe("transfer");
  expect(
    standardClassification(
      "Emittente esempio",
      "Disinvestimenti, BDR e Salvadanaio",
      "70",
    ),
  ).toEqual({ category: "Da categorizzare", movementKind: "income" });
  expect(
    standardClassification("Subito esempio", "Bonifici ricevuti", "70")
      .category,
  ).toBe("Altre entrate");
  expect(
    standardClassification("UNISALUTE esempio", "Bonifici ricevuti", "7"),
  ).toEqual({ category: "Salute", movementKind: "expense" });
});
it("learns the latest saved correction rather than a majority of older choices, scoped by account", () => {
  const old = { ...base, classificationUpdatedAt: "2026-01-01T10:00:00.000Z" },
    latest = editClassification(
      { ...base, id: "new" },
      { category: "Shopping" },
    );
  const history = [old, { ...old, id: "b" }, { ...old, id: "c" }, latest];
  expect(
    suggestClassification(
      base.description,
      "Cura della persona",
      "-9",
      "test",
      history,
    ).category,
  ).toBe("Shopping");
  expect(
    suggestClassification(
      base.description,
      "Cura della persona",
      "-9",
      "other",
      history,
    ).category,
  ).toBe("Da categorizzare");
  expect(latest.classificationUpdatedAt).toBeTruthy();
  const s = emptyBilancio();
  s.movements = history;
  s.rules = [
    { id: "r", contains: "Studio Aurora", category: "Salute", kind: "expense" },
  ];
  expect(classify(s, { ...base, id: "future" }).category).toBe("Shopping");
});
it("keeps merchant corrections above defaults, without using category-only or processor-only learning", () => {
  const history = [
    { ...base, description: "Amazon esempio", category: "Casa" },
  ];
  expect(
    suggestClassification(
      "Amazon esempio",
      "Addebiti vari",
      "-9",
      "test",
      history,
    ).category,
  ).toBe("Casa");
  expect(
    suggestClassification(
      "Studio Diverso sintetico",
      "Cura della persona",
      "-9",
      "test",
      [base],
    ).category,
  ).toBe("Da categorizzare");
  const op =
    "Addebito diretto disposto a favore di PayPal Europe S.a.r.l. et Cie S.C.A MANDATO TEST123";
  expect(
    suggestClassification(op, "Domiciliazioni e Utenze", "-9", "test", [
      { ...base, description: op, category: "Shopping" },
    ]).category,
  ).toBe("Da categorizzare");
});
it("learns refund direction only for the same signed direction", () => {
  const refund = {
    ...base,
    amount: "7",
    description: "Clinica Aurora sintetica",
    category: "Salute",
  };
  expect(
    suggestClassification(
      refund.description,
      "Rimborsi spese e storni",
      "9",
      "test",
      [refund],
    ).movementKind,
  ).toBe("expense");
  expect(
    suggestClassification(
      refund.description,
      "Rimborsi spese e storni",
      "-9",
      "test",
      [{ ...refund, movementKind: "income" }],
    ).movementKind,
  ).toBe("expense");
});

it("uses subscriptions only with explicit subscription evidence, and maps hi-tech to shopping", () => {
  for (const label of ["Corsi e sport", "Associazioni"]) {
    expect(
      standardClassification("Ingresso attività esempio", label, "-7").category,
    ).toBe("Tempo libero");
    expect(
      standardClassification("Abbonamento palestra esempio", label, "-7")
        .category,
    ).toBe("Bollette e abbonamenti");
  }
  expect(bankCategory("Hi-tech e informatica", "-7")).toBe("Shopping");
});

it("recognizes Trade Republic transfers and TooGoodToGo groceries with whole-word matching", () => {
  for (const name of ["Trade Republic", "TRADE REPUBLIC", "Trade   Republic"]) {
    for (const amount of ["-25", "25"])
      expect(
        standardClassification(
          `Bonifico ${name} esempio`,
          "Bonifici ricevuti",
          amount,
        ),
      ).toEqual({ category: "Trasferimenti", movementKind: "transfer" });
  }
  for (const name of ["Toogoodtogo", "TOOGOODTOGO", "Too Good To Go"])
    expect(
      standardClassification(
        `Pagamento ${name} esempio`,
        "Addebiti vari",
        "-7",
      ),
    ).toEqual({ category: "Alimentari", movementKind: "expense" });
  expect(
    standardClassification("Nottoogoodtogo esempio", "Addebiti vari", "-7")
      .category,
  ).toBe("Da categorizzare");
  expect(
    standardClassification("Trade Republican esempio", "Addebiti vari", "-7")
      .category,
  ).toBe("Da categorizzare");
});

it("classifies bills as home while keeping subscriptions separate", () => {
  expect(
    standardClassification("Bolletta energia elettrica", "Addebiti vari", "-60")
      .category,
  ).toBe("Casa");
  expect(
    standardClassification("Pagamento sintetico", "Utenze", "-60").category,
  ).toBe("Casa");
  expect(
    standardClassification("Abbonamento palestra", "Corsi e sport", "-20")
      .category,
  ).toBe("Bollette e abbonamenti");
  expect(
    standardClassification("Studio sintetico", "Cura della persona", "-20")
      .category,
  ).toBe("Da categorizzare");
});
