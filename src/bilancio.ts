import { canonicalCategory } from "./category-labels";
import Decimal from "decimal.js";
import {
  empty,
  uid,
  today,
  parseNumber,
  type Store,
  type Asset,
  type Movement,
} from "./model";
import {
  normalizeText,
  suggestClassification,
  automaticKind,
} from "./movement-categories";
export function emptyBilancio(): Store {
  return {
    ...empty(),
    bilancioVersion: 1,
    categoryCatalogVersion: 3,
    customCategories: [],
    rules: [],
  };
}
export function validDate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value &&
    value <= today()
  );
}
export function amount(value: string) {
  const v = new Decimal(parseNumber(value));
  if (!v.isFinite() || v.abs().gt("1e18") || v.toString().length > 80)
    throw Error("Importo non valido.");
  return v.toString();
}
export function accountBalance(s: Store, a: Asset, at = today()) {
  if (
    a.details.openingAmount === undefined ||
    !a.details.openingDate ||
    a.details.openingDate > at
  )
    return null;
  return s.movements
    .filter(
      (m) =>
        m.assetId === a.id &&
        m.currency === (a.details.currency || "EUR") &&
        m.date > a.details.openingDate &&
        m.date <= at,
    )
    .reduce((n, m) => n.add(m.amount), new Decimal(a.details.openingAmount));
}
/** End-of-day account balance, never narrowed by category, flow type or search. */
export function periodAccountBalance(
  s: Store,
  at: string,
  currency: string,
  accountId = "",
) {
  const accounts = s.assets.filter(
    (a) =>
      a.category === "cash" &&
      a.details.currency === currency &&
      (!accountId || a.id === accountId),
  );
  const values = accounts.map((a) => accountBalance(s, a, at));
  const missing = values.filter((v) => v === null).length;
  return {
    accounts: accounts.length,
    missing,
    value:
      !accounts.length || missing
        ? null
        : values.reduce<Decimal>((sum, v) => sum.add(v!), new Decimal(0)),
  };
}
export function newAccount(
  name: string,
  institution: string,
  currency: string,
  opening: string,
  date: string,
): Asset {
  if (!name.trim() || name.trim().length > 100)
    throw Error("Nome conto obbligatorio, massimo 100 caratteri.");
  if (opening.trim() && !validDate(date))
    throw Error("Data del saldo iniziale non valida o futura.");
  return {
    id: uid(),
    name: name.trim(),
    institution: institution.trim(),
    category: "cash",
    share: "100",
    valuations: [],
    details: {
      currency,
      ...(opening.trim()
        ? { openingAmount: amount(opening), openingDate: date }
        : {}),
    },
  };
}
export function classify(s: Store, m: Movement) {
  const learned = suggestClassification(
    m.bank?.operation || m.description,
    m.bank?.category || "",
    m.amount,
    m.assetId,
    s.movements.filter((x) => x.id !== m.id),
    m.bank?.details || "",
  );
  if (learned.categoryOrigin === "history") return learned;
  const text = normalizeText(m.description);
  const matches = (s.rules || []).filter(
    (r) =>
      (!r.accountId || r.accountId === m.assetId) &&
      text.includes(normalizeText(r.contains)),
  );
  const choices = new Set(
    matches.map((r) => canonicalCategory(r.category) + "|" + r.kind),
  );
  if (choices.size === 1) {
    const r = matches[0];
    return {
      category: canonicalCategory(r.category, r.kind === "income" ? "1" : "-1"),
      movementKind:
        canonicalCategory(r.category) === "Trasferimenti"
          ? ("transfer" as const)
          : r.kind === "review"
            ? automaticKind(m.amount)
            : r.kind,
      categoryOrigin: "history" as const,
    };
  }
  if (choices.size > 1)
    return {
      category: "Da categorizzare",
      movementKind: automaticKind(m.amount),
      categoryOrigin: "history" as const,
    };
  return suggestClassification(
    m.description,
    "",
    m.amount,
    m.assetId,
    s.movements,
  );
}
export function demoBilancio() {
  const s = emptyBilancio();
  const a = newAccount(
      "Fideuram",
      "Fideuram",
      "EUR",
      "2500",
      today().slice(0, 7) + "-01",
    ),
    b = newAccount("Trade Republic", "Trade Republic", "EUR", "", "");
  s.assets = [a, b];
  const date = today();
  s.movements = [
    {
      id: uid(),
      assetId: a.id,
      date,
      amount: "1800",
      currency: "EUR",
      description: "Stipendio · esempio",
      category: "Stipendio e pensione",
      movementKind: "income",
    },
    {
      id: uid(),
      assetId: a.id,
      date,
      amount: "-85.40",
      currency: "EUR",
      description: "Supermercato · esempio",
      category: "Alimentari",
      movementKind: "expense",
    },
    {
      id: uid(),
      assetId: a.id,
      date,
      amount: "-32",
      currency: "EUR",
      description: "Trasporto · esempio",
      category: "Trasporti",
      movementKind: "expense",
    },
  ];
  return s;
}
export function internalTransfer(
  s: Store,
  from: string,
  to: string,
  value: string,
  date: string,
) {
  const n = new Decimal(amount(value)),
    a = s.assets.find((a) => a.id === from),
    b = s.assets.find((a) => a.id === to);
  if (!a || !b || from === to || !n.gt(0) || !validDate(date))
    throw Error(
      "Scegli due conti diversi, una data valida e un importo positivo.",
    );
  if (a.details.currency !== b.details.currency)
    throw Error(
      "Trasferimenti disponibili solo tra conti nella stessa valuta.",
    );
  const next = structuredClone(s),
    transferId = uid();
  next.movements.push(
    ...[a, b].map((account, i) => ({
      id: uid(),
      transferId,
      assetId: account.id,
      date,
      amount: (i === 0 ? n.neg() : n).toString(),
      currency: account.details.currency || "EUR",
      description: "Trasferimento interno",
      category: "Trasferimenti",
      movementKind: "transfer" as const,
      categoryOrigin: "manual" as const,
    })),
  );
  return next;
}
