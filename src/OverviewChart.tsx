import { useState } from "react";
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
  const [period, setPeriod] = useState("month");
  const totals = new Map<string, { income: Decimal; expense: Decimal }>();
  for (const m of movements) {
    const k = kindOf(m);
    if (k === "review" || k === "transfer") continue;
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
  const all = [...totals].sort(([a], [b]) => a.localeCompare(b)),
    shown = all.slice(-36);
  const values = shown.flatMap(([, v]) => [
    v.income.toNumber(),
    v.expense.toNumber(),
  ]);
  const hi = Math.max(0, ...values) || 1,
    lo = Math.min(0, ...values),
    span = hi - lo;
  const y = (v: number) => 32 + ((hi - v) / span) * 208,
    x = (i: number) =>
      shown.length === 1 ? 400 : 88 + i * (648 / Math.max(1, shown.length - 1));
  const fmt = (v: Decimal) =>
    hidden
      ? "••••••"
      : new Intl.NumberFormat("it-IT", { style: "currency", currency }).format(
          v.toNumber(),
        );
  return (
    <section className="card content-card overview-chart">
      <div className="section-heading">
        <div>
          <span className="eyebrow">IL QUADRO GENERALE</span>
          <h2>Entrate e uscite nel tempo</h2>
          <p>
            Flussi netti in {currency}, non saldi dei conti. Trasferimenti e Da
            verificare esclusi.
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
            <span>● Entrate nette</span>
            <span>● Uscite nette</span>
          </div>
          <svg
            className="monthly-chart overview-svg"
            viewBox="0 0 800 290"
            role="img"
            aria-label="Andamento generale di entrate e uscite nette"
          >
            <text x="4" y="23" fill="var(--muted)" fontSize="14">
              {new Intl.NumberFormat("it-IT", {
                notation: "compact",
                maximumFractionDigits: 1,
              }).format(hi)}{" "}
              {currency}
            </text>
            {lo < 0 && (
              <text x="4" y="257" fill="var(--muted)" fontSize="14">
                {new Intl.NumberFormat("it-IT", {
                  notation: "compact",
                  maximumFractionDigits: 1,
                }).format(lo)}
              </text>
            )}
            <line x1="64" x2="736" y1={y(0)} y2={y(0)} stroke="var(--border)" />
            <text x="10" y={y(0) - 8} fill="var(--muted)" fontSize="12">
              0
            </text>
            {(["income", "expense"] as const).map((key, j) => (
              <g key={key}>
                {shown.length === 1 && (
                  <>
                    <rect
                      x={j ? 424 : 304}
                      y={Math.min(y(0), y(shown[0][1][key].toNumber()))}
                      width="72"
                      height={Math.max(
                        1,
                        Math.abs(y(0) - y(shown[0][1][key].toNumber())),
                      )}
                      rx="6"
                      fill={j ? "var(--negative)" : "var(--positive)"}
                    />
                    <text
                      x={j ? 460 : 340}
                      y={Math.max(
                        18,
                        Math.min(y(0), y(shown[0][1][key].toNumber())) - 10,
                      )}
                      textAnchor="middle"
                      fill="var(--text)"
                      fontSize="16"
                    >
                      {fmt(shown[0][1][key])}
                    </text>
                  </>
                )}

                <polyline
                  fill="none"
                  stroke={j ? "var(--negative)" : "var(--positive)"}
                  strokeWidth="3"
                  points={shown
                    .map(([, v], i) => `${x(i)},${y(v[key].toNumber())}`)
                    .join(" ")}
                />
                {shown.length > 1 &&
                  shown.map(([date, v], i) => (
                    <circle
                      key={date}
                      cx={x(i)}
                      cy={y(v[key].toNumber())}
                      r="4"
                      fill={j ? "var(--negative)" : "var(--positive)"}
                    >
                      <title>
                        {date} · {j ? "Uscite nette" : "Entrate nette"}:{" "}
                        {fmt(v[key])}
                      </title>
                    </circle>
                  ))}
              </g>
            ))}
            {shown.map(([date], i) =>
              i === 0 ||
              i === shown.length - 1 ||
              i % Math.max(1, Math.ceil(shown.length / 5)) === 0 ? (
                <text
                  key={date}
                  x={x(i)}
                  y="276"
                  textAnchor="middle"
                  fill="var(--muted)"
                  fontSize="12"
                >
                  {date}
                </text>
              ) : null,
            )}
          </svg>
          <details className="chart-help">
            <summary>Come leggere il grafico</summary>
            <p className="field-note">
              {all.length > 36
                ? "Grafico limitato agli ultimi 36 periodi con registrazioni. "
                : ""}
              Importi netti: i rimborsi riducono le uscite e gli storni riducono
              le entrate. I periodi senza registrazioni non sono inventati a
              zero; le linee collegano soltanto i punti disponibili.
            </p>
          </details>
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
                <th>Differenza</th>
              </tr>
            </thead>
            <tbody>
              {all.map(([date, v]) => (
                <tr key={date}>
                  <th scope="row">{date}</th>
                  <td>{fmt(v.income)}</td>
                  <td>{fmt(v.expense)}</td>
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
