/** Approved, intentionally non-overlapping personal cash-flow catalogue. */
export const canonicalCategories = [
  "Affitto o mutuo",
  "Alimentari",
  "Altre entrate",
  "Altre uscite",
  "Animali",
  "Bollette e abbonamenti",
  "Casa",
  "Da categorizzare",
  "Interessi, dividendi e affitti ricevuti",
  "Ristoranti e bar",
  "Salute",
  "Shopping",
  "Stipendi e pensioni",
  "Tasse e commissioni",
  "Tempo libero",
  "Trasferimenti",
  "Trasporti",
  "Viaggi",
];
/** Display names evolve without changing stored accounting identities. */
export const categoryNames: Record<string, string> = {
  Alimentari: "Spesa",
  "Stipendi e pensioni": "Stipendi",
  "Tempo libero": "Sport e tempo libero",
  Trasferimenti: "Giroconti",
  Trasporti: "Auto e trasporti",
  Salute: "Salute e cura personale",
  "Bollette e abbonamenti": "Abbonamenti",
  "Affitto o mutuo": "Affitti e mutui",
};
const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("it")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const aliases: Record<string, string> = {
  spesa: "Alimentari",
  stipendi: "Stipendi e pensioni",
  "sport e tempo libero": "Tempo libero",
  giroconti: "Trasferimenti",
  "auto e trasporti": "Trasporti",
  "affitti e mutui": "Affitto o mutuo",
  bollette: "Casa",
  "energia elettrica": "Casa",
  "fornitura gas": "Casa",
  istruzione: "Da categorizzare",
  "generi alimentari e supermercato": "Alimentari",
  "abbigliamento e accessori": "Shopping",
  carburanti: "Trasporti",
  "pedaggi e telepass": "Trasporti",
  "treno aereo nave": "Trasporti",
  cellulare: "Bollette e abbonamenti",
  cliniche: "Salute",
  "spese mediche": "Salute",
  farmacia: "Salute",
  "casa varie": "Casa",
  "manutenzione casa": "Casa",
  "spettacoli e musei": "Tempo libero",
  "divertimenti e locali": "Tempo libero",
  "imposte sul reddito e tasse varie": "Tasse e commissioni",
  "imposte bolli e commissioni": "Tasse e commissioni",
  "pagamento affitti": "Affitto o mutuo",
  "regali ricevuti": "Altre entrate",
  prelievi: "Altre uscite",
  "corsi e sport": "Tempo libero",
  associazioni: "Tempo libero",
  affitto: "Affitto o mutuo",
  mutuo: "Affitto o mutuo",
  "viaggi e vacanze": "Viaggi",
  "viaggi vacanze": "Viaggi",
  "tempo libero e varie": "Tempo libero",
  "tempo libero varie": "Tempo libero",
  "tempo libero e vari": "Tempo libero",
  "stipendio e pensione": "Stipendi e pensioni",
  "stipendi e pensione": "Stipendi e pensioni",
  "stipendio e pensioni": "Stipendi e pensioni",
  "stipendi pensioni": "Stipendi e pensioni",
  "casa e manutenzione": "Casa",
  utenze: "Casa",
  "bollette e connessioni": "Casa",
  abbonamenti: "Bollette e abbonamenti",
  mobilita: "Trasporti",
  "trasporti noleggi taxi e parcheggi": "Trasporti",
  auto: "Trasporti",
  "salute e cura personale": "Salute",
  abbigliamento: "Shopping",
  "hi tech e informatica": "Shopping",
  "imposte e tasse": "Tasse e commissioni",
  "imposte e commissioni": "Tasse e commissioni",
  "commissioni bancarie": "Tasse e commissioni",
  assicurazioni: "Altre uscite",
  "altri acquisti e servizi": "Altre uscite",
  "interessi e dividendi": "Interessi, dividendi e affitti ricevuti",
  "affitti percepiti": "Interessi, dividendi e affitti ricevuti",
};
/** Canonical identity for explicit user categories; unknown names are preserved. */
export function canonicalCategory(value: string, amount?: string) {
  if (["regali", "regali e donazioni"].includes(key(value)))
    return amount && Number(amount) > 0 ? "Altre entrate" : "Altre uscite";
  const name = value.trim().replace(/\s+/g, " ");
  return (
    Object.entries(aliases).find(([label]) => key(label) === key(name))?.[1] ||
    canonicalCategories.find((c) => key(c) === key(name)) ||
    name ||
    "Da categorizzare"
  );
}
/** Bank labels never expand the catalogue, even when a file supplies a new label. */
export function bankCategory(value: string, amount?: string) {
  const category = canonicalCategory(value, amount);
  return canonicalCategories.includes(category) ? category : "Da categorizzare";
}
