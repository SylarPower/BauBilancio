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
  const positive = categories.filter(([, n]) => n.gt(0)),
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
            if (selectedCategory) onCategory(selectedCategory);
          }}
        >
          Entrate
        </button>
      </div>
      {!s.months.length ? (
        <p className="insight-empty">
          Nessuna entrata o uscita classificata per questi filtri. Verifica il
          tipo delle operazioni o cambia periodo.
        </p>
      ) : (
        <div className="category-insight-body">
          <section>
            <div className="insight-heading">
              <h3>Tutte le categorie del periodo</h3>
              <div
                className="insight-switch"
                role="group"
                aria-label="Formato categorie"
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
                    aria-label={
                      flow === "expense"
                        ? "Distribuzione delle categorie con uscita netta positiva"
                        : "Distribuzione delle categorie con entrata netta positiva"
                    }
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
                          data-selected={selectedCategory === c}
                          opacity={
                            selectedCategory && selectedCategory !== c ? 0.3 : 1
                          }
                          strokeWidth={selectedCategory === c ? 30 : 24}
                          pathLength="100"
                          strokeDasharray={`${pct} ${100 - pct}`}
                          strokeDashoffset={-start}
                          transform="rotate(-90 90 90)"
                        >
                          <title>
                            {categoryTitle(c)}: {fmt(n)}
                          </title>
                        </circle>
                      );
                    })}
                  </svg>
                )}
              </>
            )}
            <ul className="category-chart-list">
              {categories.map(([c, n], i) => (
                <li key={c}>
                  <button
                    aria-pressed={selectedCategory === c}
                    aria-expanded={selectedCategory === c}
                    onClick={() => onCategory(c)}
                  >
                    <span>
                      <i style={{ background: palette[i % palette.length] }} />
                      {categoryTitle(c)}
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
                  {selectedCategory === c && (
                    <ul
                      className="category-movement-details"
                      aria-label={`Movimenti ${categoryTitle(c)}`}
                    >
                      {flowRows
                        .filter((m) => categoryOf(m) === c)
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
