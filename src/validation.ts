import Decimal from "decimal.js";
import { categories, type Store } from "./model";
const currencies = ["EUR", "USD", "GBP", "CHF", "JPY", "CAD"];
const text = (v: unknown, max = 500): v is string =>
  typeof v === "string" && v.length <= max;
const date = (v: unknown): v is string =>
  text(v, 10) &&
  /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) &&
  new Date(v).toISOString().slice(0, 10) === v;
const decimal = (v: unknown, positive = false) => {
  try {
    return (
      text(v, 80) &&
      v.trim() !== "" &&
      new Decimal(v).isFinite() &&
      (!positive || new Decimal(v).gte(0)) &&
      new Decimal(v).abs().lte("1e18")
    );
  } catch {
    return false;
  }
};
export function isStore(input: unknown): input is Store {
  try {
    if (!input || typeof input !== "object") return false;
    const s = input as Store;
    if (
      s.categoryPresentation !== undefined &&
      (!s.categoryPresentation ||
        typeof s.categoryPresentation !== "object" ||
        Array.isArray(s.categoryPresentation) ||
        Object.keys(s.categoryPresentation).length > 200 ||
        !Object.entries(s.categoryPresentation).every(
          ([key, value]) =>
            text(key, 100) &&
            key.trim() &&
            value &&
            text(value.name, 100) &&
            value.name.trim() &&
            text(value.description, 500),
        ))
    )
      return false;
    if (
      !date(s.createdAt) ||
      !Array.isArray(s.assets) ||
      !Array.isArray(s.movements) ||
      !Array.isArray(s.imports)
    )
      return false;
    if (
      s.categoryCatalogVersion !== undefined &&
      s.categoryCatalogVersion !== 2 &&
      s.categoryCatalogVersion !== 3
    )
      return false;
    if (s.bilancioVersion !== undefined && s.bilancioVersion !== 1)
      return false;
    if (
      s.customCategories !== undefined &&
      (!Array.isArray(s.customCategories) ||
        s.customCategories.length > 200 ||
        !s.customCategories.every((c) => text(c, 100) && c.trim()))
    )
      return false;
    if (
      s.rules !== undefined &&
      (!Array.isArray(s.rules) ||
        s.rules.length > 200 ||
        !s.rules.every(
          (r) =>
            r &&
            text(r.id, 120) &&
            text(r.contains, 200) &&
            r.contains.trim() &&
            text(r.category, 100) &&
            ["income", "expense", "transfer", "review"].includes(r.kind) &&
            (r.accountId === undefined ||
              s.assets.some((a) => a.id === r.accountId)),
        ))
    )
      return false;
    if (
      s.bilancioVersion === 1 &&
      s.assets.some((a) => a.category !== "cash" || a.valuations.length > 0)
    )
      return false;
    if (s.bilancioVersion === 1) {
      if (
        s.assets.some(
          (a) =>
            !currencies.includes(a.details?.currency) ||
            (a.details.openingAmount !== undefined &&
              (!decimal(a.details.openingAmount) ||
                !date(a.details.openingDate))) ||
            (a.details.openingDate !== undefined &&
              a.details.openingAmount === undefined),
        )
      )
        return false;
      const mids = new Set(s.movements.map((m) => m.id));
      if (mids.size !== s.movements.length) return false;
      const pairs = new Map<string, typeof s.movements>();
      for (const m of s.movements) {
        if (
          m.currency !==
          s.assets.find((a) => a.id === m.assetId)?.details.currency
        )
          return false;
        if (m.transferId)
          pairs.set(m.transferId, [...(pairs.get(m.transferId) || []), m]);
      }
      for (const pair of pairs.values())
        if (
          pair.length !== 2 ||
          pair[0].assetId === pair[1].assetId ||
          pair[0].currency !== pair[1].currency ||
          pair[0].date !== pair[1].date ||
          !new Decimal(pair[0].amount).add(pair[1].amount).isZero() ||
          pair.some((m) => m.movementKind !== "transfer")
        )
          return false;
    }
    const ids = new Set<string>();
    for (const a of s.assets) {
      if (
        !a ||
        !text(a.id, 120) ||
        !a.id ||
        ids.has(a.id) ||
        !text(a.name, 100) ||
        !a.name ||
        !Object.hasOwn(categories, a.category) ||
        !decimal(a.share, true) ||
        Number(a.share) <= 0 ||
        Number(a.share) > 100 ||
        !text(a.institution, 150) ||
        !a.details ||
        typeof a.details !== "object" ||
        Array.isArray(a.details) ||
        !Object.values(a.details).every((v) => text(v, 2000)) ||
        !Array.isArray(a.valuations) ||
        (a.archivedAt !== undefined && !date(a.archivedAt))
      )
        return false;
      ids.add(a.id);
      for (const v of a.valuations) {
        if (
          !v ||
          !text(v.id, 120) ||
          !date(v.date) ||
          !decimal(v.amount, true) ||
          !currencies.includes(v.currency) ||
          !text(v.source, 250) ||
          (v.note !== undefined && !text(v.note, 2000))
        )
          return false;
        if (
          v.fx !== undefined &&
          (!decimal(v.fx, true) ||
            Number(v.fx) <= 0 ||
            !date(v.fxDate) ||
            v.fxDate > v.date ||
            !text(v.fxSource, 250))
        )
          return false;
        if (
          v.positions !== undefined &&
          (!Array.isArray(v.positions) ||
            !v.positions.every(
              (p) =>
                p &&
                text(p.id, 120) &&
                text(p.name, 100) &&
                text(p.isin, 12) &&
                decimal(p.price, true) &&
                decimal(p.quantity, true) &&
                p.currency === v.currency &&
                date(p.date) &&
                p.date <= v.date &&
                text(p.source, 250),
            ))
        )
          return false;
      }
    }
    return (
      s.movements.every(
        (m) =>
          m &&
          text(m.id, 120) &&
          ids.has(m.assetId) &&
          date(m.date) &&
          decimal(m.amount) &&
          currencies.includes(m.currency) &&
          text(m.description, 2000) &&
          (m.manualEdited === undefined ||
            typeof m.manualEdited === "boolean") &&
          (m.transferId === undefined || text(m.transferId, 120)) &&
          (m.category === undefined || text(m.category, 100)) &&
          (m.movementKind === undefined ||
            ["income", "expense", "transfer", "review"].includes(
              m.movementKind,
            )) &&
          (m.classificationUpdatedAt === undefined ||
            (text(m.classificationUpdatedAt, 40) &&
              Number.isFinite(Date.parse(m.classificationUpdatedAt)))) &&
          (m.categoryOrigin === undefined ||
            ["manual", "bank", "history"].includes(m.categoryOrigin)) &&
          (m.bank === undefined ||
            (m.bank !== null &&
              m.bank.provider === "fideuram" &&
              text(m.bank.account, 200) &&
              (m.bank.reference === undefined ||
                /^\d{16}$/.test(m.bank.reference)) &&
              text(m.bank.operation, 1000) &&
              text(m.bank.details, 2000) &&
              text(m.bank.category, 100) &&
              text(m.bank.status, 100))) &&
          (m.performanceFlow === undefined || decimal(m.performanceFlow)),
      ) &&
      s.imports.every(
        (i) =>
          i &&
          text(i.id, 120) &&
          text(i.name, 250) &&
          date(i.date) &&
          Number.isInteger(i.rows) &&
          i.rows >= 0 &&
          text(i.kind, 100),
      )
    );
  } catch {
    return false;
  }
}
