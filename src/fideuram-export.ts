import Decimal from "decimal.js";
import { fideuramCurrencies, fideuramHeaders } from "./fideuram";
import { categoryOf, kindOf } from "./movement-categories";
import { today, type Movement, type Store } from "./model";

export type FideuramExportSkipped = { id: string; reason: string };
export type FideuramExport = {
  /** Intestazione Fideuram seguita dalle righe, tutte stringhe come nel file originale. */
  rows: string[][];
  exported: number;
  skipped: FideuramExportSkipped[];
  skippedByReason: Record<string, number>;
  /** Valori distinti della colonna "Conto o carta": in destinazione serve un import per ciascuno. */
  accounts: string[];
  /** Trasferimenti inclusi: l'Excel non conserva il collegamento tra le due gambe. */
  transfers: number;
};

/** Stesso limite di righe dell'importazione Fideuram. */
export const fideuramExportMaxRows = 10000;

const clean = (value: string) => value.replace(/\s+/g, " ").trim();
const truncate = (value: string, max: number) =>
  value.length > max ? value.slice(0, max) : value;

function splitDescription(description: string) {
  const lines = description.split("\n");
  let legacyCategory = "";
  const last = lines.at(-1)?.trim() || "";
  const categoryTail = last.match(/^Categoria Fideuram:\s*(.*)$/);
  if (categoryTail && lines.length > 1) {
    legacyCategory = categoryTail[1].trim();
    lines.pop();
  }
  return {
    operation: clean(lines[0] || ""),
    details: clean(lines.slice(1).join(" ")),
    legacyCategory: clean(legacyCategory),
  };
}

function validISODate(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

/**
 * Converte i movimenti indicati (di norma la lista filtrata del registro)
 * nelle righe di un Excel Fideuram "Lista operazioni".
 *
 * Per i movimenti importati dalla banca si conservano operazione, dettagli,
 * categoria e conto/carta originali, così la reimportazione ricostruisce la
 * stessa descrizione. Se l'utente li ha modificati a mano si usa la
 * descrizione attuale e, per le correzioni esplicite di categoria, la
 * categoria dell'app come etichetta nel file: la successiva classificazione
 * automatica in destinazione riparte da lì.
 *
 * Le righe che l'importazione escluderebbe comunque (valuta non supportata,
 * importo zero/non valido, data futura o invalida, conto mancante) non
 * vengono inventate: sono elencate in `skipped` con il motivo.
 */
export function fideuramExportRows(
  store: Store,
  movements: Movement[],
): FideuramExport {
  const ordered = movements
    .map((movement, index) => ({ movement, index }))
    .sort(
      (a, b) =>
        a.movement.date.localeCompare(b.movement.date) || a.index - b.index,
    );
  const dataRows: string[][] = [];
  const skipped: FideuramExportSkipped[] = [];
  const accounts = new Set<string>();
  let transfers = 0;
  const skip = (movement: Movement, reason: string) =>
    skipped.push({ id: movement.id, reason });

  for (const { movement: m } of ordered) {
    if (!validISODate(m.date)) {
      skip(m, "data non valida");
      continue;
    }
    if (m.date > today()) {
      skip(m, "data futura");
      continue;
    }
    let amount: Decimal;
    try {
      amount = new Decimal(m.amount);
    } catch {
      skip(m, "importo non valido");
      continue;
    }
    if (!amount.isFinite()) {
      skip(m, "importo non valido");
      continue;
    }
    if (amount.isZero()) {
      skip(m, "importo zero");
      continue;
    }
    const currency = m.currency.trim().toUpperCase();
    if (!fideuramCurrencies.includes(currency)) {
      skip(
        m,
        `valuta non supportata dall’import Fideuram (${currency || "mancante"})`,
      );
      continue;
    }
    const asset = store.assets.find((a) => a.id === m.assetId);
    const account = truncate(clean(m.bank?.account || asset?.name || ""), 200);
    if (!account) {
      skip(m, "conto o carta mancanti");
      continue;
    }

    let operation: string, details: string, bankCategory: string;
    if (m.bank && !m.manualEdited) {
      operation = clean(m.bank.operation);
      details = clean(m.bank.details);
      bankCategory = clean(m.bank.category);
    } else {
      const split = splitDescription(m.description);
      operation = split.operation || clean(m.bank?.operation || "");
      details = split.details;
      bankCategory = split.legacyCategory || clean(m.bank?.category || "");
    }
    if (!operation) operation = "Movimento senza descrizione";

    const appCategory = categoryOf(m);
    const category = truncate(
      clean(
        m.categoryOrigin === "manual" && appCategory !== "Da categorizzare"
          ? appCategory
          : bankCategory ||
              (appCategory !== "Da categorizzare" ? appCategory : ""),
      ),
      100,
    );

    // Limiti dell'importazione: operazione ≤ 1000 caratteri e descrizione
    // ricostruita (operazione + dettagli + categoria banca) ≤ 2000.
    operation = truncate(operation, 1000);
    const restored = (op: string, det: string) =>
      `${op}\n${det}\nCategoria Fideuram: ${category}`.length;
    if (restored(operation, details) > 2000) {
      const room = Math.max(0, 2000 - restored(operation, ""));
      details = truncate(details, room);
    }
    if (restored(operation, details) > 2000)
      operation = truncate(
        operation,
        Math.max(0, 2000 - restored("", details)),
      );

    const [year, month, day] = m.date.split("-");
    dataRows.push([
      `${day}/${month}/${year}`,
      operation,
      details,
      account,
      "CONTABILIZZATO",
      category,
      currency,
      amount.toString(),
    ]);
    accounts.add(account);
    if (kindOf(m) === "transfer") transfers++;
  }

  const skippedByReason: Record<string, number> = {};
  for (const row of skipped)
    skippedByReason[row.reason] = (skippedByReason[row.reason] || 0) + 1;
  return {
    rows: [fideuramHeaders, ...dataRows],
    exported: dataRows.length,
    skipped,
    skippedByReason,
    accounts: [...accounts],
    transfers,
  };
}

export function fideuramSkippedSummary(
  skippedByReason: Record<string, number>,
) {
  return Object.entries(skippedByReason)
    .map(([reason, count]) => `${count} per ${reason}`)
    .join("; ");
}

/** Genera il .xlsx (caricamento lazy della libreria di scrittura, come per la lettura). */
export async function buildFideuramExcelBlob(rows: string[][]): Promise<Blob> {
  const dataRows = Math.max(0, rows.length - 1);
  if (dataRows > fideuramExportMaxRows)
    throw Error(
      `Troppi movimenti da esportare (${dataRows}): l’import Fideuram accetta massimo ${fideuramExportMaxRows} righe per file. Restringi i filtri, per esempio con un periodo più breve.`,
    );
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  return writeXlsxFile(
    rows.map((row) => row.map((value) => ({ value, type: String }))),
    { sheet: "Lista Operazione" },
  ).toBlob();
}

export async function exportMovementsFideuramExcel(
  store: Store,
  movements: Movement[],
): Promise<FideuramExport & { blob: Blob }> {
  const result = fideuramExportRows(store, movements);
  if (!result.exported) {
    const summary = fideuramSkippedSummary(result.skippedByReason);
    throw Error(
      summary
        ? `Nessun movimento esportabile in Excel Fideuram: ${summary}.`
        : "Nessun movimento da esportare per i filtri attuali.",
    );
  }
  const blob = await buildFideuramExcelBlob(result.rows);
  return { ...result, blob };
}
