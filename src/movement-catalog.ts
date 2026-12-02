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
      ...customCategories.map(canonicalCategory),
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
  [
    "Affitto",
    "Canone di locazione pagato. I canoni ricevuti vanno in Affitti percepiti.",
  ],
  ["Mutuo", "Intera rata pagata, capitale e interessi: uscita di cassa."],
  ["Alimentari", "Supermercato, alimentari e prodotti quotidiani per la casa."],
  ["Ristoranti e bar", "Pasti fuori, bar e consegne a domicilio."],
  [
    "Casa e manutenzione",
    "Condominio, riparazioni, mobili ed elettrodomestici.",
  ],
  ["Bollette e connessioni", "Energia, acqua, gas, telefono e internet."],
  [
    "Mobilità",
    "Auto, carburante, mezzi pubblici, taxi, noleggi, pedaggi e parcheggi. Per una vacanza usa Viaggi e vacanze.",
  ],
  [
    "Salute e cura personale",
    "Visite, farmaci, dentista, igiene e cura della persona.",
  ],
  ["Abbigliamento", "Vestiti, scarpe e accessori."],
  [
    "Tempo libero",
    "Sport, palestra, cinema, hobby, giochi e servizi di intrattenimento.",
  ],
  ["Viaggi e vacanze", "Trasporto, soggiorno e attività durante una vacanza."],
  ["Istruzione", "Scuola, università, corsi e materiale didattico."],
  ["Animali", "Veterinario, alimentazione e accessori."],
  [
    "Assicurazioni",
    "Polizze auto, casa e altre coperture. Non duplicare costi già inclusi nella rata del mutuo.",
  ],
  ["Imposte e tasse", "Tributi, bolli e altre imposte."],
  ["Commissioni bancarie", "Costi del conto, delle carte e delle operazioni."],
  ["Stipendi e pensioni", "Retribuzioni e pensioni ricevute."],
  ["Affitti percepiti", "Canoni di locazione ricevuti."],
  ["Interessi e dividendi", "Interessi e dividendi accreditati."],
  [
    "Altre entrate",
    "Entrate non riconducibili alle precedenti, come compensi occasionali.",
  ],
  [
    "Regali e donazioni",
    "Regali ricevuti o effettuati; il tipo distingue Entrata e Uscita.",
  ],
  [
    "Altri acquisti e servizi",
    "Acquisti e servizi non riconducibili alle categorie specifiche.",
  ],
  [
    "Trasferimenti",
    "Passaggi tra propri conti: nei saldi, esclusi da entrate e uscite.",
  ],
  [
    "Da categorizzare",
    "Categoria ancora da assegnare: il tipo continua a seguire il segno.",
  ],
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
  if (store.categoryCatalogVersion === 2) return store;
  const next = structuredClone(store);
  next.categoryCatalogVersion = 2;
  next.customCategories = [];
  next.movements = next.movements.map((m) => ({
    ...m,
    category:
      m.transferId || m.movementKind === "transfer"
        ? "Trasferimenti"
        : bankCategory(m.category || m.bank?.category || ""),
  }));
  next.rules = (next.rules || []).flatMap((r) => {
    const category = bankCategory(r.category);
    return category === "Da categorizzare" ? [] : [{ ...r, category }];
  });
  return next;
}
