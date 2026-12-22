import DateInput from "./DateInput";
import {
  displayDate,
  useCategoryPresentation,
  categoryAllowed,
} from "./presentation";
import { periodAccountBalance } from "./bilancio";
import { createPortal } from "react-dom";
import { Pencil, SlidersHorizontal } from "lucide-react";
import Decimal from "decimal.js";
import {
  calendarMonthRange,
  presetRange,
  previousRange,
  validRange,
} from "./periods";
import CashInsights from "./CashInsights";
import MovementInsights from "./MovementInsights";
import { movementCatalog } from "./movement-catalog";
import { useEffect, useState } from "react";
import { parseNumber, today, type Store, type Movement } from "./model";
import {
  categoryOf,
  signExplanation,
  directionOf,
  selectableMovementKinds,
  editClassification,
  normalizeText,
  kindOf,
  movementKinds,
  movementSummary,
  type MovementKind,
} from "./movement-categories";
export default function Movements({
  store,
  filterStore = store,
  onSave,
  onApply,
  applyingDisabled = false,
  onImport,
  hidden = false,
  onEdit,
  view = "register",
  catalog: providedCatalog,
}: {
  hidden?: boolean;
  onEdit?: (m: Movement) => void;
  view?: "register" | "insights" | "analytics";
  catalog?: string[];
  store: Store;
  filterStore?: Store;
  onSave: (s: Store) => void | Promise<void>;
  onApply: (s: Store, ids: string[]) => Promise<void>;
  applyingDisabled?: boolean;
  onImport: () => void;
}) {
  const { title: categoryTitle } = useCategoryPresentation();
  const [floatingHost, setFloatingHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setFloatingHost(document.getElementById("workspace-floating-actions"));
  }, []);
  const [search, setSearch] = useState(""),
    [account, setAccount] = useState(""),
    [kind, setKind] = useState(""),
    [category, setCategory] = useState(""),
    [from, setFrom] = useState(
      view !== "register" ? presetRange("previous-month").from : "",
    ),
    [to, setTo] = useState(
      view !== "register" ? presetRange("previous-month").to : "",
    ),
    [currency, setCurrency] = useState("EUR"),
    [page, setPage] = useState(0);
  const [periodPreset, setPeriodPreset] = useState("previous-month"),
    [compareMode, setCompareMode] = useState("previous"),
    [compareFrom, setCompareFrom] = useState(""),
    [compareTo, setCompareTo] = useState("");
  const [sort, setSort] = useState("date-desc");
  const [minAmount, setMinAmount] = useState(""),
    [maxAmount, setMaxAmount] = useState("");
  const [exportBusy, setExportBusy] = useState(false),
    [exportStatus, setExportStatus] = useState(""),
    [exportError, setExportError] = useState("");
  const [selected, setSelected] = useState<string[]>([]),
    [bulkKind, setBulkKind] = useState(""),
    [bulkCategory, setBulkCategory] = useState(""),
    [bulkBusy, setBulkBusy] = useState(false),
    [bulkError, setBulkError] = useState("");
  useEffect(() => {
    setSelected([]);

    setBulkError("");
  }, [
    search,
    account,
    kind,
    category,
    from,
    to,
    currency,
    minAmount,
    maxAmount,
    store.movements,
  ]);
  function chooseMonth(month: string, offset = 0) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
    const range = calendarMonthRange(month, offset);
    setFrom(range.from);
    setTo(range.to);
    setPeriodPreset("calendar-month");
  }
  function bound(value: string) {
    try {
      return value.trim() ? new Decimal(parseNumber(value)) : null;
    } catch {
      return undefined;
    }
  }
  const lower = bound(minAmount),
    upper = bound(maxAmount);
  const amountError =
    lower === undefined || upper === undefined
      ? "Inserisci importi validi."
      : lower && upper && lower.gt(upper)
        ? "L’importo minimo deve essere minore o uguale al massimo."
        : "";
  const inRange = (m: Movement) =>
    !amountError &&
    (!lower || new Decimal(m.amount).gte(lower)) &&
    (!upper || new Decimal(m.amount).lte(upper));
  // Register membership/order use the saved values until the draft is committed.
  // Render the current draft values, so edits remain visible without rows disappearing.
  const matchingStore = view === "register" ? filterStore : store;
  const drafts = new Map(store.movements.map((m) => [m.id, m]));
  const reviewCount = matchingStore.movements.filter(
    (m) => categoryOf(m) === "Da categorizzare" && m.currency === currency,
  ).length;
  const periodMovements = matchingStore.movements.filter(
    (m) =>
      (!account || m.assetId === account) &&
      (!kind || directionOf(m) === kind) &&
      m.currency === currency &&
      inRange(m) &&
      (!(from && to) || from <= to) &&
      (!from || m.date >= from) &&
      (!to || m.date <= to) &&
      normalizeText(
        m.description +
          " " +
          categoryOf(m) +
          " " +
          categoryTitle(categoryOf(m)) +
          " " +
          m.amount,
      ).includes(normalizeText(search)),
  );
  const filtered = periodMovements
    .filter((m) => !category || categoryOf(m) === category)
    .sort((a, b) => {
      const names = (id: string) =>
        store.assets.find((a) => a.id === id)?.name || "";
      const result =
        sort === "date-asc"
          ? a.date.localeCompare(b.date)
          : sort === "amount-asc"
            ? new Decimal(a.amount).cmp(b.amount)
            : sort === "amount-desc"
              ? new Decimal(b.amount).cmp(a.amount)
              : sort === "description"
                ? a.description.localeCompare(b.description, "it")
                : sort === "description-desc"
                  ? b.description.localeCompare(a.description, "it")
                  : sort === "category"
                    ? categoryOf(a).localeCompare(categoryOf(b), "it")
                    : sort === "account"
                      ? names(a.assetId).localeCompare(names(b.assetId), "it")
                      : b.date.localeCompare(a.date);
      return result || a.id.localeCompare(b.id);
    })
    .map((m) => drafts.get(m.id) ?? m);
  const catalog = providedCatalog || movementCatalog(store.movements);
  const summary = movementSummary(filtered),
    format = (n: { toString: () => string }) =>
      hidden
        ? "••••••"
        : new Intl.NumberFormat("it-IT", {
            style: "currency",
            currency,
          }).format(Number(n.toString()));
  const signed = (value: Decimal) => {
    if (hidden) return "••••••";
    const parts = new Intl.NumberFormat("it-IT", {
      style: "currency",
      currency,
      signDisplay: "exceptZero",
    }).formatToParts(value.toNumber());
    return parts.map((part, i) =>
      part.type === "decimal" ||
      part.type === "fraction" ||
      part.type === "currency" ? (
        <span
          className={
            part.type === "currency" ? "amount-currency" : "amount-decimal"
          }
          key={i}
        >
          {part.value}
        </span>
      ) : (
        part.value
      ),
    );
  };
  const comparisonRange =
    compareMode === "custom"
      ? { from: compareFrom, to: compareTo }
      : previousRange(
          { from, to },
          periodPreset === "month" ||
            periodPreset === "previous-month" ||
            periodPreset === "calendar-month",
        );
  const comparisonValid =
    validRange({ from, to }) && validRange(comparisonRange);
  const comparisonRows = store.movements.filter(
    (m) =>
      (!account || m.assetId === account) &&
      (!kind || directionOf(m) === kind) &&
      (!category || categoryOf(m) === category) &&
      m.currency === currency &&
      inRange(m) &&
      normalizeText(
        m.description +
          " " +
          categoryOf(m) +
          " " +
          categoryTitle(categoryOf(m)) +
          " " +
          m.amount,
      ).includes(normalizeText(search)),
  );
  const nowRows = filtered,
    beforeRows = comparisonValid
      ? comparisonRows.filter(
          (m) => m.date >= comparisonRange.from && m.date <= comparisonRange.to,
        )
      : [];
  const nowSummary = movementSummary(nowRows),
    beforeSummary = movementSummary(beforeRows);
  function change(
    id: string,
    fields: { movementKind?: MovementKind; category?: string },
  ) {
    const next = structuredClone(store);
    next.movements = next.movements.map((m) =>
      m.id === id
        ? editClassification(m, {
            ...fields,
            ...(fields.movementKind &&
            !categoryAllowed(categoryOf(m), fields.movementKind)
              ? { category: "Da categorizzare" }
              : {}),
          })
        : m,
    );
    void Promise.resolve(onSave(next)).catch((e) =>
      setBulkError((e as Error).message),
    );
  }
  async function exportExcel() {
    setExportBusy(true);
    setExportStatus("");
    setExportError("");
    try {
      const { exportMovementsFideuramExcel, fideuramSkippedSummary } =
        await import("./fideuram-export");
      // La lista esportata è quella attualmente filtrata nel registro.
      const result = await exportMovementsFideuramExcel(store, filtered);
      const url = URL.createObjectURL(result.blob),
        a = document.createElement("a");
      a.href = url;
      a.download = `bauBilancio-movimenti-${currency.toLowerCase()}-${today()}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      const skipped = fideuramSkippedSummary(result.skippedByReason);
      setExportStatus(
        `Excel Fideuram creato con ${result.exported} movimenti` +
          (result.accounts.length > 1
            ? ` da ${result.accounts.length} valori di “Conto o carta” (${result.accounts.join(", ")})`
            : result.accounts.length === 1
              ? ` (“Conto o carta”: ${result.accounts[0]})`
              : "") +
          `. In un’altra app con import Fideuram ripeti l’importazione per ciascun “Conto o carta” del file, scegliendo il conto di destinazione corrispondente nella stessa valuta e controllando l’anteprima.` +
          (result.transfers
            ? ` Inclusi ${result.transfers} trasferimenti con categoria Trasferimenti: Excel non conserva il collegamento tra le due gambe.`
            : "") +
          (skipped
            ? ` Esclusi ${result.skipped.length} movimenti: ${skipped}.`
            : ""),
      );
    } catch (e) {
      setExportError(
        e instanceof Error ? e.message : "Esportazione Excel non riuscita.",
      );
    } finally {
      setExportBusy(false);
    }
  }
  const activeFilters = [
    search,
    account,
    kind,
    category,
    view === "register" ? from : "",
    view === "register" ? to : "",
    minAmount,
    maxAmount,
    currency !== "EUR" ? currency : "",
  ].filter(Boolean).length;
  const max = Math.max(0, Math.ceil(filtered.length / 40) - 1),
    current = Math.min(page, max);
  const tools = (
    <>
      {" "}
      {view !== "register" && (
        <section className="card content-card period-panel">
          <div className="period-grid">
            <label>
              Periodo
              <select
                value={periodPreset}
                onChange={(e) => {
                  const v = e.target.value;
                  setPeriodPreset(v);
                  if (v === "calendar-month") {
                    chooseMonth(from.slice(0, 7));
                  } else if (v !== "custom") {
                    const range = presetRange(v);
                    setFrom(range.from);
                    setTo(range.to);
                  }
                }}
              >
                <option value="month">Mese corrente</option>
                <option value="previous-month">Mese precedente</option>
                <option value="last30">Ultimi 30 giorni</option>
                <option value="calendar-month">Mese specifico</option>
                <option value="custom">Scegli le date</option>
              </select>
            </label>
            <label>
              Confronta con
              <select
                value={compareMode}
                onChange={(e) => setCompareMode(e.target.value)}
              >
                <option value="previous">Periodo precedente</option>
                <option value="custom">Un altro periodo</option>
                <option value="none">Nessun confronto</option>
              </select>
            </label>
          </div>
          <p>
            {displayDate(from)} — {displayDate(to)}
            {compareMode !== "none" && comparisonValid
              ? ` · Confronto: ${displayDate(comparisonRange.from)} — ${displayDate(comparisonRange.to)}`
              : ""}
          </p>
          <div className="month-navigation">
            <button
              className="secondary"
              aria-label="Mese precedente nel calendario"
              onClick={() => chooseMonth(from.slice(0, 7), -1)}
            >
              ‹
            </button>
            <label>
              Mese
              <input
                type="month"
                value={from.slice(0, 7)}
                onChange={(e) => chooseMonth(e.target.value)}
              />
            </label>
            <button
              className="secondary"
              aria-label="Mese successivo nel calendario"
              onClick={() => chooseMonth(from.slice(0, 7), 1)}
            >
              ›
            </button>
          </div>
          {periodPreset === "custom" && (
            <div className="period-grid">
              <label>
                Inizio periodo
                <DateInput
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label>
                Fine periodo
                <DateInput value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
          )}
          {compareMode === "custom" && (
            <div className="period-grid">
              <label>
                Inizio confronto
                <DateInput
                  value={compareFrom}
                  onChange={(e) => setCompareFrom(e.target.value)}
                />
              </label>
              <label>
                Fine confronto
                <DateInput
                  value={compareTo}
                  onChange={(e) => setCompareTo(e.target.value)}
                />
              </label>
            </div>
          )}
          {(!validRange({ from, to }) ||
            (compareMode === "custom" && !comparisonValid)) && (
            <p role="alert" className="error">
              Scegli un intervallo di date valido.
            </p>
          )}
        </section>
      )}
      <section
        className={`card content-card movement-tools ${view !== "register" ? "insights-tools" : ""}`}
      >
        <div className="section-heading">
          <div>
            <h2>Importazione e filtri</h2>
            <p>
              {view !== "register"
                ? "Entrate e uscite nette, senza trasferimenti."
                : "Tutte le operazioni, con categorie e dettagli modificabili."}
            </p>
          </div>
          <div className="form-actions">
            <button className="secondary" onClick={onImport}>
              Importa Excel Fideuram
            </button>
            <button
              className="secondary"
              disabled={!filtered.length || exportBusy}
              onClick={exportExcel}
            >
              {exportBusy ? "Esportazione…" : "Esporta Excel Fideuram"}
            </button>
          </div>
        </div>
        {exportStatus && (
          <p role="status" className="field-note">
            {exportStatus}
          </p>
        )}
        {exportError && (
          <p role="alert" className="error">
            {exportError}
          </p>
        )}
        <details className="movement-filter-panel">
          <summary>
            <span>
              <SlidersHorizontal size={16} aria-hidden="true" />
              Filtri{" "}
              <span className="filter-count">
                {activeFilters ? `${activeFilters} attivi` : "Nessuno attivo"}
              </span>
            </span>
            <span className="filter-currency">{currency}</span>
          </summary>
          <div className="movement-filters" onChange={() => setPage(0)}>
            <label>
              Cerca
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Descrizione, categoria, importo"
              />
            </label>
            <label>
              Conto
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
              >
                <option value="">Tutti i conti</option>
                {store.assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tipo
              <select value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">Tutti i tipi</option>
                {Object.entries(selectableMovementKinds).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Categoria
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">Tutte le categorie</option>
                {[
                  ...new Set([
                    ...(category ? [category] : []),
                    ...matchingStore.movements.map(categoryOf),
                  ]),
                ]
                  .sort()
                  .map((c) => (
                    <option key={c} value={c}>
                      {categoryTitle(c)}
                    </option>
                  ))}
              </select>
            </label>
            {view === "register" && (
              <>
                {" "}
                <label>
                  Dal
                  <DateInput
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                      setPeriodPreset("custom");
                    }}
                  />
                </label>
                <label>
                  Al
                  <DateInput
                    value={to}
                    onChange={(e) => {
                      setTo(e.target.value);
                      setPeriodPreset("custom");
                    }}
                  />
                </label>
              </>
            )}
            <label>
              Importo minimo
              <input
                inputMode="decimal"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
                placeholder="Es. -100,00"
              />
            </label>
            <label>
              Importo massimo
              <input
                inputMode="decimal"
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                placeholder="Es. -20,00"
              />
            </label>
            <label>
              Valuta
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {[
                  ...new Set([
                    "EUR",
                    ...store.movements.map((m) => m.currency),
                  ]),
                ].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="field-note">
            Importi con segno, estremi inclusi, nella valuta selezionata. Lascia
            un estremo vuoto per non limitarlo.
          </p>
          {amountError && (
            <p role="alert" className="error">
              {amountError}
            </p>
          )}
          {from && to && from > to && (
            <p role="alert">La data iniziale deve precedere quella finale.</p>
          )}
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setSearch("");
              setAccount("");
              setKind("");
              setCategory("");
              if (view === "register") {
                setFrom("");
                setTo("");
              }
              setCurrency("EUR");
              setMinAmount("");
              setMaxAmount("");
              setPage(0);
            }}
          >
            Azzera filtri
          </button>
        </details>
      </section>
    </>
  );
  function variation(current: Decimal, previous: Decimal) {
    if (!comparisonValid || !nowRows.length || !beforeRows.length)
      return "Confronto non disponibile";
    if (hidden) return "•••%";
    if (previous.isZero()) return "Percentuale non disponibile";
    const n = current.sub(previous).div(previous.abs()).mul(100);
    return (
      new Intl.NumberFormat("it-IT", {
        maximumFractionDigits: 1,
        signDisplay: "exceptZero",
      }).format(n.toNumber()) + "%"
    );
  }
  const closing = periodAccountBalance(
    store,
    to || new Date().toISOString().slice(0, 10),
    currency,
    account,
  );
  const closingValid = !from || !to || from <= to;
  const comparisonLabel =
    compareMode === "custom" ? "al periodo scelto" : "al periodo precedente";
  return (
    <>
      {(view === "insights" || category === "Da categorizzare") &&
        category &&
        floatingHost &&
        createPortal(
          <aside
            className="category-reset-bar active-category"
            aria-label="Filtro categoria attivo"
          >
            <span>{categoryTitle(category)}</span>
            <button
              className="primary"
              onClick={() => {
                setCategory("");
                setPage(0);
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLElement>(
                      view === "register"
                        ? ".movement-register h2"
                        : ".movement-summary h2",
                    )
                    ?.focus({ preventScroll: true }),
                );
              }}
            >
              {view === "register" ? "Tutti i movimenti" : "Tutte le categorie"}
            </button>
          </aside>,
          floatingHost,
        )}
      {view === "register" && tools}
      {view === "insights" && (
        <>
          <section className="card content-card movement-summary">
            {category && (
              <p className="selected-category-label">
                Categoria: <strong>{categoryTitle(category)}</strong>
              </p>
            )}
            <div className="summary-heading">
              <h2 tabIndex={-1}>Il periodo in breve</h2>
              <span>
                {displayDate(from)} — {displayDate(to)} · {currency}
              </span>
            </div>
            <div className="movement-metrics">
              <p className="flow-secondary">
                <span className="metric-label">Entrate</span>
                <strong className="movement-total">
                  {signed(summary.income)}
                </strong>
                {compareMode !== "none" && (
                  <span
                    className="metric-change"
                    aria-label="Variazione entrate"
                  >
                    {variation(nowSummary.income, beforeSummary.income)}
                  </span>
                )}
              </p>
              <p className="flow-secondary">
                <span className="metric-label">Uscite</span>
                <strong className="movement-total">
                  {signed(summary.expense.neg())}
                </strong>
                {compareMode !== "none" && (
                  <span
                    className="metric-change"
                    aria-label="Variazione uscite"
                  >
                    {variation(nowSummary.expense, beforeSummary.expense)}
                  </span>
                )}
              </p>
              <p className="balance-metric cashflow-metric">
                Flusso di cassa
                <strong className="movement-total">
                  {signed(summary.balance)}
                </strong>
                {compareMode !== "none" && (
                  <span
                    className="metric-change"
                    aria-label="Variazione flusso di cassa"
                  >
                    {variation(nowSummary.balance, beforeSummary.balance)}
                  </span>
                )}
              </p>
              <p className="closing-balance-metric">
                <span className="metric-label">Saldo</span>
                <strong className="movement-total">
                  {hidden
                    ? "••••••"
                    : closingValid && closing.value !== null
                      ? signed(closing.value)
                      : "Non disponibile"}
                </strong>
                <small className="closing-balance-note">
                  {closing.accounts === 1
                    ? "Conto selezionato"
                    : `${closing.accounts} conti in ${currency}`}{" "}
                  · fine giornata {displayDate(to) || "odierna"}. Tutte le
                  categorie e i tipi inclusi.
                </small>
                {closing.value === null && (
                  <small className="closing-balance-note">
                    {closing.accounts
                      ? "Imposta saldo iniziale e data per tutti i conti selezionati, non successiva alla fine del periodo."
                      : "Nessun conto disponibile per questa valuta."}
                  </small>
                )}
              </p>
            </div>
            {compareMode !== "none" && (
              <p className="summary-comparison-note">
                Variazioni rispetto {comparisonLabel}
                {comparisonValid
                  ? ` · ${displayDate(comparisonRange.from)} — ${displayDate(comparisonRange.to)}`
                  : ""}
                .
              </p>
            )}
            {(summary.transfers > 0 || summary.uncategorized > 0) && (
              <p className="summary-exclusions">
                {summary.transfers} trasferimenti esclusi ·{" "}
                {summary.uncategorized} da categorizzare inclusi nei totali
              </p>
            )}
          </section>
          <details className="balance-controls card">
            <summary>
              <SlidersHorizontal size={16} aria-hidden="true" />
              Periodo e filtri
              {activeFilters > 0 && (
                <span className="filter-count">{activeFilters} attivi</span>
              )}
            </summary>
            {tools}
          </details>
          <MovementInsights
            movements={periodMovements}
            selectedCategory={category}
            hidden={hidden}
            currency={currency}
            onCategory={(c) => {
              setCategory((current) => (current === c ? "" : c));
              setPage(0);
            }}
          />
        </>
      )}
      {view === "analytics" && (
        <>
          <details className="balance-controls card">
            <summary>
              <SlidersHorizontal size={16} aria-hidden="true" />
              Periodo e filtri
              {activeFilters > 0 && (
                <span className="filter-count">{activeFilters} attivi</span>
              )}
            </summary>
            {tools}
          </details>
          <CashInsights
            movements={filtered}
            from={from}
            to={to}
            hidden={hidden}
            currency={currency}
          />
        </>
      )}
      {view === "register" && (
        <section className="card content-card movement-register">
          <div className="register-heading">
            <h2 tabIndex={-1}>{filtered.length} movimenti</h2>
            <label>
              Ordina per
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(0);
                }}
              >
                <option value="date-desc">Data · più recenti</option>
                <option value="date-asc">Data · più vecchi</option>
                <option value="amount-asc">Importo · crescente</option>
                <option value="amount-desc">Importo · decrescente</option>
                <option value="description">Descrizione · A–Z</option>
                <option value="description-desc">Descrizione · Z–A</option>
                <option value="category">Categoria · A–Z</option>
                <option value="account">Conto · A–Z</option>
              </select>
            </label>
          </div>
          <p>
            Correggi tipo e categoria, poi usa Salva modifiche per inviare tutte
            le classificazioni insieme. Le tue correzioni restano prioritarie
            nelle importazioni successive.
          </p>
          {reviewCount > 0 && (
            <div className="review-banner">
              <div>
                <strong>
                  {reviewCount} da categorizzare · {currency}
                </strong>
                <p>
                  Già inclusi in entrate, uscite e saldi. Assegna una categoria
                  per completare il dettaglio.
                </p>
              </div>
              <button
                className="secondary"
                onClick={() => {
                  setKind("");
                  setSearch("");
                  setAccount("");
                  setCategory("Da categorizzare");
                  setFrom("");
                  setTo("");
                  setMinAmount("");
                  setMaxAmount("");
                  setPage(0);
                }}
              >
                Mostra da categorizzare
              </button>
            </div>
          )}
          <label className="check-label">
            <input
              type="checkbox"
              checked={
                filtered.slice(current * 40, (current + 1) * 40).length > 0 &&
                filtered
                  .slice(current * 40, (current + 1) * 40)
                  .every((m) => selected.includes(m.id))
              }
              onChange={(e) => {
                const ids = filtered
                  .slice(current * 40, (current + 1) * 40)
                  .map((m) => m.id);
                setSelected((old) =>
                  e.target.checked
                    ? [...new Set([...old, ...ids])]
                    : old.filter((id) => !ids.includes(id)),
                );
              }}
            />
            Seleziona questa pagina (massimo 40)
          </label>

          {selected.length > 0 &&
            floatingHost &&
            createPortal(
              <fieldset
                className="bulk-floating online-workspace"
                aria-label="Modifica movimenti selezionati"
                disabled={bulkBusy || applyingDisabled}
              >
                <legend>
                  {selected.length}{" "}
                  {selected.length === 1
                    ? "movimento selezionato"
                    : "movimenti selezionati"}
                </legend>
                <div className="bulk-grid">
                  <label>
                    Tipo per selezionati
                    <select
                      value={bulkKind}
                      onChange={(e) => {
                        setBulkKind(e.target.value);
                        setBulkCategory("");
                      }}
                    >
                      <option value="">Non cambiare</option>
                      {Object.entries(selectableMovementKinds).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Categoria per selezionati
                    <select
                      value={bulkCategory}
                      onChange={(e) => {
                        setBulkCategory(e.target.value);
                      }}
                    >
                      <option value="">Non cambiare</option>
                      {catalog
                        .filter((c) =>
                          selected
                            .filter((id) => filtered.some((m) => m.id === id))
                            .every((id) => {
                              const m = store.movements.find(
                                (m) => m.id === id,
                              )!;
                              return categoryAllowed(
                                c,
                                bulkKind || directionOf(m),
                              );
                            }),
                        )
                        .map((c) => (
                          <option
                            key={c}
                            value={c}
                            disabled={c === "Da categorizzare"}
                          >
                            {categoryTitle(c)}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>

                <div className="form-actions">
                  <button
                    className="primary"
                    disabled={!bulkKind && !bulkCategory}
                    onClick={async () => {
                      setBulkBusy(true);
                      setBulkError("");
                      try {
                        const next = structuredClone(store);
                        next.movements = next.movements.map((m) =>
                          selected.includes(m.id) &&
                          (bulkCategory || (bulkKind && !m.transferId)) &&
                          filtered.some((x) => x.id === m.id)
                            ? editClassification(m, {
                                ...(bulkKind && !m.transferId
                                  ? { movementKind: bulkKind as MovementKind }
                                  : {}),
                                ...(bulkCategory
                                  ? { category: bulkCategory }
                                  : {}),
                              })
                            : m,
                        );
                        await onApply(
                          next,
                          selected.filter((id) =>
                            filtered.some((m) => m.id === id),
                          ),
                        );
                        setSelected([]);
                        setBulkKind("");
                        setBulkCategory("");
                      } catch (e) {
                        setBulkError((e as Error).message);
                      } finally {
                        setBulkBusy(false);
                      }
                    }}
                  >
                    {bulkBusy ? "Salvataggio…" : "Applica modifiche"}
                  </button>
                  <button
                    className="secondary"
                    onClick={() => {
                      setSelected([]);
                      setBulkKind("");
                      setBulkCategory("");
                      setBulkError("");
                    }}
                  >
                    Annulla selezione
                  </button>
                </div>
                {bulkError && (
                  <p role="alert" className="error">
                    {bulkError}
                  </p>
                )}
              </fieldset>,
              floatingHost,
            )}
          {!selected.length && bulkError && (
            <p role="alert" className="error">
              {bulkError}
            </p>
          )}
          {filtered.slice(current * 40, (current + 1) * 40).map((m) => (
            <article
              className={`movement-row${onEdit ? " has-edit" : ""}${categoryOf(m) === "Da categorizzare" ? " needs-review" : ""}`}
              key={m.id}
            >
              <div>
                <label className="check-label movement-select">
                  <input
                    type="checkbox"
                    aria-label={`Seleziona movimento ${m.description.split("\n")[0]}`}
                    checked={selected.includes(m.id)}
                    disabled={bulkBusy}
                    onChange={(e) => {
                      setSelected((old) =>
                        e.target.checked
                          ? [...old, m.id]
                          : old.filter((id) => id !== m.id),
                      );
                    }}
                  />
                </label>
                <small>
                  {categoryOf(m) === "Da categorizzare" && (
                    <span className="review-badge">Da categorizzare</span>
                  )}{" "}
                  {displayDate(m.date)} ·{" "}
                  {store.assets.find((a) => a.id === m.assetId)?.name}
                </small>
                <strong className="movement-description">
                  {m.bank?.operation || m.description.split("\n")[0]}
                </strong>
                <details>
                  <summary>Dettagli operazione</summary>
                  <p className="movement-description">
                    {hidden ? "Dettagli nascosti per privacy." : m.description}
                  </p>
                  {m.bank?.category && (
                    <small>Categoria originale banca: {m.bank.category}</small>
                  )}
                  <small>
                    Origine categoria:{" "}
                    {m.categoryOrigin === "manual"
                      ? "corretta da te"
                      : m.categoryOrigin === "history"
                        ? "suggerita dalle tue correzioni"
                        : "banca / classificazione iniziale"}
                  </small>
                </details>
              </div>
              <strong>
                {format(m.amount)}
                {signExplanation(kindOf(m), m.amount) && (
                  <small className="sign-note">
                    {kindOf(m) === "expense"
                      ? "Rimborso di uscita"
                      : "Storno di entrata"}
                  </small>
                )}
              </strong>
              {onEdit && (
                <button
                  className="movement-edit icon-btn"
                  aria-label="Modifica movimento"
                  title="Modifica movimento"
                  onClick={() => onEdit(m)}
                >
                  <Pencil size={17} aria-hidden="true" />
                </button>
              )}
              <label>
                Tipo
                <select
                  disabled={!!m.transferId}
                  value={directionOf(m)}
                  onChange={(e) =>
                    change(m.id, {
                      movementKind: e.target.value as MovementKind,
                    })
                  }
                >
                  {Object.entries(selectableMovementKinds).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Categoria
                <select
                  aria-label="Categoria del movimento"
                  disabled={!!m.transferId}
                  value={categoryOf(m)}
                  onChange={(e) => change(m.id, { category: e.target.value })}
                >
                  {catalog
                    .filter((c) => categoryAllowed(c, directionOf(m)))
                    .map((c) => (
                      <option
                        key={c}
                        value={c}
                        disabled={c === "Da categorizzare"}
                      >
                        {categoryTitle(c)}
                      </option>
                    ))}
                </select>
              </label>
            </article>
          ))}
          {!filtered.length && (
            <p>
              Nessun movimento per questi filtri. Importa un file Excel o cambia
              la ricerca.
            </p>
          )}
          {max > 0 && (
            <div className="form-actions">
              <button
                className="secondary"
                disabled={!current}
                onClick={() => setPage(current - 1)}
              >
                Precedenti
              </button>
              <span>
                Pagina {current + 1} di {max + 1}
              </span>
              <button
                className="secondary"
                disabled={current >= max}
                onClick={() => setPage(current + 1)}
              >
                Successivi
              </button>
            </div>
          )}
        </section>
      )}
      {view === "register" && store.imports.length > 0 && (
        <details className="card content-card movement-import-log">
          <summary>Registro importazioni · {store.imports.length}</summary>
          {[...store.imports].reverse().map((i) => (
            <p key={i.id}>
              {displayDate(i.date)} · {i.name} · {i.rows} righe · {i.kind}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
