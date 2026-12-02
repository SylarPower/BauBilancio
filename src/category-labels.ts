export const canonicalCategories = [
  "Da categorizzare",
  "Alimentari",
  "Ristoranti e bar",
  "Affitto",
  "Mutuo",
  "Casa e manutenzione",
  "Affitti percepiti",
  "Utenze",
  "Trasporti",
  "Auto",
  "Salute",
  "Shopping",
  "Abbigliamento",
  "Tempo libero",
  "Viaggi",
  "Abbonamenti",
  "Famiglia",
  "Animali",
  "Istruzione",
  "Regali",
  "Imposte e commissioni",
  "Stipendi e pensioni",
  "Interessi e dividendi",
  "Rimborsi",
  "Trasferimenti",
  "Altro",
];
const key = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("it")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const aliases: Record<string, string> = {
  "viaggi e vacanze": "Viaggi",
  "tempo libero e varie": "Tempo libero",
  "tempo libero varie": "Tempo libero",
  "tempo libero e vari": "Tempo libero",
  "tempo libero / varie": "Tempo libero",
  "stipendio e pensione": "Stipendi e pensioni",
  "stipendi e pensione": "Stipendi e pensioni",
  "stipendio e pensioni": "Stipendi e pensioni",
  "stipendi pensioni": "Stipendi e pensioni",
  "viaggi vacanze": "Viaggi",
  casa: "Casa e manutenzione",
  "ristoranti e bar": "Ristoranti e bar",
};
/** Shared display/classification identity; original bank labels remain untouched. */
export function canonicalCategory(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  return (
    Object.entries(aliases).find(([label]) => key(label) === key(name))?.[1] ||
    canonicalCategories.find((c) => key(c) === key(name)) ||
    name ||
    "Da categorizzare"
  );
}
