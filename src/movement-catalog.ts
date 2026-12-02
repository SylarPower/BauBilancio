import type { Movement } from "./model";
import { categoryOf } from "./movement-categories";
export { canonicalCategories as defaultMovementCategories } from "./category-labels";
import {
  canonicalCategories as defaultMovementCategories,
  canonicalCategory,
} from "./category-labels";
/** Preserve bank and legacy labels; opening the menu never reclassifies history. */
export function movementCatalog(movements: Movement[]) {
  return [
    ...new Set([...defaultMovementCategories, ...movements.map(categoryOf)]),
  ].sort((a, b) => a.localeCompare(b, "it"));
}

/** Exact user-confirmed consolidation; raw bank metadata and cash flows are untouched. */
export function consolidateCategory(
  store: import("./model").Store,
  source: string,
  target: string,
) {
  if (!source.trim() || !target.trim() || source === target)
    throw Error("Scegli due categorie diverse.");
  source = canonicalCategory(source);
  target = canonicalCategory(target);
  if (source === "Trasferimenti")
    throw Error(
      "Per riclassificare trasferimenti usa la categoria nel registro; le coppie collegate restano protette.",
    );
  if (source === target) throw Error("Le categorie sono già equivalenti.");
  if (
    store.movements.some((m) => categoryOf(m) === source && m.transferId) &&
    target !== "Trasferimenti"
  )
    throw Error(
      "I trasferimenti collegati devono restare nella categoria Trasferimenti.",
    );
  const next = structuredClone(store);
  next.movements = next.movements.map((m) =>
    categoryOf(m) === source
      ? {
          ...m,
          category: target,
          categoryOrigin: "manual",
          manualEdited: !!m.importId,
        }
      : m,
  );
  next.rules = (next.rules || []).map((r) =>
    canonicalCategory(r.category) === source ? { ...r, category: target } : r,
  );
  next.customCategories = [
    ...new Set([
      ...(next.customCategories || []).filter(
        (c) => canonicalCategory(c) !== source,
      ),
      target,
    ]),
  ];
  return next;
}
export const categoryHelp = [
  [
    "Affitto",
    "Canone di locazione pagato. Un affitto ricevuto è invece un’entrata: Affitti percepiti.",
  ],
  [
    "Mutuo",
    "Intera rata pagata, capitale e interessi: uscita di cassa, non trasferimento.",
  ],
  ["Casa e manutenzione", "Condominio, riparazioni e manutenzione."],
  ["Utenze", "Luce, gas, acqua, telefono e internet."],
  ["Tempo libero", "Cinema, eventi, hobby e intrattenimento."],
  ["Altro", "Operazione riconosciuta che non rientra nelle altre categorie."],
  [
    "Da categorizzare",
    "Categoria ancora da assegnare; non significa necessariamente tipo Da verificare.",
  ],
];
