import Decimal from "decimal.js";
import type { Movement } from "./model";
import { cashInsights } from "./cash-insights";
import { displayDate, useCategoryPresentation } from "./presentation";
export default function CashInsights({
  movements,
  from,
  to,
  currency,
  hidden,
}: {
  movements: Movement[];
  from: string;
  to: string;
  currency: string;
  hidden: boolean;
}) {
  const { title } = useCategoryPresentation();
  const s = cashInsights(movements, from, to);
  const money = (v: Decimal) =>
    hidden
      ? "••••••"
      : new Intl.NumberFormat("it-IT", {
          style: "currency",
          currency,
          signDisplay: "exceptZero",
        }).format(v.toNumber());
  const month = (value: string) =>
    new Intl.DateTimeFormat("it-IT", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(value + "-01T12:00:00Z"));
  const worst = s.ranked[0],
    best = s.ranked.at(-1);
  const tied = worst && best && worst.cashflow.eq(best.cashflow);
  const total = s.summary.categories.reduce(
    (v, [, n]) => (n.gt(0) ? v.add(n) : v),
    new Decimal(0),
  );
  return (
    <section className="card content-card cash-insights" aria-label="Insights">
      <header>
        <span className="eyebrow">IL PERIODO, LETTO MEGLIO</span>
        <h2>Insights</h2>
        <p>
          Dati del periodo e filtri attivi · giroconti esclusi. Le osservazioni
          descrivono i movimenti registrati, non la completezza del conto.
        </p>
      </header>
      {!s.count ? (
        <p>
          Nessuna entrata o uscita disponibile. Cambia periodo o filtri per
          ottenere gli insights.
        </p>
      ) : (
        <>
          <div className="cash-insight-grid">
            <article>
              <span>Categoria con più spesa</span>
              <h3>
                {s.top ? title(s.top[0]) : "Nessuna uscita netta positiva"}
              </h3>
              {s.top && (
                <>
                  <strong>{money(s.top[1].neg())}</strong>
                  <p>
                    {hidden
                      ? "Quota nascosta per privacy."
                      : `${s.top[1].div(total).mul(100).toDecimalPlaces(1)}% delle categorie con uscite nette positive.`}{" "}
                    Rimborsi già detratti.
                  </p>
                </>
              )}
            </article>
            <article>
              <span>Mese migliore</span>
              <h3>
                {s.ranked.length >= 2
                  ? tied
                    ? "Mesi a pari risultato"
                    : month(best!.month)
                  : "Servono almeno due mesi completi"}
              </h3>
              {s.ranked.length >= 2 && (
                <>
                  <strong>{money(best!.cashflow)}</strong>
                  <p>
                    Flusso di cassa più alto: entrate meno uscite nette.
                    {!tied &&
                    s.ranked.filter((m) => m.cashflow.eq(best!.cashflow))
                      .length > 1
                      ? " A pari merito con altri mesi."
                      : ""}
                  </p>
                </>
              )}
            </article>
            <article>
              <span>Mese peggiore</span>
              <h3>
                {s.ranked.length >= 2
                  ? tied
                    ? "Mesi a pari risultato"
                    : month(worst!.month)
                  : "Confronto non disponibile"}
              </h3>
              {s.ranked.length >= 2 && (
                <>
                  <strong>{money(worst!.cashflow)}</strong>
                  <p>
                    Flusso di cassa più basso, non necessariamente il mese con
                    più spese.
                    {!tied &&
                    s.ranked.filter((m) => m.cashflow.eq(worst!.cashflow))
                      .length > 1
                      ? " A pari merito con altri mesi."
                      : ""}
                  </p>
                </>
              )}
            </article>
          </div>
          <p className="field-note">
            Confronto mensile: solo mesi interamente compresi nel periodo con
            movimenti registrati. Mesi parziali o senza registrazioni esclusi;
            ciò non certifica che i dati siano completi.
          </p>
          <div className="cash-insight-notes">
            <article>
              <h3>Quanto resta delle entrate</h3>
              {s.summary.income.gt(0) ? (
                <>
                  <strong>
                    {hidden
                      ? "••••••"
                      : `${s.summary.balance.div(s.summary.income).mul(100).toDecimalPlaces(1)}%`}
                  </strong>
                  <p>
                    Quota del flusso di cassa sulle entrate nette; può essere
                    negativa. Non è il rendimento degli investimenti.
                  </p>
                </>
              ) : (
                <p>
                  Servono entrate nette positive per calcolare questa quota.
                </p>
              )}
            </article>
            <article>
              <h3>Uscite da controllare</h3>
              {s.expenseCount < 5 ? (
                <p>Servono almeno 5 uscite per cercare importi insoliti.</p>
              ) : s.anomalies.length ? (
                <>
                  <p>
                    Fino a 3 uscite almeno 3 volte la mediana del periodo (
                    {money(s.median)}). Possono essere spese previste: non è un
                    avviso di frode.
                  </p>
                  <ul>
                    {s.anomalies.map((m) => (
                      <li key={m.id}>
                        <span>
                          {displayDate(m.date)} ·{" "}
                          {hidden
                            ? "Descrizione nascosta"
                            : m.bank?.operation || m.description.split("\n")[0]}
                        </span>
                        <strong>{money(new Decimal(m.amount))}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>
                  Nessuna uscita supera la soglia di 3 volte la mediana del
                  periodo. Questo non esclude altre anomalie.
                </p>
              )}
            </article>
          </div>
          {s.uncategorized > 0 && (
            <p className="field-note">
              {s.uncategorized} movimenti da categorizzare: inclusi nei calcoli.
              Completa le categorie per una lettura più utile.
            </p>
          )}
        </>
      )}
    </section>
  );
}
