import Decimal from "decimal.js";
import type { Movement } from "./model";
import { categoryOf, kindOf, movementSummary } from "./movement-categories";
import { calendarMonthRange } from "./periods";
/** Descriptive statistics only: missing records never imply zero spending. */
export function cashInsights(rows: Movement[], from: string, to: string) {
  const relevant = rows.filter((m) => kindOf(m) !== "transfer");
  const summary = movementSummary(relevant);
  const expenses = relevant.filter(
    (m) => kindOf(m) === "expense" && new Decimal(m.amount).lt(0),
  );
  const gross = expenses.reduce((v, m) => v.sub(m.amount), new Decimal(0));
  const months = summary.months.map(([month, v]) => ({
    ...v,
    month,
    cashflow: v.income.sub(v.expense),
    complete:
      from <= calendarMonthRange(month).from &&
      to >= calendarMonthRange(month).to,
  }));
  const complete = months.filter((m) => m.complete);
  const ranked = [...complete].sort(
    (a, b) => a.cashflow.cmp(b.cashflow) || a.month.localeCompare(b.month),
  );
  const costs = expenses
    .map((m) => new Decimal(m.amount).neg())
    .sort((a, b) => a.cmp(b));
  const median = costs.length
    ? costs.length % 2
      ? costs[Math.floor(costs.length / 2)]
      : costs[costs.length / 2 - 1].add(costs[costs.length / 2]).div(2)
    : new Decimal(0);
  const anomalies =
    costs.length >= 5
      ? expenses
          .filter(
            (m) =>
              new Decimal(m.amount).neg().gte(median.mul(3)) &&
              new Decimal(m.amount).neg().gt(median),
          )
          .sort((a, b) => new Decimal(a.amount).cmp(b.amount))
          .slice(0, 3)
      : [];
  const top = summary.categories.find(([, v]) => v.gt(0));
  const uncategorized = relevant.filter(
    (m) => categoryOf(m) === "Da categorizzare",
  ).length;
  return {
    summary,
    top,
    months,
    ranked,
    anomalies,
    median,
    gross,
    uncategorized,
    count: relevant.length,
    expenseCount: expenses.length,
  };
}
