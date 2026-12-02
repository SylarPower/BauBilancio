import type { Movement } from "./model";
import { categoryOf, automaticKind } from "./movement-categories";
export { canonicalCategories as defaultMovementCategories } from "./category-labels";
import {
  canonicalCategories as defaultMovementCategories,
  canonicalCategory,
  bankCategory,
} from "./category-labels";
/** Only defaults and explicitly created categories populate selection menus. */
export function movementCatalog(
  _movements: Movement[],
  customCategories: string[] = [],
) {
  return [
    ...new Set([
      ...defaultMovementCategories,
      ...customCategories.map((c) => canonicalCategory(c)),
    ]),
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
  ["Affitto o mutuo", "Canone di affitto o intera rata del mutuo pagati."],
  ["Alimentari", "Supermercato e prodotti quotidiani per la casa."],
  ["Altre entrate", "Entrate occasionali e regali ricevuti."],
  ["Altre uscite", "Servizi, regali fatti, assicurazioni e altre uscite."],
  ["Animali", "Veterinario, alimentazione e accessori."],
  [
    "Bollette e abbonamenti",
    "Utenze e tutti gli abbonamenti ricorrenti, anche intrattenimento e palestra.",
  ],
  [
    "Casa",
    "Condominio, manutenzione e arredi, esclusi affitto/mutuo e bollette.",
  ],
  ["Da categorizzare", "Categoria da assegnare, già inclusa nei totali."],
  [
    "Interessi, dividendi e affitti ricevuti",
    "Rendite e canoni di locazione ricevuti.",
  ],
  ["Istruzione", "Scuola, università, corsi e materiale didattico."],
  ["Ristoranti e bar", "Pasti fuori, bar e consegne a domicilio."],
  ["Salute", "Visite, farmaci, dentista e cura personale."],
  ["Shopping", "Abbigliamento, accessori e acquisti personali."],
  ["Stipendi e pensioni", "Retribuzioni e pensioni."],
  ["Tasse e commissioni", "Imposte e costi bancari."],
  [
    "Tempo libero",
    "Sport, eventi e hobby; gli abbonamenti vanno in Bollette e abbonamenti.",
  ],
  ["Trasferimenti", "Passaggi tra propri conti, esclusi da entrate e uscite."],
  ["Trasporti", "Auto, carburante, mezzi, taxi, noleggi e parcheggi."],
  ["Viaggi", "Trasporto, soggiorni e attività di una vacanza."],
];

/** Approved catalogue replacement. No network writes on read; persisted with the next explicit save.
 * Amounts, dates, balances, transfer links, signed/manual directions and raw bank metadata remain intact.
 */
export function upgradeCategoryCatalog(store: import("./model").Store) {
  if (store.bilancioVersion !== 1) return store;
  if (
    store.movements.some((m) => m.movementKind === "review") ||
    store.rules?.some((r) => r.kind === "review")
  ) {
    store = structuredClone(store);
    store.movements = store.movements.map((m) =>
      m.movementKind === "review"
        ? {
            ...m,
            movementKind: automaticKind(
              m.amount,
              m.transferId ? "Trasferimenti" : m.category,
            ),
            category:
              m.transferId || m.category === "Trasferimenti"
                ? "Trasferimenti"
                : "Da categorizzare",
          }
        : m,
    );
    store.rules = store.rules?.filter((r) => r.kind !== "review");
  }
  if (store.categoryCatalogVersion === 3) return store;
  if (store.categoryCatalogVersion === 2) {
    const next = structuredClone(store);
    next.categoryCatalogVersion = 3;
    next.movements = next.movements.map((m) => ({
      ...m,
      category:
        m.transferId || m.movementKind === "transfer"
          ? "Trasferimenti"
          : canonicalCategory(
              m.category || m.bank?.category || "",
              m.movementKind === "expense"
                ? "-1"
                : m.movementKind === "income"
                  ? "1"
                  : m.amount,
            ),
    }));
    next.rules = next.rules?.map((r) => ({
      ...r,
      category: canonicalCategory(r.category, r.kind === "income" ? "1" : "-1"),
    }));
    next.customCategories = [
      ...new Set(
        (next.customCategories || []).map((c) => canonicalCategory(c)),
      ),
    ].filter((c) => !defaultMovementCategories.includes(c));
    return next;
  }
  const next = structuredClone(store);
  next.categoryCatalogVersion = 3;
  next.customCategories = [];
  next.movements = next.movements.map((m) => ({
    ...m,
    category:
      m.transferId || m.movementKind === "transfer"
        ? "Trasferimenti"
        : bankCategory(m.category || m.bank?.category || "", m.amount),
  }));
  next.rules = (next.rules || []).flatMap((r) => {
    const category = bankCategory(r.category, r.kind === "income" ? "1" : "-1");
    return category === "Da categorizzare" ? [] : [{ ...r, category }];
  });
  return next;
}
