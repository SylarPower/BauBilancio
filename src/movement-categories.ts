import {
  canonicalCategory,
  bankCategory as approvedBankCategory,
} from "./category-labels";
import Decimal from "decimal.js";
import type { Movement } from "./model";
export const movementKinds = {
  income: "Entrata",
  expense: "Uscita",
  transfer: "Trasferimento",
} as const;
export type MovementKind = keyof typeof movementKinds;
export const normalizeText = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const generic = new Set(
  "pagamento pagamenti acquisto acquisti spesa spese bonifico disposto favore voi ricevuto da di del della il la e con per pos carta carte conto conti addebito accredito operazione operazioni bancario euro eur diretto mandato paypal europe sarl sca cie".split(
    " ",
  ),
);
function tokens(s: string) {
  return [
    ...new Set(
      normalizeText(s)
        .split(" ")
        .filter(
          (w) =>
            w.length >= 3 &&
            !generic.has(w) &&
            /\p{L}/u.test(w) &&
            !/\d/.test(w),
        ),
    ),
  ];
}
export function operationOf(m: Movement) {
  return m.bank?.operation || m.description.split("\n")[0];
}
export function categoryOf(m: Movement) {
  if (m.transferId || m.movementKind === "transfer") return "Trasferimenti";
  if (m.movementKind === "review") return "Da categorizzare";
  if (m.category)
    return canonicalCategory(
      m.category,
      m.movementKind === "expense"
        ? "-1"
        : m.movementKind === "income"
          ? "1"
          : m.amount,
    );
  return approvedBankCategory(
    m.bank?.category ||
      m.description.match(/Categoria Fideuram: (.+)/)?.[1]?.trim() ||
      "",
    m.movementKind === "expense"
      ? "-1"
      : m.movementKind === "income"
        ? "1"
        : m.amount,
  );
}
export function kindOf(m: Movement): MovementKind {
  if (m.transferId || categoryOf(m) === "Trasferimenti") return "transfer";
  if (m.movementKind && m.movementKind !== "review") return m.movementKind;
  if (m.description === "Trasferimento interno" && !m.importId)
    return "transfer";
  // Un flusso contabile interno noto non è una spesa o un'entrata.
  if (m.performanceFlow !== undefined) return "transfer";
  return automaticKind(m.amount);
}
/** Ispirato ai suggerimenti di BauSplit: parole intere, migliori precedenti,
 * nessun suggerimento in caso di parità. Solo correzioni esplicite dello stesso conto. */
export function suggestClassification(
  operation: string,
  bankCategory: string,
  amount: string,
  account: string,
  history: Movement[],
  details = "",
) {
  const input = operation + " " + details;
  const words = tokens(input),
    text = normalizeText(input);
  let best = 0;
  let examples: Movement[] = [];
  for (const m of history.filter(
    (m) => m.assetId === account && m.categoryOrigin === "manual",
  )) {
    const previous = normalizeText(
        m.bank
          ? m.bank.operation + " " + m.bank.details
          : m.description.split("Categoria Fideuram:")[0],
      ),
      other = tokens(previous);
    const shared = words.filter((w) => other.includes(w)).length;
    const score =
      text === previous && words.length
        ? 3
        : shared >= 2 && shared === Math.min(words.length, other.length)
          ? 2
          : 0;
    if (!score || score < best) continue;
    if (score > best) {
      best = score;
      examples = [];
    }
    examples.push(m);
  }
  const timestamps = examples
    .map((m) => m.classificationUpdatedAt || "")
    .filter(
      (t) => /^\d{4}-\d\d-\d\dT/.test(t) && Number.isFinite(Date.parse(t)),
    );
  if (timestamps.length) {
    const latest = timestamps.sort().at(-1);
    examples = examples.filter((m) => m.classificationUpdatedAt === latest);
  }
  const votes = new Map<
    string,
    { category: string; movementKind: MovementKind; count: number }
  >();
  for (const m of examples) {
    const category = categoryOf(m),
      movementKind = kindOf(m),
      key = category + "|" + movementKind;
    const vote = votes.get(key);
    votes.set(key, { category, movementKind, count: (vote?.count || 0) + 1 });
  }
  const winner = [...votes.values()].find(
    (v) => v.count * 3 >= examples.length * 2,
  );
  if (winner)
    return {
      category: winner.category,
      movementKind:
        winner.movementKind === "transfer" ||
        examples.every(
          (m) =>
            new Decimal(m.amount).isNegative() ===
            new Decimal(amount).isNegative(),
        )
          ? winner.movementKind
          : automaticKind(amount, winner.category),
      categoryOrigin: "history" as const,
    };
  if (examples.length)
    return {
      category: "Da categorizzare",
      movementKind: automaticKind(amount),
      categoryOrigin: "bank" as const,
    };
  const standard = standardClassification(input, bankCategory, amount);
  return { ...standard, categoryOrigin: "bank" as const };
}
export function movementSummary(movements: Movement[]) {
  let income = new Decimal(0),
    expense = new Decimal(0),
    transfers = 0,
    uncategorized = 0;
  const categories = new Map<string, Decimal>(),
    months = new Map<string, { income: Decimal; expense: Decimal }>();
  for (const m of movements) {
    const kind = kindOf(m),
      amount = new Decimal(m.amount),
      month = m.date.slice(0, 7);
    if (kind === "transfer") {
      transfers++;
      continue;
    }
    if (categoryOf(m) === "Da categorizzare") uncategorized++;
    const entry = months.get(month) || {
      income: new Decimal(0),
      expense: new Decimal(0),
    };
    if (kind === "income") {
      income = income.add(amount);
      entry.income = entry.income.add(amount);
    } else {
      const cost = amount.neg();
      expense = expense.add(cost);
      entry.expense = entry.expense.add(cost);
      const cat = categoryOf(m);
      categories.set(cat, (categories.get(cat) || new Decimal(0)).add(cost));
    }
    months.set(month, entry);
  }
  return {
    income,
    expense,
    balance: income.sub(expense),
    transfers,
    uncategorized,
    categories: [...categories].sort((a, b) => b[1].cmp(a[1])),
    months: [...months].sort((a, b) => a[0].localeCompare(b[0])),
  };
}

/** Opposite signs are explicit reversals, never silently flipped. */
export function signExplanation(kind: string, value: string) {
  try {
    const n = new Decimal(value);
    if (kind === "expense" && n.gt(0))
      return "Rimborso di uscita: l’importo positivo riduce le uscite nette. Se è una normale entrata, scegli Entrata.";
    if (kind === "income" && n.lt(0))
      return "Storno di entrata: l’importo negativo riduce le entrate nette. Se è una normale spesa, scegli Uscita.";
    return "";
  } catch {
    return "";
  }
}

export const selectableMovementKinds = {
  income: "Entrata",
  expense: "Uscita",
} as const;
export function directionOf(m: Movement): MovementKind {
  return kindOf(m) === "transfer"
    ? new Decimal(m.amount).lt(0)
      ? "expense"
      : "income"
    : kindOf(m);
}
export function editClassification(
  m: Movement,
  fields: { movementKind?: MovementKind; category?: string },
): Movement {
  const category = fields.category
    ? canonicalCategory(fields.category)
    : categoryOf(m);
  const next = {
    ...m,
    movementKind: kindOf(m),
    ...fields,
    category: m.transferId ? "Trasferimenti" : category,
    categoryOrigin: "manual" as const,
    classificationUpdatedAt: new Date().toISOString(),
    manualEdited: !!m.importId,
  };
  if (
    !m.transferId &&
    !fields.movementKind &&
    m.movementKind === "transfer" &&
    category !== "Trasferimenti"
  )
    next.movementKind = new Decimal(m.amount).lt(0) ? "expense" : "income";
  if (m.transferId) next.movementKind = "transfer";
  if (
    (directionOf(next) === "income" && next.category === "Altre uscite") ||
    (directionOf(next) === "expense" && next.category === "Altre entrate")
  )
    next.category = "Da categorizzare";
  return next;
}

/** Automatic direction is always from the signed cash amount; manual overrides remain explicit. */
export function automaticKind(value: string, category = ""): MovementKind {
  if (canonicalCategory(category) === "Trasferimenti") return "transfer";
  const n = new Decimal(value);
  return n.lt(0) ? "expense" : "income";
}

/** Public merchant/category defaults only; private beneficiaries belong in account rules. */
export function standardClassification(
  description: string,
  label: string,
  amount: string,
) {
  const text = normalizeText(description),
    bank = normalizeText(label);
  let category = approvedBankCategory(label, amount);
  const has = (pattern: RegExp) => pattern.test(text);
  // Source labels and payment processors are not reliable spending purposes.
  if (
    [
      "cura della persona",
      "tabaccai e simili",
      "domiciliazioni e utenze",
      "rimborsi spese e storni",
      "disinvestimenti bdr e salvadanaio",
      "bonifici in uscita",
      "bonifici ricevuti",
      "addebiti vari",
    ].includes(bank)
  )
    category = "Da categorizzare";
  if (has(/\b(amazon|amzn|aliexpress|temu|wallapop|zalando|primark)\b/))
    category = "Shopping";
  else if (has(/\b(agoda|booking|navan|klook)\b/)) category = "Viaggi";
  else if (
    has(
      /\b(too\s*good\s*to\s*go|panificio|supermercato|supermercati|famila|cadoro|ipertosano|iper tosano|emisfero)\b/,
    )
  )
    category = "Alimentari";
  else if (has(/\b(revolut|bbva|trade\s+republic)\b/))
    category = "Trasferimenti";
  else if (has(/\b(unisalute)\b/) && new Decimal(amount).gt(0)) {
    category = "Salute";
  } else if (has(/\b(subito)\b/) && new Decimal(amount).gt(0))
    category = "Altre entrate";
  if (
    ["corsi e sport", "associazioni"].includes(bank) &&
    has(/\b(abbonamento|abbonamenti|subscription|rinnovo abbonamento)\b/)
  )
    category = "Bollette e abbonamenti";
  if (has(/\b(bolletta|bollette|utenze|energia elettrica|fornitura gas)\b/))
    category = "Casa";
  // Disinvestment proceeds are not automatically rental/investment income.
  if (bank === "disinvestimenti bdr e salvadanaio")
    category = "Da categorizzare";
  return {
    category,
    movementKind:
      category === "Salute" && has(/\bunisalute\b/) && new Decimal(amount).gt(0)
        ? ("expense" as const)
        : automaticKind(amount, category),
  };
}
