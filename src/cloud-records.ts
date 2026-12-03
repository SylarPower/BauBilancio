import type { Store } from "./model";
import { isStore } from "./validation";
export type Field = {
  stringValue?: string;
  integerValue?: string;
  mapValue?: { fields: Record<string, Field> };
};
export type Fields = Record<string, Field>;
const collections = ["assets", "movements", "imports"] as const;
// Hex field names cannot contain dots, backticks, slashes or reserved field names.
const key = (id: string) =>
  "r" +
  Array.from(new TextEncoder().encode(id), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
export function recordFields(store: Store): Fields {
  const manifest: Record<string, unknown> = { ...store };
  const records: Fields = {};
  for (const collection of collections) {
    const fields: Fields = {};
    manifest[collection] = store[collection].map((row) => row.id);
    for (const row of store[collection]) {
      const name = key(row.id);
      if (fields[name])
        throw Error("Identificativi duplicati: invio annullato.");
      fields[name] = { stringValue: JSON.stringify(row) };
    }
    records[collection] = { mapValue: { fields } };
  }
  return {
    storageVersion: { integerValue: "2" },
    payload: { stringValue: JSON.stringify(manifest) },
    records: { mapValue: { fields: records } },
  };
}
export function readRecordFields(fields: Fields): Store {
  const manifest = JSON.parse(fields.payload.stringValue!) as Record<
    string,
    unknown
  >;
  for (const collection of collections) {
    const ids = manifest[collection];
    if (!Array.isArray(ids)) throw Error("Manifest non valido");
    const map = fields.records?.mapValue?.fields?.[collection]?.mapValue;
    const records = map?.fields ?? {};
    if (!map || Object.keys(records).length !== ids.length)
      throw Error("Record mancanti");
    manifest[collection] = ids.map((id) => {
      if (typeof id !== "string") throw Error("ID non valido");
      const row = JSON.parse(records[key(id)]?.stringValue || "null");
      if (!row || row.id !== id) throw Error("Record non valido");
      return row;
    });
  }
  if (!isStore(manifest)) throw Error("Archivio non valido");
  return manifest;
}
export function recordPatch(previous: Store | undefined, next: Store) {
  const after = recordFields(next);
  if (!previous)
    return { fields: after, paths: ["storageVersion", "payload", "records"] };
  const before = recordFields(previous),
    fields: Fields = {},
    paths: string[] = [];
  if (before.payload.stringValue !== after.payload.stringValue) {
    fields.payload = after.payload;
    paths.push("payload");
  }
  const records: Fields = {};
  for (const collection of collections) {
    const old = before.records.mapValue!.fields[collection].mapValue!.fields;
    const current = after.records.mapValue!.fields[collection].mapValue!.fields;
    const changed: Fields = {};
    for (const name of new Set([
      ...Object.keys(old),
      ...Object.keys(current),
    ])) {
      if (old[name]?.stringValue === current[name]?.stringValue) continue;
      paths.push(`records.${collection}.${name}`);
      if (current[name]) changed[name] = current[name]; // A mask path absent from update deletes the field.
    }
    if (Object.keys(changed).length)
      records[collection] = { mapValue: { fields: changed } };
  }
  if (Object.keys(records).length)
    fields.records = { mapValue: { fields: records } };
  return { fields, paths };
}
