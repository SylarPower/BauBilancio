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
  "Stipendio e pensione",
  "Interessi e dividendi",
  "Rimborsi",
  "Trasferimenti",
  "Altro",
];
const key = (s: string) =>
  s.trim().replace(/\s+/g, " ").toLocaleLowerCase("it");
const aliases: Record<string, string> = {
  "viaggi e vacanze": "Viaggi",
  "tempo libero e varie": "Tempo libero",
  casa: "Casa e manutenzione",
  "ristoranti e bar": "Ristoranti e bar",
};
/** Shared display/classification identity; original bank labels remain untouched. */
export function canonicalCategory(value: string) {
  const name = value.trim().replace(/\s+/g, " ");
  return (
    aliases[key(name)] ||
    canonicalCategories.find((c) => key(c) === key(name)) ||
    name ||
    "Da categorizzare"
  );
}
