/** Approved, intentionally non-overlapping personal cash-flow catalogue. */
export const canonicalCategories = [
  "Da categorizzare",
  "Alimentari",
  "Ristoranti e bar",
  "Affitto",
  "Mutuo",
  "Casa e manutenzione",
  "Bollette e connessioni",
  "Mobilità",
  "Salute e cura personale",
  "Abbigliamento",
  "Tempo libero",
  "Viaggi e vacanze",
  "Istruzione",
  "Animali",
  "Assicurazioni",
  "Imposte e tasse",
  "Commissioni bancarie",
  "Stipendi e pensioni",
  "Affitti percepiti",
  "Interessi e dividendi",
  "Altre entrate",
  "Regali e donazioni",
  "Altri acquisti e servizi",
  "Trasferimenti",
];
const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("it")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const aliases: Record<string, string> = {
  viaggi: "Viaggi e vacanze",
  "viaggi vacanze": "Viaggi e vacanze",
  "tempo libero e varie": "Tempo libero",
  "tempo libero varie": "Tempo libero",
  "tempo libero e vari": "Tempo libero",
  "stipendio e pensione": "Stipendi e pensioni",
  "stipendi e pensione": "Stipendi e pensioni",
  "stipendio e pensioni": "Stipendi e pensioni",
  "stipendi pensioni": "Stipendi e pensioni",
  casa: "Casa e manutenzione",
  utenze: "Bollette e connessioni",
  trasporti: "Mobilità",
  "trasporti noleggi taxi e parcheggi": "Mobilità",
  auto: "Mobilità",
  salute: "Salute e cura personale",
  regali: "Regali e donazioni",
  // Shopping, Famiglia, Abbonamenti, Rimborsi, Altro and mixed tax/fee labels
  // are ambiguous: do not invent a final category from those bank descriptions.
};
/** Canonical identity for explicit user categories; unknown names are preserved. */
export function canonicalCategory(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  return (
    Object.entries(aliases).find(([label]) => key(label) === key(name))?.[1] ||
    canonicalCategories.find((c) => key(c) === key(name)) ||
    name ||
    "Da categorizzare"
  );
}
/** Bank labels never expand the catalogue, even when a file supplies a new label. */
export function bankCategory(value: string) {
  const category = canonicalCategory(value);
  return canonicalCategories.includes(category) ? category : "Da categorizzare";
}
