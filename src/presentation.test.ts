import { it, expect } from "vitest";
import {
  categoryTitle,
  categoryDescription,
  displayDate,
  categoryAllowed,
} from "./presentation";
import { parseDisplayDate } from "./DateInput";
import { editClassification } from "./movement-categories";
import { emptyBilancio } from "./bilancio";
import { isStore } from "./validation";
import { movementCatalog } from "./movement-catalog";
import { categoryOf } from "./movement-categories";
it("formats dates without timezone shifts and round-trips short dates", () => {
  for (const iso of ["2026-01-01", "2024-02-29", "1999-12-31"])
    expect(parseDisplayDate(displayDate(iso))).toBe(iso);
  expect(parseDisplayDate("30/02/26")).toBeNull();
  expect(parseDisplayDate("29/02/25")).toBeNull();
  expect(parseDisplayDate("29/02/24")).toBe("2024-02-29");
  expect(parseDisplayDate("")).toBe("");
});
it("category presentation changes labels and descriptions, not stored identity", () => {
  const data = {
    Alimentari: {
      name: "Spesa quotidiana",
      description: "Cibo e prodotti di casa",
    },
  };
  expect(categoryTitle(data, "Alimentari")).toBe("Spesa quotidiana");
  expect(categoryDescription(data, "Alimentari")).toBe(
    "Cibo e prodotti di casa",
  );
  expect(categoryTitle({}, "constructor")).toBe("constructor");
  expect(categoryTitle({}, "Shopping")).toBe("Shopping");
  const s = { ...emptyBilancio(), categoryPresentation: data };
  expect(isStore(s)).toBe(true);
  expect(
    isStore({
      ...s,
      categoryPresentation: { Alimentari: { name: "", description: "" } },
    }),
  ).toBe(false);
});
it("removes education from catalogue and preserves movements as uncategorized", () => {
  expect(movementCatalog([], ["Istruzione"])).not.toContain("Istruzione");
  const m = {
    id: "x",
    assetId: "a",
    date: "2026-01-01",
    amount: "-7",
    currency: "EUR",
    description: "Test",
    category: "Istruzione",
  };
  expect(categoryOf(m)).toBe("Da categorizzare");
  expect(m.amount).toBe("-7");
  expect(m.category).toBe("Istruzione");
});
it("incompatible direction/category combinations are excluded and edits remain safe", () => {
  expect(categoryAllowed("Altre uscite", "income")).toBe(false);
  expect(categoryAllowed("Altre entrate", "expense")).toBe(false);
  expect(categoryAllowed("Shopping", "income")).toBe(true);
  const m = {
    id: "x",
    assetId: "a",
    date: "2026-01-01",
    amount: "7",
    currency: "EUR",
    description: "Test",
    category: "Altre uscite",
    movementKind: "expense" as const,
  };
  expect(editClassification(m, { movementKind: "income" }).category).toBe(
    "Da categorizzare",
  );
  expect(editClassification(m, { movementKind: "income" }).amount).toBe("7");
});

it("cloud v2 round-trips category presentation and only patches the manifest", async () => {
  const { recordFields, readRecordFields, recordPatch } =
    await import("./cloud-records");
  const before = emptyBilancio();
  const after = {
    ...before,
    categoryPresentation: {
      Shopping: { name: "Acquisti", description: "Vestiti e oggetti" },
    },
  };
  expect(readRecordFields(recordFields(after))).toEqual(after);
  const patch = recordPatch(before, after);
  expect(patch.paths).toEqual(["payload"]);
  expect(patch.fields.records).toBeUndefined();
});

it("new category names keep stable identities and custom names", async () => {
  const { categoryNames, canonicalCategory } =
    await import("./category-labels");
  for (const [key, label] of Object.entries(categoryNames)) {
    expect(categoryTitle({}, key)).toBe(label);
    expect(canonicalCategory(label)).toBe(key);
  }
  expect(
    categoryTitle(
      { Alimentari: { name: "La mia spesa", description: "" } },
      "Alimentari",
    ),
  ).toBe("La mia spesa");
});
