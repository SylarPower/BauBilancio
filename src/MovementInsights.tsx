import { useCategoryPresentation, displayDate } from "./presentation";
import { useState } from "react";
import Decimal from "decimal.js";
import type { Movement } from "./model";
import { categoryOf, kindOf, movementSummary } from "./movement-categories";
/** Charts are a view of the filtered nominal amounts; never a wealth calculation. */
export default function MovementInsights({
  movements,
  hidden,
  currency,
  onCategory,
  selectedCategory = "",
}: {
  movements: Movement[];
  selectedCategory?: string;
  hidden: boolean;
  currency: string;
  onCategory: (c: string) => void;
}) {
  const { title: categoryTitle } = useCategoryPresentation();
  const [view, setView] = useState<"bars" | "ring">("bars");
  const [flow, setFlow] = useState<"expense" | "income">("expense");
  const [grouping, setGrouping] = useState<"category" | "date">("category");
  const [dateOrder, setDateOrder] = useState("date-desc");
  const [expandedDate, setExpandedDate] = useState("");
  const s = movementSummary(movements);
  const flowRows = movements.filter((m) => kindOf(m) === flow);
  const incomeCategories = new Map<string, Decimal>();
  for (const m of flowRows)
    incomeCategories.set(
      categoryOf(m),
      (incomeCategories.get(categoryOf(m)) || new Decimal(0)).add(m.amount),
    );
  const categories =
    flow === "expense"
      ? s.categories
      : [...incomeCategories].sort((a, b) => b[1].cmp(a[1]));
  const days = new Map<string, Decimal>();
  for (const m of flowRows)
    days.set(
      m.date,
      (days.get(m.date) || new Decimal(0)).add(
        new Decimal(m.amount).mul(flow === "expense" ? -1 : 1),
      ),
    );
  const groups =
    grouping === "category"
      ? categories
      : [...days].sort((a, b) => {
          if (dateOrder === "date-asc") return a[0].localeCompare(b[0]);
          if (dateOrder === "amount-desc")
            return b[1].abs().cmp(a[1].abs()) || b[0].localeCompare(a[0]);
          if (dateOrder === "amount-asc")
            return a[1].abs().cmp(b[1].abs()) || b[0].localeCompare(a[0]);
          return b[0].localeCompare(a[0]);
        });
  const label = (key: string) =>
    grouping === "category" ? categoryTitle(key) : displayDate(key);
  const selected = (key: string) =>
    grouping === "category" ? selectedCategory === key : expandedDate === key;
  const positive = groups.filter(([, n]) => n.gt(0)),
    total = positive.reduce((n, [, v]) => n.add(v), new Decimal(0));
  const fmt = (v: Decimal) =>
    hidden
      ? "••••••"
      : new Intl.NumberFormat("it-IT", {
          style: "currency",
          currency,
          signDisplay: "exceptZero",
        }).format((flow === "expense" ? v.neg() : v).toNumber());
  const palette = [
    "#345b43",
    "#387b91",
    "#8d649c",
    "#aa632b",
    "#627a37",
    "#936474",
  ];
  let offset = 0;
  return (
    <section className="card content-card movement-insights">
      <div className="section-heading">
        <div>
          <h2>Dove vanno i tuoi soldi</h2>
        </div>
      </div>
      <div className="insight-switch" role="group" aria-label="Tipo di flusso">
        <button
          className="secondary"
          aria-pressed={flow === "expense"}
          onClick={() => {
            setFlow("expense");
            setExpandedDate("");
            if (selectedCategory) onCategory(selectedCategory);
          }}
        >
          Uscite
        </button>
        <button
          className="secondary"
          aria-pressed={flow === "income"}
          onClick={() => {
            setFlow("income");
            setExpandedDate("");
            if (selectedCategory) onCategory(selectedCategory);
          }}
        >
          Entrate
        </button>
      </div>
      <div
        className="insight-switch distribution-grouping"
        role="group"
        aria-label="Raggruppamento movimenti"
      >
        <button
          className="secondary"
          aria-pressed={grouping === "category"}
          onClick={() => {
            setGrouping("category");
            setExpandedDate("");
          }}
        >
          Per categoria
        </button>
        <button
          className="secondary"
          aria-pressed={grouping === "date"}
          onClick={() => {
            setGrouping("date");
            setExpandedDate("");
            if (selectedCategory) onCategory(selectedCategory);
          }}
        >
          Per data
        </button>
      </div>
      {grouping === "date" && (
        <div className="distribution-order">
          <label>
            Ordina giorni
            <select
              value={dateOrder}
              onChange={(e) => setDateOrder(e.target.value)}
            >
              <option value="date-desc">Data · più recenti</option>
              <option value="date-asc">Data · più vecchi</option>
              <option value="amount-desc">Importo netto · maggiore</option>
              <option value="amount-asc">Importo netto · minore</option>
            </select>
          </label>
          <p className="field-note">
            {dateOrder === "date-desc"
              ? "Dal giorno più recente al più vecchio."
              : dateOrder === "date-asc"
                ? "Dal giorno più vecchio al più recente."
                : "Per valore assoluto del totale netto giornaliero, inclusi rimborsi e storni."}{" "}
            Apri un giorno per vedere i movimenti.
          </p>
        </div>
      )}
      {!s.months.length ? (
        <p className="insight-empty">
          Nessuna entrata o uscita classificata per questi filtri. Verifica il
          tipo delle operazioni o cambia periodo.
        </p>
      ) : (
        <div className="category-insight-body">
          <section>
            <div className="insight-heading">
              <h3>
                {grouping === "category"
                  ? "Tutte le categorie del periodo"
                  : "Tutti i giorni del periodo"}
              </h3>
              <div
                className="insight-switch"
                role="group"
                aria-label={
                  grouping === "category" ? "Formato categorie" : "Formato date"
                }
              >
                <button
                  className="secondary"
                  aria-pressed={view === "bars"}
                  onClick={() => setView("bars")}
                >
                  Barre
                </button>
                <button
                  className="secondary"
                  aria-pressed={view === "ring"}
                  onClick={() => setView("ring")}
                >
                  Anello
                </button>
              </div>
            </div>

            {hidden ? (
              <p>Grafico nascosto per privacy.</p>
            ) : (
              <>
                {view === "ring" && total.gt(0) && (
                  <svg
                    className="movement-ring"
                    viewBox="0 0 180 180"
                    role="img"
                    aria-label={`Distribuzione ${grouping === "category" ? "delle categorie" : "dei giorni"} con ${flow === "expense" ? "uscita" : "entrata"} netta positiva`}
                  >
                    <circle
                      cx="90"
                      cy="90"
                      r="60"
                      fill="none"
                      stroke="var(--border)"
                      strokeWidth="24"
                    />
                    <text
                      x="90"
                      y="84"
                      textAnchor="middle"
                      fill="var(--muted)"
                      fontSize="10"
                    >
                      {flow === "expense" ? "USCITE NETTE" : "ENTRATE NETTE"}
                    </text>
                    <text
                      x="90"
                      y="104"
                      textAnchor="middle"
                      fill="var(--text)"
                      fontSize="12"
                      fontWeight="600"
                    >
                      {fmt(flow === "expense" ? s.expense : s.income)}
                    </text>
                    {positive.map(([c, n], i) => {
                      const pct = n.div(total).mul(100).toNumber(),
                        start = offset;
                      offset += pct;
                      return (
                        <circle
                          key={c}
                          cx="90"
                          cy="90"
                          r="60"
                          fill="none"
                          stroke={palette[i % palette.length]}
                          className="category-slice"
                          data-selected={selected(c)}
                          opacity={
                            (grouping === "category"
                              ? selectedCategory
                              : expandedDate) && !selected(c)
                              ? 0.3
                              : 1
                          }
                          strokeWidth={selected(c) ? 30 : 24}
                          pathLength="100"
                          strokeDasharray={`${pct} ${100 - pct}`}
                          strokeDashoffset={-start}
                          transform="rotate(-90 90 90)"
                        >
                          <title>
                            {label(c)}: {fmt(n)}
                          </title>
                        </circle>
                      );
                    })}
                  </svg>
                )}
              </>
            )}
            <ul className="category-chart-list">
              {groups.map(([c, n], i) => (
                <li key={c}>
                  <button
                    aria-pressed={selected(c)}
                    aria-expanded={selected(c)}
                    onClick={() =>
                      grouping === "category"
                        ? onCategory(c)
                        : setExpandedDate((current) => (current === c ? "" : c))
                    }
                  >
                    <span>
                      <i style={{ background: palette[i % palette.length] }} />
                      {label(c)}
                    </span>
                    <strong>
                      {fmt(n)}
                      {!hidden && n.gt(0) && total.gt(0) && (
                        <small className="category-percent">
                          {n.div(total).mul(100).toDecimalPlaces(1).toString()}%
                        </small>
                      )}
                    </strong>
                    {!hidden && view === "bars" && (
                      <span className="category-track" aria-hidden="true">
                        <span
                          style={{
                            width: `${n.gt(0) && total.gt(0) ? n.div(total).mul(100).toNumber() : 0}%`,
                            background: palette[i % palette.length],
                          }}
                        />
                      </span>
                    )}
                  </button>
                  {selected(c) && (
                    <ul
                      className="category-movement-details"
                      aria-label={`Movimenti ${label(c)}`}
                    >
                      {flowRows
                        .filter((m) =>
                          grouping === "category"
                            ? categoryOf(m) === c
                            : m.date === c,
                        )
                        .sort(
                          (a, b) =>
                            b.date.localeCompare(a.date) ||
                            a.id.localeCompare(b.id),
                        )
                        .map((m) => (
                          <li key={m.id}>
                            <span>
                              <time dateTime={m.date}>
                                {displayDate(m.date)}
                              </time>
                              <span>
                                {hidden
                                  ? "Descrizione nascosta"
                                  : m.bank?.operation ||
                                    m.description.split("\n")[0]}
                              </span>
                              {grouping === "date" && (
                                <small>{categoryTitle(categoryOf(m))}</small>
                              )}
                            </span>
                            <strong>
                              {fmt(
                                new Decimal(m.amount).mul(
                                  flow === "expense" ? -1 : 1,
                                ),
                              )}
                            </strong>
                          </li>
                        ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            {!categories.length && (
              <p>
                {flow === "expense"
                  ? "Nessuna uscita classificata."
                  : "Nessuna entrata classificata."}
              </p>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
