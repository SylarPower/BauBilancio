import { useEffect, useRef, useState } from "react";
import Decimal from "decimal.js";
import type { Movement } from "./model";
import { kindOf } from "./movement-categories";
export default function OverviewChart({
  movements,
  hidden,
  currency,
}: {
  movements: Movement[];
  hidden: boolean;
  currency: string;
}) {
  const [period, setPeriod] = useState("day");
  const plotRef = useRef<HTMLDivElement>(null);
  const [plotWidth, setPlotWidth] = useState(640);
  const totals = new Map<string, { income: Decimal; expense: Decimal }>();
  for (const m of movements) {
    const k = kindOf(m);
    if (k === "transfer") continue;
    const key = m.date.slice(
        0,
        period === "year" ? 4 : period === "day" ? 10 : 7,
      ),
      v = totals.get(key) || {
        income: new Decimal(0),
        expense: new Decimal(0),
      };
    if (k === "income") v.income = v.income.add(m.amount);
    else v.expense = v.expense.sub(m.amount);
    totals.set(key, v);
  }
  // Daily columns use calendar spacing, including dates with no recorded operations.
  if (period === "day" && totals.size) {
    const dates = [...totals.keys()].sort();
    const end = new Date(dates.at(-1)! + "T12:00:00Z");
    const cursor = new Date(dates[0] + "T12:00:00Z");
    // Bound work for long archives; complete raw values remain in the table.
    cursor.setTime(Math.max(cursor.getTime(), end.getTime() - 365 * 86400000));
    while (cursor <= end) {
      const key = cursor.toISOString().slice(0, 10);
      if (!totals.has(key))
        totals.set(key, { income: new Decimal(0), expense: new Decimal(0) });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }
  const all = [...totals].sort(([a], [b]) => a.localeCompare(b)),
    shown = all.slice(-36);
  const values = shown.flatMap(([, v]) => [
    v.income.toNumber(),
    v.expense.neg().toNumber(),
  ]);
  // Rounded, evenly spaced ticks shared by positive/negative flows.
  const rawMax = Math.max(0, ...values),
    rawMin = Math.min(0, ...values);
  const rough = (rawMax - rawMin || 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step =
    ([1, 2, 2.5, 5, 10].find((n) => n * power >= rough) ?? 10) * power;
  const hi = Math.ceil(rawMax / step) * step || (rawMin === 0 ? step : 0),
    lo = Math.floor(rawMin / step) * step;
  const ticks = Array.from(
    { length: Math.round((hi - lo) / step) + 1 },
    (_, i) => lo + i * step,
  );
  const width = Math.max(180, plotWidth);
  const left = width < 400 ? 46 : 68,
    right = width - 18,
    top = 32,
    bottom = 244;
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (bottom - top);
  const x = (i: number) =>
    shown.length === 1
      ? (left + right) / 2
      : left + 18 + i * ((right - left - 36) / Math.max(1, shown.length - 1));
  const tickFmt = (v: number) =>
    new Intl.NumberFormat("it-IT", {
      notation: "compact",
      maximumFractionDigits: 2,
    }).format(v);
  const dateLabel = (date: string) =>
    period === "year"
      ? date
      : new Intl.DateTimeFormat(
          "it-IT",
          period === "month"
            ? { month: "short", year: "2-digit" }
            : { day: "numeric", month: "short" },
        ).format(
          new Date(date + (period === "month" ? "-01" : "") + "T12:00:00"),
        );
  const fmt = (v: Decimal) =>
    hidden
      ? "••••••"
      : new Intl.NumberFormat("it-IT", {
          style: "currency",
          currency,
          signDisplay: "exceptZero",
        }).format(v.toNumber());
  useEffect(() => {
    const element = plotRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) setPlotWidth(Math.round(w));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [hidden, shown.length]);
  const labelCount = width < 400 ? 3 : width < 650 ? 5 : 7;
  const labelIndices = new Set(
    Array.from({ length: Math.min(labelCount, shown.length) }, (_, i) =>
      Math.round(
        (i * (shown.length - 1)) /
          Math.max(1, Math.min(labelCount, shown.length) - 1),
      ),
    ),
  );
  return (
    <section className="card content-card overview-chart">
      <div className="section-heading">
        <div>
          <span className="eyebrow">IL QUADRO GENERALE</span>
          <h2>Entrate e uscite nel tempo</h2>
          <p>
            {period === "day"
              ? "Flussi giornalieri, non cumulati"
              : "Flussi netti"}{" "}
            · {currency}
          </p>
        </div>
        <label>
          Raggruppa per
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="month">Mese</option>
            <option value="year">Anno</option>
            <option value="day">Giorno</option>
          </select>
        </label>
      </div>
      {hidden ? (
        <p className="insight-empty">Grafico nascosto per privacy.</p>
      ) : !shown.length ? (
        <p className="insight-empty">
          Nessuna entrata o uscita per questi filtri.
        </p>
      ) : (
        <>
          <div className="monthly-legend">
            <span>+ Entrate</span>
            <span>− Uscite</span>
          </div>
          <div className="overview-plot-scroll" ref={plotRef}>
            <svg
              className={`monthly-chart overview-svg ${shown.length === 1 ? "single-period" : ""}`}
              viewBox={`0 0 ${width} 290`}
              role="img"
              aria-label="Andamento generale di entrate e uscite nette"
            >
              <text x={left - 12} y="16" textAnchor="end" className="axis-unit">
                {currency}
              </text>
              {ticks.map((t) => (
                <g key={t} className="axis-tick">
                  <line
                    x1={left}
                    x2={right}
                    y1={y(t)}
                    y2={y(t)}
                    stroke={t === 0 ? "var(--muted)" : "var(--border)"}
                    strokeDasharray={t === 0 ? undefined : "3 5"}
                  />
                  <text x={left - 12} y={y(t) + 4} textAnchor="end">
                    {tickFmt(t)}
                  </text>
                </g>
              ))}
              <line
                x1={left}
                x2={left}
                y1={top}
                y2={bottom}
                stroke="var(--border)"
              />
              {(["income", "expense"] as const).map((key, j) => (
                <g key={key}>
                  {shown.length === 1 && (
                    <>
                      <rect
                        x={x(0) + (j ? 24 : -80)}
                        y={Math.min(
                          y(0),
                          y(
                            (key === "expense"
                              ? shown[0][1][key].neg()
                              : shown[0][1][key]
                            ).toNumber(),
                          ),
                        )}
                        width="56"
                        height={Math.max(
                          1,
                          Math.abs(
                            y(0) -
                              y(
                                (key === "expense"
                                  ? shown[0][1][key].neg()
                                  : shown[0][1][key]
                                ).toNumber(),
                              ),
                          ),
                        )}
                        rx="6"
                        fill={j ? "var(--negative)" : "var(--positive)"}
                      />
                      <text
                        x={x(0) + (j ? 52 : -52)}
                        y={Math.max(
                          18,
                          Math.min(
                            y(0),
                            y(
                              (key === "expense"
                                ? shown[0][1][key].neg()
                                : shown[0][1][key]
                              ).toNumber(),
                            ),
                          ) - 10,
                        )}
                        textAnchor="middle"
                        fill="var(--text)"
                        fontSize="12"
                      >
                        {fmt(
                          key === "expense"
                            ? shown[0][1][key].neg()
                            : shown[0][1][key],
                        )}
                      </text>
                    </>
                  )}

                  {period !== "day" && (
                    <polyline
                      fill="none"
                      stroke={j ? "var(--negative)" : "var(--positive)"}
                      strokeWidth="3"
                      points={shown
                        .map(
                          ([, v], i) =>
                            `${x(i)},${y((key === "expense" ? v[key].neg() : v[key]).toNumber())}`,
                        )
                        .join(" ")}
                    />
                  )}
                  {shown.length > 1 &&
                    period === "day" &&
                    shown.map(([date, v], i) => {
                      const value = (
                        key === "expense" ? v[key].neg() : v[key]
                      ).toNumber();
                      const barWidth = Math.max(
                        1,
                        Math.min(
                          14,
                          ((right - left - 36) / Math.max(1, shown.length)) *
                            0.34,
                        ),
                      );
                      const gap = Math.min(2, barWidth * 0.2);
                      return (
                        <rect
                          className="daily-flow-bar"
                          key={date}
                          x={x(i) + (j ? gap : -barWidth - gap)}
                          y={Math.min(y(0), y(value))}
                          width={barWidth}
                          height={Math.abs(y(value) - y(0))}
                          rx="3"
                          fill={j ? "var(--negative)" : "var(--positive)"}
                        >
                          <title>
                            {date} · {j ? "Uscite nette" : "Entrate nette"}:{" "}
                            {fmt(new Decimal(value))}
                          </title>
                        </rect>
                      );
                    })}
                  {shown.length > 1 &&
                    period !== "day" &&
                    shown.map(([date, v], i) => (
                      <circle
                        key={date}
                        cx={x(i)}
                        cy={y(
                          (key === "expense"
                            ? v[key].neg()
                            : v[key]
                          ).toNumber(),
                        )}
                        r="4"
                        fill={j ? "var(--negative)" : "var(--positive)"}
                      >
                        <title>
                          {date} · {j ? "Uscite nette" : "Entrate nette"}:{" "}
                          {fmt(key === "expense" ? v[key].neg() : v[key])}
                        </title>
                      </circle>
                    ))}
                </g>
              ))}
              {shown.map(([date], i) =>
                labelIndices.has(i) ? (
                  <text
                    key={date}
                    x={x(i)}
                    y="276"
                    textAnchor="middle"
                    fill="var(--muted)"
                    fontSize="12"
                  >
                    {dateLabel(date)}
                  </text>
                ) : null,
              )}
            </svg>
          </div>
          {period === "day" && (
            <p className="field-note">
              Ogni colonna mostra i flussi registrati del giorno, non il saldo.
              Le date senza operazioni registrate restano vuote: non attestano
              l’assenza di spese.
            </p>
          )}
          {all.length > 36 && (
            <p className="field-note">
              Ultimi 36 periodi · tutti i valori nella tabella.
            </p>
          )}
        </>
      )}
      <details>
        <summary>
          {period === "month"
            ? "Valori mensili accessibili"
            : period === "year"
              ? "Valori annuali accessibili"
              : "Valori giornalieri accessibili"}
        </summary>
        <p>
          Raggruppamento attuale:{" "}
          {period === "month" ? "mese" : period === "year" ? "anno" : "giorno"}.
        </p>
        <div className="movement-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Periodo</th>
                <th>Entrate</th>
                <th>Uscite nette</th>
                <th>Flusso di cassa</th>
              </tr>
            </thead>
            <tbody>
              {all.map(([date, v]) => (
                <tr key={date}>
                  <th scope="row">{date}</th>
                  <td>{fmt(v.income)}</td>
                  <td>{fmt(v.expense.neg())}</td>
                  <td>{fmt(v.income.sub(v.expense))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
