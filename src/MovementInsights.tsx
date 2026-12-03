import { useCategoryPresentation, displayDate } from "./presentation";
import { useState } from "react";
import Decimal from "decimal.js";
import type { Movement } from "./model";
import { movementSummary } from "./movement-categories";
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
  const [view, setView] = useState<"bars" | "ring">("ring");
  const s = movementSummary(movements),
    positive = s.categories.filter(([, n]) => n.gt(0)),
    total = positive.reduce((n, [, v]) => n.add(v), new Decimal(0));
  const fmt = (v: Decimal) =>
    hidden
      ? "••••••"
      : new Intl.NumberFormat("it-IT", {
          style: "currency",
          currency,
          signDisplay: "exceptZero",
        }).format(v.neg().toNumber());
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
                    aria-label="Distribuzione delle categorie con uscita netta positiva"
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
                      USCITE NETTE
                    </text>
                    <text
                      x="90"
                      y="104"
                      textAnchor="middle"
                      fill="var(--text)"
                      fontSize="12"
                      fontWeight="600"
                    >
                      {fmt(s.expense)}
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
              {s.categories.map(([c, n], i) => (
                <li key={c}>
                  <button
                    aria-pressed={selectedCategory === c}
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
                </li>
              ))}
            </ul>
            {!s.categories.length && <p>Nessuna uscita classificata.</p>}
          </section>
        </div>
      )}
    </section>
  );
}
