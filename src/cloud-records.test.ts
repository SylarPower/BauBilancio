import { it, expect } from "vitest";
import {
  recordFields,
  recordPatch,
  readRecordFields,
  type Fields,
} from "./cloud-records";
import { emptyBilancio, newAccount } from "./bilancio";
const sample = () => {
  const s = emptyBilancio();
  s.assets = [newAccount("Test", "", "EUR", "", "")];
  s.movements = Array.from({ length: 300 }, (_, i) => ({
    id: `m.${i}/à`,
    assetId: s.assets[0].id,
    date: "2026-02-10",
    amount: "-7",
    currency: "EUR",
    description: `Synthetic ${i}`,
    movementKind: "expense",
    category: "Alimentari",
  }));
  return s;
};
function apply(fields: Fields, patch: ReturnType<typeof recordPatch>) {
  const result = structuredClone(fields);
  for (const path of patch.paths) {
    const parts = path.split(".");
    let target: Fields = result,
      source: Fields | undefined = patch.fields;
    for (const part of parts.slice(0, -1)) {
      target[part] ??= { mapValue: { fields: {} } };
      target = target[part].mapValue!.fields;
      source = source?.[part]?.mapValue?.fields;
    }
    const last = parts.at(-1)!;
    if (source?.[last]) target[last] = source[last];
    else delete target[last];
  }
  return result;
}
it("round trips metadata, record order, Unicode IDs, raw banking data and empty maps", () => {
  const s = sample();
  expect(readRecordFields(recordFields(s))).toEqual(s);
  expect(readRecordFields(recordFields(emptyBilancio()))).toEqual(
    emptyBilancio(),
  );
});
it("one category correction sends only that record, not manifest or other records", () => {
  const s = sample(),
    next = structuredClone(s);
  next.movements[1].category = "Shopping";
  const patch = recordPatch(s, next);
  expect(patch.paths).toHaveLength(1);
  expect(patch.paths[0]).toMatch(/^records.movements.r[0-9a-f]+$/);
  expect(patch.fields.payload).toBeUndefined();
  expect(JSON.stringify(patch).length).toBeLessThan(
    JSON.stringify(recordFields(next)).length / 50,
  );
  expect(readRecordFields(apply(recordFields(s), patch))).toEqual(next);
});
it("add/delete/reorder and metadata updates reconstruct exact archive atomically", () => {
  const s = sample(),
    next = structuredClone(s);
  next.movements.splice(1, 1);
  next.movements.reverse();
  next.movements.push({ ...s.movements[0], id: "added" });
  next.customCategories = ["Custom"];
  const patch = recordPatch(s, next);
  expect(patch.paths).toContain("payload");
  expect(readRecordFields(apply(recordFields(s), patch))).toEqual(next);
});
it("reset deletes old records rather than leaving hidden financial history", () => {
  const s = sample(),
    next = emptyBilancio();
  const fields = apply(recordFields(s), recordPatch(s, next));
  expect(readRecordFields(fields)).toEqual(next);
  expect(fields.records.mapValue!.fields.movements.mapValue!.fields).toEqual(
    {},
  );
});
it("no-op has no paths and initial migration writes complete versioned snapshot", () => {
  const s = sample();
  expect(recordPatch(s, s).paths).toEqual([]);
  expect(recordPatch(undefined, s).paths).toEqual([
    "storageVersion",
    "payload",
    "records",
  ]);
});
it("duplicate IDs or inconsistent record manifest are rejected", () => {
  const s = sample();
  s.movements.push(s.movements[0]);
  expect(() => recordFields(s)).toThrow("duplicati");
  const fields = recordFields(sample());
  delete fields.records.mapValue!.fields.movements.mapValue!.fields[
    Object.keys(fields.records.mapValue!.fields.movements.mapValue!.fields)[0]
  ];
  expect(() => readRecordFields(fields)).toThrow();
});

it("accepts Firestore empty map wire representation without fields", () => {
  const s = emptyBilancio(),
    fields = recordFields(s);
  for (const collection of ["assets", "movements", "imports"])
    fields.records.mapValue!.fields[collection] = { mapValue: {} as any };
  expect(readRecordFields(fields)).toEqual(s);
});
